import { join } from 'node:path';

import { GitClient } from '@tooling/github/client';
import { git } from '@tooling/github/git';
import { withHiddenChanges, withStagedContent } from '@tooling/github/outgoing';
import type { Argv, CommandResult, RunCommand } from '@tooling/lib/processes';
import { runToEnd } from '@tooling/lib/processes';
import { localFindingsIn } from '@tooling/lib/validator';
import type { CheckPosture, CheckTool, GitTrigger } from '@tooling/monorepo/config/checks';
import {
  CheckTrigger,
  CommandCheckPathspecs,
  CommandChecks,
} from '@tooling/monorepo/config/checks';
import { isTypeScriptPath } from '@tooling/monorepo/config/extensions';
import { ScratchWorktree, ScratchWorktreeSource } from '@tooling/monorepo/model';
import type {
  CheckScopes,
  MemberRow,
  ScheduleRow,
  SelectionScope,
} from '@tooling/monorepo/model/checks';
import { selectionOf } from '@tooling/monorepo/model/checks';

import type { PlannedCheck } from './plan.mts';
import type { CheckOutcome } from '../../families/outcome.mts';

import { EmptyOutcome } from '../../families/outcome.mts';
import { runTargets } from '../../run-target.mts';

import {
  hiddenPathspecsOf,
  LibraryCheck,
  planOf,
  tailOf,
  validatorPlansOf,
  withFamiliesMerged,
} from './plan.mts';

/**
 * Defines what one check did at a git trigger.
 */
export interface GitOutcome {
  /**
   * The milliseconds the check took, absent where nothing ran to measure.
   */
  readonly elapsedMs?: number;
  /**
   * The name the outcome is reported under, where one run carried more than its tool.
   *
   * @default the tool
   */
  readonly label?: string;
  readonly outcome: CheckOutcome;
  readonly posture: Exclude<CheckPosture, 'off'>;
  readonly tool: CheckTool;
}

const localNotesOf = (name: string, { stderr, stdout }: CommandResult): string[] =>
  [...localFindingsIn(stdout), ...localFindingsIn(stderr)].map(
    finding => `${name} reports a local file, which fails nothing: ${finding.trim()}`,
  );

const now = (): number => Date.now();

interface RunCommandChecksOptions {
  /**
   * The background agents of the session that may still be writing in the checkout.
   */
  readonly agentsWriting: readonly string[];
  readonly cells: ScheduleRow;
  readonly members: MemberRow;
  readonly notify: (line: string) => void;
  readonly root: string;
  readonly run: RunCommand;
  readonly scope: SelectionScope;
  readonly scopes: CheckScopes;
  /**
   * The directory a scratch worktree is made under.
   */
  readonly scratchDirectory: string;
  readonly trigger: GitTrigger;
}

/**
 * Defines what the command checks did: their outcomes and the notes beside them, or the refusal
 * that kept them from running.
 */
export type CommandChecksRun =
  | {
      readonly notes: readonly string[];
      readonly outcomes: readonly GitOutcome[];
      readonly refusal?: never;
    }
  | { readonly notes?: never; readonly outcomes?: never; readonly refusal: string };

/**
 * Runs the command checks the schedule turns on at a git trigger over what the commit or the push
 * carries, refusing the operation where no scratch worktree can be made for them.
 *
 * Where a background agent of the session may still be writing in the checkout, the checks run in a
 * scratch worktree rather than with the checkout's changes hidden in a stash, because hiding the
 * tree while background agents wrote in it lost their work.
 */
export const runCommandChecks = ({
  agentsWriting,
  cells,
  members,
  notify,
  root,
  run,
  scope,
  scopes,
  scratchDirectory,
  trigger,
}: RunCommandChecksOptions): CommandChecksRun => {
  const index = trigger === CheckTrigger.AtCommit;
  const planned = withFamiliesMerged(
    CommandChecks.flatMap((tool): PlannedCheck[] => {
      if (tool === 'validators') {
        return validatorPlansOf(members);
      }
      const posture = cells[tool];
      return posture === 'off'
        ? []
        : [
            {
              pathspecs: CommandCheckPathspecs[tool],
              plan: planOf(selectionOf(scopes, tool), { index, scope }),
              posture,
              tool,
            },
          ];
    }),
    { index },
  );
  const runnable = planned.flatMap(({ label, pathspecs, plan, posture, tool }) =>
    plan.kind === 'run' ? [{ label, pathspecs, plan, posture, tool }] : [],
  );
  if (runnable.length === 0) {
    return { notes: [], outcomes: [] };
  }

  const runIn = (cwd: string): GitOutcome[] => {
    const outcomes: GitOutcome[] = [];
    for (const { label, plan, posture, tool } of runnable) {
      const name = label ?? tool;
      const startedAt = now();
      let failure: null | string = null;
      const notes: string[] = [];
      for (const command of plan.commands) {
        const line = command.join(' ');
        const result = runToEnd(run, command, { cwd });
        if (result.status !== 0) {
          failure = [`${name}: \`${line}\` exited ${String(result.status)}`, tailOf(result)].join(
            '\n',
          );
          break;
        }
        notes.push(...localNotesOf(name, result));
      }
      outcomes.push({
        elapsedMs: now() - startedAt,
        label,
        outcome: { ...EmptyOutcome, findings: failure === null ? [] : [failure], notes },
        posture,
        tool,
      });
    }
    return outcomes;
  };

  if (agentsWriting.length === 0) {
    return {
      notes: [],
      outcomes: withHiddenChanges(root, () => runIn(root), {
        notify,
        now,
        pathspecs: index ? hiddenPathspecsOf(runnable) : null,
        trigger,
      }),
    };
  }
  const agents = agentsWriting.join(', ');
  const ran = ScratchWorktree.runIn(
    {
      checkoutRoot: root,
      directory: scratchDirectory,
      git: GitClient.at({ cwd: root }),
      source: index ? ScratchWorktreeSource.Index : ScratchWorktreeSource.Head,
    },
    runIn,
  );
  if (ran.error !== undefined) {
    return {
      refusal:
        `check-runner (${trigger}) refuses the ${index ? 'commit' : 'push'}: background agent(s) ` +
        `${agents} of this session may still be writing in this checkout, so its changes are not ` +
        `hidden, and ${ran.error.message}.`,
    };
  }
  return {
    notes: [
      `the checks ran on a scratch worktree of the ${index ? 'staged index' : 'pushed head'}, ` +
        `because background agent(s) ${agents} of this session may still be writing in this ` +
        'checkout.',
      ...(ran.data.removalFailure === null ? [] : [`${ran.data.removalFailure.message}.`]),
    ],
    outcomes: ran.data.result,
  };
};

/**
 * Defines what is generated before the type-aware lint can resolve the types a staged file reads,
 * each run only when a staged path reaches it.
 *
 * No workspace generates types today, so the list is empty.
 */
const TypedLintPreparations: readonly { readonly command: Argv; readonly inputs: RegExp }[] = [];

interface PrepareOptions {
  readonly root: string;
  readonly run: RunCommand;
  readonly staged: readonly string[];
}

interface FailedCommand {
  readonly line: string;
  readonly result: ReturnType<RunCommand>;
}

const failuresOf = (commands: readonly Argv[], { root, run }: PrepareOptions): FailedCommand[] =>
  commands.flatMap(command => {
    const result = runToEnd(run, command, { cwd: root });
    return result.status === 0 ? [] : [{ line: command.join(' '), result }];
  });

interface TypedLintPreparation {
  readonly notes: readonly string[];
  readonly refusals: readonly string[];
}

/**
 * Prepares the type-aware lint over the staged files, refusing where a compiled library a staged
 * TypeScript file reads has a `dist/` that is absent or stale.
 *
 * The compiled libraries resolve through their gitignored `dist/`, and nothing here builds one: a
 * stale `dist/` makes the lint resolve their types as `any`, so the lint is refused and the refusal
 * carries the check's own output, which names the build to run.
 */
const prepareTypedLint = (options: PrepareOptions): TypedLintPreparation => {
  const typed = options.staged.filter(path => isTypeScriptPath(path));
  return {
    notes: failuresOf(
      TypedLintPreparations.filter(({ inputs }) =>
        options.staged.some(path => inputs.test(path)),
      ).map(({ command }) => command),
      options,
    ).map(
      ({ line, result }) =>
        `eslint-typed may misreport types: \`${line}\` exited ${String(result.status)}`,
    ),
    refusals: failuresOf(
      typed.length === 0 ? [] : [[...LibraryCheck, '--files', ...typed]],
      options,
    ).map(({ line, result }) =>
      [`eslint-typed: \`${line}\` exited ${String(result.status)}`, tailOf(result)].join('\n'),
    ),
  };
};

/**
 * Stages the files a check rewrote or removed, each read as the literal path it names, so a path
 * opening with `:` is not read as pathspec magic.
 */
export const restage = (paths: readonly string[], root: string): void => {
  git(['--literal-pathspecs', 'add', '--pathspec-from-file=-', '--pathspec-file-nul'], {
    cwd: root,
    input: paths.join('\0'),
  });
};

interface RunFileChecksOptions {
  readonly cells: ScheduleRow;
  readonly launchRoot: string;
  readonly notify: (line: string) => void;
  /**
   * The staged files that also carry unstaged changes, a subset of the staged files.
   */
  readonly partlyStaged: readonly string[];
  readonly root: string;
  readonly run: RunCommand;
  readonly staged: readonly string[];
  readonly trustLedger: boolean;
}

interface FileChecksRun {
  readonly notes: readonly string[];
  readonly outcomes: readonly GitOutcome[];
}

export const runFileChecks = async ({
  cells,
  launchRoot,
  notify,
  partlyStaged,
  root,
  run,
  staged,
  trustLedger,
}: RunFileChecksOptions): Promise<FileChecksRun> => {
  const partial = new Set(partlyStaged);
  const whole = staged.filter(path => !partial.has(path));
  const outcomes: GitOutcome[] = [];
  const typedPosture = cells['eslint-typed'];
  const prepared: TypedLintPreparation =
    typedPosture === 'off' ? { notes: [], refusals: [] } : prepareTypedLint({ root, run, staged });
  const notes = [...prepared.notes];
  const isTypedLintRefused = prepared.refusals.length > 0;
  if (typedPosture !== 'off' && isTypedLintRefused) {
    outcomes.push({
      outcome: { ...EmptyOutcome, findings: [...prepared.refusals] },
      posture: typedPosture,
      tool: 'eslint-typed',
    });
  }
  /* A refused lint is not run: against a stale `dist/` it reports the libraries' types as `any`,
     which buries the one finding that names the cause. */
  const fileCells: ScheduleRow = isTypedLintRefused ? { ...cells, 'eslint-typed': 'off' } : cells;
  if (whole.length > 0) {
    const ran = await runTargets([{ files: whole.map(path => join(root, path)), root }], {
      cells: fileCells,
      launchRoot,
      snapshotSource: 'index',
      trigger: 'at-commit',
      trustsLedger: trustLedger,
    });
    const rewrote = [...new Set(ran.flatMap(({ outcome }) => outcome.rewrote))];
    if (rewrote.length > 0) {
      restage(rewrote, root);
    }
    outcomes.push(...ran);
  }
  if (partlyStaged.length > 0) {
    const ran = await withStagedContent(
      root,
      async () => {
        const result = await runTargets(
          [{ files: partlyStaged.map(path => join(root, path)), root }],
          { cells: fileCells, launchRoot, trigger: 'at-commit', trustsLedger: false },
        );
        return { result, rewrote: result.flatMap(({ outcome }) => outcome.rewrote) };
      },
      { notify, now, paths: partlyStaged },
    );
    outcomes.push(
      ...ran.map(({ elapsedMs, outcome, posture, tool }) => ({
        elapsedMs,
        outcome: {
          ...outcome,
          findings: [
            ...outcome.findings,
            ...outcome.rewrote.map(
              path =>
                `${path}: ${tool} would rewrite the staged content, and the file also has ` +
                'unstaged changes, so nothing was rewritten. Stage the whole file, or fix the ' +
                'staged hunks by hand, then commit again.',
            ),
          ],
          rewrote: [],
        },
        posture,
        tool,
      })),
    );
  }
  return { notes, outcomes };
};
