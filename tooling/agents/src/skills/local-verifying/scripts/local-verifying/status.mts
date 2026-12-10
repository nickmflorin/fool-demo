import { stdout } from '@larder/node-lib/output/stdout';
import { FamilyTiers, JudgmentCallKind } from '@tooling/monorepo/config/local-verifying';

import type { Planned, Session } from './types.mts';

import { recordLocalVerifyingMark } from '../../marks.mts';

import {
  CarriesNamedSpecRun,
  namedSpecRunOf,
  pendingEntriesOf,
  SettledForNext,
  stateOf,
} from './records.mts';
import { markRoundPassed, roundTallyOf } from './rounds.mts';
import { CoverageMode, narrowingGapsOf } from './run-scope.mts';
import { CheckState } from './types.mts';

const PendingStateLabels = {
  [CheckState.Fail]: 'failing',
  [CheckState.LeftToCi]: 'left to CI',
  [CheckState.Never]: 'not run',
  [CheckState.Pass]: 'passing',
  [CheckState.Stale]: 'stale',
  [CheckState.Unavailable]: 'unavailable',
  [CheckState.Waived]: 'waived',
} as const satisfies Record<CheckState, string>;

const CarriesWaiver = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: false,
  [CheckState.Never]: false,
  [CheckState.Pass]: false,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: true,
} as const satisfies Record<CheckState, boolean>;

const LeftUnresolved = {
  [CheckState.Fail]: true,
  [CheckState.LeftToCi]: false,
  [CheckState.Never]: false,
  [CheckState.Pass]: false,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: true,
  [CheckState.Waived]: false,
} as const satisfies Record<CheckState, boolean>;

const EarnsMark = {
  [CheckState.Fail]: false,
  [CheckState.LeftToCi]: false,
  [CheckState.Never]: false,
  [CheckState.Pass]: true,
  [CheckState.Stale]: false,
  [CheckState.Unavailable]: false,
  [CheckState.Waived]: true,
} as const satisfies Record<CheckState, boolean>;

export type StatusSession = Pick<Session, 'options' | 'repository' | 'root'>;

/**
 * Prints each planned check with where it stands, the checks left to CI in whole or in part with
 * their reasons, the waived checks and the passes over named specs with theirs, and the rounds
 * spent since the later of the last PASSING and the newest base update. It records a mark, the
 * judgment calls and the left-to-CI checks included, where no check is failing or unavailable and
 * at least one passed or was waived, and returns zero only where every check has passed, is waived
 * or is left to CI whole, which stamps a new PASSING.
 *
 * Under `--since` the mark carries the since point and a gap naming the commits it covered, so the
 * push gate never treats a pass over those commits alone as a pass over the whole branch.
 */
export const printStatus = (
  { baseTakenAt, plan }: Pick<Planned, 'baseTakenAt' | 'plan'>,
  session: StatusSession,
): number => {
  const states = plan.checks.map(check => ({ check, state: stateOf(session, check) }));
  const tally = roundTallyOf(plan.allChecks, session.root, { baseTakenAt });

  const pending = states.filter(entry => !SettledForNext[entry.state]);

  const waived = states.flatMap(({ check, state }) => {
    if (!CarriesWaiver[state]) {
      return [];
    }
    const waiver = session.repository.checkWaivers.liveFor(check);
    return [{ id: check.id, reason: waiver?.reason ?? 'its waiver is no longer on record' }];
  });

  const namedSpecs = states.flatMap(({ check, state }) => {
    if (!CarriesNamedSpecRun[state]) {
      return [];
    }
    const namedSpecRun = namedSpecRunOf(session, check);
    return namedSpecRun === null
      ? []
      : [{ count: namedSpecRun.specs.length, id: check.id, reason: namedSpecRun.reason }];
  });

  const judgmentCalls = [
    ...waived.map(entry => ({ ...entry, kind: JudgmentCallKind.Waived })),
    ...namedSpecs.map(entry => ({
      id: entry.id,
      kind: JudgmentCallKind.NamedSpecs,
      reason: entry.reason,
    })),
  ];

  const leftToCi = plan.checks.flatMap(check =>
    check.leftToCi === undefined ? [] : [{ id: check.id, reason: check.leftToCi.reason }],
  );

  const unresolved = pending.filter(entry => LeftUnresolved[entry.state]);

  const idWidth = Math.max(0, ...states.map(entry => entry.check.id.length));
  const narrowed = plan.narrowedChanges.map(entry => `${entry.count} ${entry.label}`).join(', ');
  stdout.heading(
    `${session.options.since === undefined ? 'base' : 'since'} ${plan.base.slice(0, 9)} · ` +
      `${plan.changed.length} changed${narrowed === '' ? '' : ` (${narrowed})`} · affected: ` +
      `${plan.affected.join(', ') || 'none'}`,
  );
  if (plan.suitesOnly.length > 0) {
    stdout.muted(
      `suites only: ${plan.suitesOnly.join(', ')} — the change upstream of them moved no type ` +
        'they read, so their typecheck is not planned; --all plans it regardless',
    );
  }

  const namesIn = (mode: CoverageMode): string =>
    plan.coverageModes
      .filter(entry => entry.mode === mode)
      .map(entry => entry.name)
      .join(', ');

  if (plan.movedTestInputs.length > 0 && session.options.all !== true) {
    stdout.muted(
      `${plan.movedTestInputs.join(', ')} changed, and every runner config imports it, so a ` +
        'suite it alone reaches is left to CI, which runs every suite in full; a suite holding a ' +
        'change of its own, or reaching another changed dependency, still runs over that',
    );
  }
  if (plan.coverageModes.some(entry => entry.mode !== CoverageMode.Full)) {
    stdout.muted(
      `coverage: over the change in ${namesIn(CoverageMode.Delta) || 'none'}; not measured in ` +
        `${namesIn(CoverageMode.None) || 'none'}, which hold no changed file; the specs reaching ` +
        `a changed dependency, unmeasured, in ${namesIn(CoverageMode.Related) || 'none'}; left ` +
        `to CI in ${namesIn(CoverageMode.LeftToCi) || 'none'} — --all, or --include ` +
        'test:<workspace> for one, measures in full',
    );
  }
  if (plan.narrowedRoots.length > 0) {
    stdout.muted(
      `${plan.narrowedRoots.join(', ')} changed without moving what anything resolves to, so no ` +
        'workspace was selected for it; --all plans every workspace regardless',
    );
  }
  for (const { check, state } of states) {
    const pendingFiles = SettledForNext[state] ? 0 : pendingEntriesOf(session.root, check).length;
    stdout.write(
      `${String(FamilyTiers[check.family]).padEnd(3)}${state.padEnd(12)}` +
        `${check.id.padEnd(idWidth + 2)}${check.label ?? check.command}` +
        `${pendingFiles > 0 ? ` · ${pendingFiles} to run` : ''}`,
    );
  }
  if (unresolved.length === 0 && states.some(entry => EarnsMark[entry.state])) {
    recordLocalVerifyingMark(session.root, {
      gaps: [
        ...narrowingGapsOf(session.options),
        ...(session.options.since === undefined
          ? []
          : [`covered the commits since ${plan.base.slice(0, 9)} only`]),
        ...pending.map(({ check, state }) => `${check.id} ${PendingStateLabels[state]}`),
      ],
      judgmentCalls,
      leftToCi,
      since: session.options.since === undefined ? undefined : plan.base,
    });
  }
  stdout.write(
    [
      `not covered: ${plan.uncovered.join(', ') || 'none'}`,
      `left to CI: ${leftToCi.map(entry => `${entry.id} (${entry.reason})`).join(', ') || 'none'}`,
      `waived: ${waived.map(entry => `${entry.id} (${entry.reason})`).join(', ') || 'none'}`,
      `named specs: ${
        namedSpecs
          .map(entry => `${entry.id} to ${entry.count} spec file(s) (${entry.reason})`)
          .join(', ') || 'none'
      }`,
      `skipped: ${[...plan.skipped].join(', ') || 'none'}`,
      `included: ${[...plan.included].join(', ') || 'none'}`,
      `rounds since the last pass or base update: ${tally.runs} · ` +
        `${tally.seconds}s in the current time window`,
    ].join('\n'),
  );
  if (pending.length === 0) {
    markRoundPassed(session.root);
    stdout.success('verdict: PASSING');
    return 0;
  }

  const verdict =
    `verdict: NOT PASSING — ${unresolved.length} failing or unavailable, ` +
    `${pending.length - unresolved.length} not yet run at this state`;

  if (unresolved.length === 0) {
    stdout.warn(verdict);
    return 1;
  }
  stdout.error(verdict);
  stdout.write(
    unresolved
      .map(
        ({ check, state }) =>
          `  ${state.padEnd(12)}${check.id}${check.unavailable ? ` (${check.unavailable})` : ''}` +
          `\n    reproduce: ${check.command}`,
      )
      .join('\n'),
  );
  return 1;
};
