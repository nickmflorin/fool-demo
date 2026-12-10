import { join } from 'node:path';

import { touchedStateDir } from '@tooling/github/checkouts';
import { orphanedStashNotes, OutgoingPush, StagedCommit } from '@tooling/github/outgoing';
import { pullRequestIsReady } from '@tooling/github/pull-requests/references';
import type { RunCommand } from '@tooling/lib/processes';
import { CommandInterruptedError, spawnCommandWith } from '@tooling/lib/processes';
import type { CheckTool, GitTrigger } from '@tooling/monorepo/config/checks';
import { CheckCondition, CheckTrigger, CommandChecks } from '@tooling/monorepo/config/checks';
import type {
  CheckScopes,
  MemberRow,
  RejectedSetting,
  ScheduleRow,
} from '@tooling/monorepo/model/checks';
import { isInstallStale } from '@tooling/monorepo/workspaces/install-state';

import type { GitOutcome } from './file-checks.mts';

import {
  markCoversCommits,
  readLocalVerifyingMark,
} from '../../../skills/local-verifying/index.mts';
import { EmptyOutcome } from '../../families/outcome.mts';
import { SessionAgentWrites } from '../../hooks/check-runner/held-files.mts';

import { runCommandChecks, runFileChecks } from './file-checks.mts';
import { reachedWorkspacesOf } from './plan.mts';
import { runRuleCards } from './rule-cards.mts';

export { restoreInterrupted } from '@tooling/github/outgoing';
export type { GitTrigger } from '@tooling/monorepo/config/checks';

const spawnCommand = spawnCommandWith(process.env);

const ScratchWorktreesDirectory = 'scratch-worktrees';

/**
 * Defines the checks that compile or run the code against what `node_modules` holds.
 */
const InstallReadingChecks = ['typecheck', 'test'] as const satisfies readonly CheckTool[];

/**
 * Defines the finding a commit or a push reports in place of those checks where the install is
 * stale.
 *
 * Run over an install `yarn.lock` no longer describes, they fail on a module that is not there,
 * which says nothing about the change.
 */
const StaleInstallFinding =
  "node_modules holds an install yarn.lock no longer describes; run 'yarn install' here and try " +
  'again.';

/**
 * Defines the decision a git trigger hands back to the hook.
 */
export interface GitVerdict {
  /**
   * The code the hook exits with: 0 lets the commit or the push proceed, and 1 refuses it.
   */
  readonly code: 0 | 1;
  /**
   * The lines the hook prints to stderr, in order.
   */
  readonly lines: readonly string[];
}

/**
 * Defines what {@link composeGitVerdict} composes from, beside the trigger that fired.
 */
export interface ComposeGitVerdictOptions {
  readonly notes: readonly string[];
  readonly outcomes: readonly GitOutcome[];
  readonly rejected: readonly RejectedSetting[];
}

const sectionOf = ({ label, outcome, posture, tool }: GitOutcome): string[] => [
  `${label ?? tool}: ${String(outcome.findings.length)} finding(s)` +
    (posture === 'warn' ? ', reported and let through.' : '.'),
  ...outcome.findings,
  ...(outcome.guidance === '' ? [] : [outcome.guidance]),
];

const timingsOf = (outcomes: readonly GitOutcome[]): string[] => {
  const secondsByName = outcomes.reduce((totals, entry) => {
    const name = entry.label ?? entry.tool;
    return entry.elapsedMs === undefined
      ? totals
      : totals.set(name, (totals.get(name) ?? 0) + entry.elapsedMs / 1000);
  }, new Map<string, number>());
  return secondsByName.size === 0
    ? []
    : [
        'check-runner timings: ' +
          [...secondsByName].map(([name, seconds]) => `${name} ${seconds.toFixed(1)}s`).join(', ') +
          '.',
      ];
};

/**
 * Composes the verdict from what every check did: a refusal carrying every finding a holding
 * posture produced, or the rest reported and the operation let through.
 */
export const composeGitVerdict = (
  trigger: GitTrigger,
  { notes, outcomes, rejected }: ComposeGitVerdictOptions,
): GitVerdict => {
  const found = outcomes.filter(entry => entry.outcome.findings.length > 0);
  const held = found.filter(entry => entry.posture !== 'warn');
  const rewrote = outcomes.flatMap(entry =>
    entry.outcome.rewrote.map(path => `${entry.tool}: ${path}`),
  );
  const lines = [
    ...rejected.map(({ file, key, reason }) => `${file}: ${key} ${reason}.`),
    ...notes,
    ...outcomes.flatMap(entry => entry.outcome.notes),
    ...timingsOf(outcomes),
    ...(rewrote.length > 0
      ? [`check-runner rewrote and re-staged ${String(rewrote.length)} file(s):`, ...rewrote]
      : []),
    ...found.flatMap(sectionOf),
  ];
  if (held.length === 0) {
    return { code: 0, lines };
  }
  const count = held.reduce((total, entry) => total + entry.outcome.findings.length, 0);
  return {
    code: 1,
    lines: [
      ...lines,
      `check-runner (${trigger}) refuses the ${trigger === 'at-commit' ? 'commit' : 'push'} on ` +
        `${String(count)} finding(s). Resolve them, or move the cell to warn or off in ` +
        'checks.config.local.mts.',
    ],
  };
};

export interface RunGitChecksOptions {
  /**
   * A callback invoked with the checkout root that lists the background agents of the session that
   * may still be writing in the checkout.
   *
   * @default the agents {@link SessionAgentWrites} records as holding a file under the root
   */
  readonly agentsWriting?: (root: string) => readonly string[];
  readonly cells: ScheduleRow;
  /**
   * The conditions the schedule sets at the trigger, a check absent from it being unconditioned.
   */
  readonly conditions: Readonly<Partial<Record<CheckTool, CheckCondition>>>;
  /**
   * Answers whether a pushed branch has a pull request open for review, which a cell conditioned on
   * `ready-pull-request` runs only for.
   *
   * @default `pullRequestIsReady`, which asks GitHub about the repository the push goes to
   */
  readonly isReadyBranch?: (branch: string) => boolean;
  /**
   * The checkout the checkers' binaries resolve from where the checkout being checked carries none.
   *
   * @default root
   */
  readonly launchRoot?: string;
  /**
   * The repository validators on at the trigger, which the validators check runs in place of its
   * own cell.
   */
  readonly members: MemberRow;
  /**
   * A callback invoked with each line the developer needs before the run ends.
   *
   * The command that recovers a partly staged file's unstaged edits is printed before those edits
   * leave the working tree, not with the verdict a signal may never let the run reach.
   *
   * @default a function that discards the line
   */
  readonly notify?: (line: string) => void;
  /**
   * A callback invoked with the checkout root that lists the workspaces the checkout's change
   * reaches, which a check scoped to `affected` runs where one of them is a workspace it covers.
   *
   * @default local-verifying's selection, by what imports each changed file, read at a commit
   *   from the index the commit records
   */
  readonly reachedWorkspaces?: (root: string) => readonly string[];
  /**
   * The ref lines git handed the pre-push hook on stdin; empty at a commit.
   */
  readonly refs: string;
  readonly rejected: readonly RejectedSetting[];
  /**
   * The URL of the remote the push goes to, which git hands the pre-push hook; absent at a commit.
   */
  readonly remoteUrl?: string;
  readonly root: string;
  /**
   * The function commands run through.
   *
   * @default spawnCommand
   */
  readonly run?: RunCommand;
  readonly scopes: CheckScopes;
  /**
   * The directory a scratch worktree is made under.
   *
   * @default `scratch-worktrees` under the check runner's state directory
   */
  readonly scratchDirectory?: string;
  /**
   * The id of the Claude Code session the commit or the push runs in, or undefined outside one.
   *
   * A git hook receives no Claude Code hook payload, so the session is known only from the
   * environment Claude Code sets.
   */
  readonly sessionId?: string;
  readonly trigger: GitTrigger;
  readonly trustLedger: boolean;
}

/**
 * Runs every check the schedule turns on at a git trigger and decides whether the commit or the
 * push proceeds.
 *
 * A commit concluding a merge is judged on the files it wrote itself, because the other side's
 * files carry whatever its branch let through and are that branch's to answer for.
 */
export const runGitChecks = async (options: RunGitChecksOptions): Promise<GitVerdict> => {
  try {
    return await runChecksAt(options);
  } catch (error) {
    if (error instanceof CommandInterruptedError) {
      return {
        code: 1,
        lines: [
          `check-runner (${options.trigger}) stopped: ${error.message}, so the ` +
            `${options.trigger === 'at-commit' ? 'commit' : 'push'} is refused.`,
        ],
      };
    }
    throw error;
  }
};

const runChecksAt = async ({
  agentsWriting = checkout =>
    sessionId === undefined
      ? []
      : SessionAgentWrites.of({ session_id: sessionId }).held.agentsWithin(checkout),
  cells: scheduled,
  conditions,
  isReadyBranch = branch => pullRequestIsReady(branch, { remoteUrl, root }),
  launchRoot,
  members: scheduledMembers,
  notify = () => undefined,
  reachedWorkspaces = checkout =>
    reachedWorkspacesOf({ cwd: checkout, index: trigger === CheckTrigger.AtCommit, run }),
  refs,
  rejected,
  remoteUrl,
  root,
  run = spawnCommand,
  scopes,
  scratchDirectory = join(touchedStateDir(), ScratchWorktreesDirectory),
  sessionId,
  trigger,
  trustLedger,
}: RunGitChecksOptions): Promise<GitVerdict> => {
  const notes = orphanedStashNotes(root, { run });
  const outcomes: GitOutcome[] = [];
  const pushed = OutgoingPush.of(root, { refs });
  const commit = trigger === 'at-commit' ? StagedCommit.at(root) : null;
  const { paths, structuralPaths } = commit ?? pushed;
  const waiting = CommandChecks.filter(
    tool =>
      trigger === CheckTrigger.AtPush &&
      scheduled[tool] !== 'off' &&
      conditions[tool] === CheckCondition.ReadyPullRequest,
  );
  const isReady = waiting.length > 0 && pushed.branches.some(branch => isReadyBranch(branch));
  const unmet = isReady ? [] : waiting;
  if (unmet.length > 0) {
    notes.push(
      `${unmet.join(', ')} skipped: no pushed branch has a pull request open for review, or ` +
        'GitHub could not say.',
    );
  }
  const cells = { ...scheduled, ...Object.fromEntries(unmet.map(tool => [tool, 'off'] as const)) };
  const members = unmet.includes('validators') ? new Map() : scheduledMembers;
  if (commit !== null) {
    if (commit.concludesMerge) {
      notes.push(
        'the commit concludes a merge, so only the files it wrote itself were checked; a file ' +
          'the merge brought in unchanged is left to the branch it came from.',
      );
    }
    if (commit.files.length > 0) {
      const files = await runFileChecks({
        cells,
        launchRoot: launchRoot ?? root,
        notify,
        partlyStaged: commit.partlyStaged,
        root,
        run,
        staged: commit.files,
        trustLedger,
      });
      notes.push(...files.notes);
      outcomes.push(...files.outcomes);
    }
    const cardsPosture = cells['rule-cards'];
    if (commit.paths.length > 0 && cardsPosture !== 'off') {
      const cards = runRuleCards({
        partlyStaged: commit.partlyStaged,
        posture: cardsPosture,
        root,
        staged: commit.paths,
      });
      if (cards !== null) {
        outcomes.push(cards);
      }
    }
  }
  const skipped = CommandChecks.filter(tool => cells[tool] !== 'off');
  if (pushed.commits.length === 0 && pushed.elsewhere.length > 0) {
    if (skipped.length > 0) {
      notes.push(
        `${skipped.join(', ')} skipped: the checks run over HEAD's tree, and ` +
          `${pushed.elsewhere.join(', ')} pushes another; CI checks the pushed commits.`,
      );
    }
    return composeGitVerdict(trigger, { notes, outcomes, rejected });
  }
  if (pushed.elsewhere.length > 0) {
    notes.push(
      `${pushed.elsewhere.join(', ')} not checked locally: each pushes a tree other than HEAD's, ` +
        'which the checks run over; CI checks them.',
    );
  }
  const mark = trigger === 'at-push' && trustLedger ? readLocalVerifyingMark(root) : null;
  if (
    mark !== null &&
    mark.gaps.length === 0 &&
    mark.judgmentCalls.length === 0 &&
    markCoversCommits(root, mark, pushed.commits)
  ) {
    if (skipped.length > 0) {
      notes.push(
        `${skipped.join(', ')} skipped: the local-verifying run at ${mark.recordedAt} covers ` +
          'this push.',
      );
    }
  } else {
    const stale = InstallReadingChecks.flatMap((tool): GitOutcome[] => {
      const posture = cells[tool];
      return posture === 'off'
        ? []
        : [{ outcome: { ...EmptyOutcome, findings: [StaleInstallFinding] }, posture, tool }];
    });
    const isStale = stale.length > 0 && isInstallStale(root);
    if (isStale) {
      outcomes.push(...stale);
    }
    let affected: null | readonly string[] = null;
    const ran = runCommandChecks({
      agentsWriting: agentsWriting(root),
      cells: isStale
        ? { ...cells, ...Object.fromEntries(stale.map(({ tool }) => [tool, 'off'] as const)) }
        : cells,
      members,
      notify,
      root,
      run,
      scope: {
        affected: () => (affected ??= reachedWorkspaces(root)),
        paths,
        structuralPaths,
      },
      scopes,
      scratchDirectory,
      trigger,
    });
    if (ran.refusal !== undefined) {
      const { lines } = composeGitVerdict(trigger, { notes, outcomes, rejected });
      return { code: 1, lines: [...lines, ran.refusal] };
    }
    notes.push(...ran.notes);
    outcomes.push(...ran.outcomes);
  }
  return composeGitVerdict(trigger, { notes, outcomes, rejected });
};
