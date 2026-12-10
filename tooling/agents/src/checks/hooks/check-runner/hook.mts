import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { mainCheckoutOf } from '@tooling/github/checkouts';
import type { Hook, HookOutcome } from '@tooling/lib/claude-hooks';
import {
  CheckPosture,
  CheckTool,
  CheckTrigger,
  PostureIsOn,
  RuleDiffStartsBackground,
} from '@tooling/monorepo/config/checks';
import { Repository } from '@tooling/monorepo/model';
import type { CheckSchedule, RejectedSetting, ScheduleRow } from '@tooling/monorepo/model/checks';
import { checksOn, reportOnlyRow } from '@tooling/monorepo/model/checks';

import type { HeldFiles } from './held-files.mts';
import type { HookPayload } from './types.mts';
import type {
  CheckTarget,
  RunTargetsOptions,
  SessionTrigger,
  ToolOutcome,
} from '../../run-target.mts';
import type { StopReport } from '../../stop-report.mts';

import { EmptyOutcome } from '../../families/outcome.mts';
import { isInsideRuleDiffPass } from '../../families/rule-diff/judge.mts';
import {
  launchRuleDiffWorker,
  reportStartFailure,
} from '../../families/rule-diff/worker-launch.mts';
import { takeRetiredNotice } from '../../retired-notice.mts';
import { isSessionTrigger, runTargets, SessionTriggers } from '../../run-target.mts';
import { recordStopReport } from '../../stop-report.mts';

import { SessionAgentWrites } from './held-files.mts';
import { checkLocalFiles } from './local-files.mts';
import { CheckRunReport } from './output.mts';
import { PayloadSchema } from './schemas.mts';
import { answerStopHold } from './stop-hold.mts';
import { CheckTargets } from './targets.mts';

const parsePayload = (raw: unknown): HookPayload | null => {
  const parsed = PayloadSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
};

const saveStopReport = (sessionId: string, report: StopReport): void => {
  try {
    recordStopReport(sessionId, report);
  } catch (error) {
    stdout.warn(`The check-runner hook could not save its Stop report: ${messageOf(error)}`);
  }
};

const isRuleDiffScheduled = (schedule: CheckSchedule): boolean =>
  PostureIsOn[schedule[CheckTrigger.AtStop][CheckTool.RuleDiff]] ||
  PostureIsOn[schedule[CheckTrigger.AtSubagentStop][CheckTool.RuleDiff]] ||
  PostureIsOn[schedule[CheckTrigger.AtCommit][CheckTool.RuleDiff]];

const startRuleDiffWorker = (
  { files, root }: CheckTarget,
  schedule: CheckSchedule,
): readonly string[] => {
  if (isInsideRuleDiffPass(process.env) || !isRuleDiffScheduled(schedule)) {
    return [];
  }
  try {
    return Repository.at(root)
      .ruleDiffBackground({ clock: () => Date.now(), launcher: launchRuleDiffWorker })
      .start({ env: process.env, files });
  } catch (error) {
    reportStartFailure(error);
    return [];
  }
};

interface TriggerRun {
  readonly cells: ScheduleRow;
  readonly checkTargets: CheckTargets;
  readonly launchRoot: string;
  readonly payload: HookPayload;
  readonly rejected: readonly RejectedSetting[];
  readonly retiredNotice: string | undefined;
  readonly schedule: CheckSchedule;
  readonly trustLedger: boolean;
  readonly writes: SessionAgentWrites;
}

interface HolderAwareOptions {
  readonly held: HeldFiles;
  readonly runOptions: RunTargetsOptions;
}

const holderAwareOutcomesOf = async (
  targets: readonly CheckTarget[],
  { held, runOptions }: HolderAwareOptions,
): Promise<ToolOutcome[]> => {
  const split = held.split(targets);
  return [
    ...(await runTargets(split.free, runOptions)),
    ...held.reportedWithoutHold(
      await runTargets(split.held, { ...runOptions, cells: reportOnlyRow(runOptions.cells) }),
      split.held,
    ),
  ];
};

const afterEditOutput = async ({
  cells,
  checkTargets,
  launchRoot,
  rejected,
  retiredNotice,
  schedule,
}: TriggerRun): Promise<HookOutcome> => {
  const edited = checkTargets.afterEdit;
  const editedLocal = edited !== null && checkTargets.isLocal(edited) ? [edited] : [];
  const targets = edited === null || editedLocal.length > 0 ? [] : [edited];
  const outcomes = await runTargets(targets, {
    cells,
    launchRoot,
    trigger: CheckTrigger.AfterEdit,
    trustsLedger: false,
  });
  const ruleDiffNotes = targets.flatMap(target => startRuleDiffWorker(target, schedule));
  const local = await checkLocalFiles(editedLocal, {
    cells,
    launchRoot,
    trigger: CheckTrigger.AfterEdit,
  });
  return CheckRunReport.of({
    local,
    mayHold: true,
    outcomes:
      ruleDiffNotes.length === 0
        ? outcomes
        : [
            ...outcomes,
            {
              outcome: { ...EmptyOutcome, notes: ruleDiffNotes },
              posture: CheckPosture.Warn,
              tool: CheckTool.RuleDiff,
            },
          ],
    rejected,
    retiredNotice,
  }).outcomeAt(CheckTrigger.AfterEdit);
};

const atStopOutput = async ({
  cells,
  checkTargets,
  launchRoot,
  payload,
  rejected,
  retiredNotice,
  trustLedger,
  writes,
}: TriggerRun): Promise<HookOutcome> => {
  const startedAt = Date.now();
  const outcomes = await holderAwareOutcomesOf(checkTargets.atStop, {
    held: writes.held,
    runOptions: { cells, launchRoot, trigger: CheckTrigger.AtStop, trustsLedger: trustLedger },
  });
  const local = await checkLocalFiles(checkTargets.atStopLocal, {
    cells,
    launchRoot,
    trigger: CheckTrigger.AtStop,
  });
  const mayHold = payload.stop_hook_active !== true;
  const report = CheckRunReport.of({ local, mayHold, outcomes, rejected, retiredNotice });
  if (payload.session_id === undefined) {
    return report.outcomeAt(CheckTrigger.AtStop);
  }
  saveStopReport(payload.session_id, report.stopReport);
  if (mayHold) {
    writes.recordStopPass({ now: startedAt });
  }
  return answerStopHold(payload.session_id, report.outcomeAt(CheckTrigger.AtStop));
};

const atSubagentStopOutput = async ({
  cells,
  checkTargets,
  launchRoot,
  payload,
  rejected,
  retiredNotice,
  writes,
}: TriggerRun): Promise<HookOutcome> => {
  const outcomes = await holderAwareOutcomesOf(checkTargets.atSubagentStop(writes.writtenByAgent), {
    held: writes.heldByOtherAgents,
    runOptions: {
      cells,
      launchRoot,
      trigger: CheckTrigger.AtSubagentStop,
      trustsLedger: false,
    },
  });
  return CheckRunReport.of({
    mayHold: payload.stop_hook_active !== true,
    outcomes,
    rejected,
    retiredNotice,
  }).outcomeAt(CheckTrigger.AtSubagentStop);
};

const TriggerOutputs: Record<SessionTrigger, (run: TriggerRun) => Promise<HookOutcome>> = {
  [CheckTrigger.AfterEdit]: afterEditOutput,
  [CheckTrigger.AtStop]: atStopOutput,
  [CheckTrigger.AtSubagentStop]: atSubagentStopOutput,
};

interface RetiredNoticeOptions {
  readonly checkTargets: CheckTargets;
  readonly payload: HookPayload;
  readonly trigger: SessionTrigger;
}

const recordedRetiredNoticeOf = (notice: string, sessionId: string): string | undefined => {
  try {
    return takeRetiredNotice(sessionId) ? notice : undefined;
  } catch (error) {
    stdout.warn(
      `The check-runner hook could not record its retired-settings notice: ${messageOf(error)}`,
    );
    return undefined;
  }
};

const takeRetiredNoticeOnce = (
  notice: string,
  { checkTargets, payload, trigger }: RetiredNoticeOptions,
): string | undefined => {
  if (payload.session_id === undefined) {
    return undefined;
  }
  switch (trigger) {
    case CheckTrigger.AfterEdit:
      return checkTargets.afterEdit === null
        ? undefined
        : recordedRetiredNoticeOf(notice, payload.session_id);
    case CheckTrigger.AtStop:
    case CheckTrigger.AtSubagentStop:
      return recordedRetiredNoticeOf(notice, payload.session_id);
  }
};

interface OutputOptions {
  readonly launchRoot: string;
  readonly trigger: SessionTrigger;
}

const outputFor = async (
  raw: unknown,
  { launchRoot, trigger }: OutputOptions,
): Promise<HookOutcome> => {
  const payload = parsePayload(raw);
  if (payload === null) {
    return null;
  }
  const writes = SessionAgentWrites.of(raw);
  if (trigger === 'after-edit') {
    writes.record({ cwd: launchRoot, now: Date.now() });
  }

  const settings = await Repository.at(launchRoot).checkSettings({
    env: process.env,
    mainCheckoutRoot: mainCheckoutOf(launchRoot),
  });

  const cells = settings.rowAt(trigger);
  const startsWorker = RuleDiffStartsBackground[trigger] && isRuleDiffScheduled(settings.schedule);
  const checkTargets = CheckTargets.of({ launchRoot, payload });
  const retiredNotice =
    settings.retiredNotice === null
      ? undefined
      : takeRetiredNoticeOnce(settings.retiredNotice, { checkTargets, payload, trigger });
  if (
    settings.rejected.length === 0 &&
    retiredNotice === undefined &&
    checksOn(cells).length === 0 &&
    !startsWorker
  ) {
    return null;
  }
  return TriggerOutputs[trigger]({
    cells,
    checkTargets,
    launchRoot,
    payload,
    rejected: settings.rejected,
    retiredNotice,
    schedule: settings.schedule,
    trustLedger: settings.trustLedger,
    writes,
  });
};

/**
 * Answers an edit, a subagent's stop or a stop with the verdict of each checker the schedule turns
 * on at the trigger the run's first argument names: after an edit over the one file the tool
 * produced, at a subagent's stop over the files that subagent wrote and that still differ from
 * `HEAD`, and at `Stop` over the files the session wrote that still differ from `HEAD`, then over
 * the local files it wrote, which are only ever reported.
 *
 * The schedule is the launch checkout's `checks.config.mts` with the machine's overrides applied,
 * and a posture of `fix` or `block` holds the turn on what its checker found in a committed file,
 * never in a local one or in one a still-running agent holds, which is checked and reported without
 * being rewritten. At `Stop` a Stop the harness is already continuing is still checked and
 * rewritten but never held again, which is the harness's loop guard.
 *
 * After an edit the hook also starts a detached background judgment of the rewritten file, so the
 * verdict is stored before `Stop` or a commit asks for it. It starts only once the fixers have run,
 * because hooks on the same event run in parallel and a separate hook would judge a blob the
 * fixers' rewrite then replaces.
 *
 * @param {unknown} payload The tool call or the stop, as the harness sent it.
 * @param {HookContext} context The run's context, carrying the trigger and the launch checkout.
 *
 * @returns {Promise<HookOutcome>} The verdict, or `null` where there is nothing to say.
 */
export const hook: Hook = async (payload, context) => {
  const trigger = context.args.at(0);
  if (!isSessionTrigger(trigger)) {
    stdout.error(`The check-runner hook takes one of: ${SessionTriggers.join(', ')}`);
    return null;
  }
  return outputFor(payload, { launchRoot: context.checkoutRoot, trigger });
};
