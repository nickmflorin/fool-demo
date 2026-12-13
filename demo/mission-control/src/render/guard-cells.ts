import type { CiRunRow, FindingRow } from '../activity.ts';
import type { CodeStage } from '../events.ts';
import type { ChangeTrail, CommitState, FileTrail, JudgeState, Owed } from '../guardrails.ts';
import type { FrameContext } from './context.ts';
import type { GuardMark } from './marks.ts';

import { isFixed, latestRuns } from '../activity.ts';
import { hasLanded } from '../guardrails.ts';
import { changeOwnerOf } from '../tree.ts';
import { baseName, plural } from '../words.ts';

/**
 * Describes what one lane says of one file, and when it last changed.
 */
export interface Cell {
  at: number;
  mark: GuardMark;
  text: string;
}

/**
 * Defines the lanes that say something of each file, where the last two speak for the whole change.
 */
export const FileLanes = ['gate', 'written', 'format', 'judge', 'stop'] as const;

export type FileLane = (typeof FileLanes)[number];

/**
 * Describes a change as the panel draws it: a row a file, then the two stacks they run into.
 */
export interface ChangeCells {
  commit: Cell[];
  files: { cells: Record<FileLane, Cell>; name: string; trail: FileTrail }[];
  push: Cell[];
}

export const Later: Cell = { at: -Infinity, mark: 'later', text: '' };

/**
 * Defines how much each mark asks to be looked at, the most first.
 */
const Rank = {
  clean: 4,
  finding: 0,
  fixed: 3,
  held: 1,
  later: 5,
  running: 2,
  unsaid: 6,
} as const satisfies Record<GuardMark, number>;

/**
 * Returns the cell of several that says the most: what is wrong, then what is under way, then what
 * was fixed.
 */
export const loudest = (cells: readonly Cell[]): Cell =>
  [...cells].sort((a, b) => Rank[a.mark] - Rank[b.mark]).at(0) ?? Later;

/**
 * Tells whether a guardrail is at work on a cell, or waits for something to be put right.
 */
export const isFiring = ({ mark }: Cell): boolean => Rank[mark] <= Rank.running;

/**
 * Tells whether a cell has anything to say yet.
 */
export const isTold = ({ mark }: Cell): boolean => Rank[mark] < Rank.later;

/**
 * Returns a cell as it stands once its moment is behind the change: one the log says nothing of is
 * not still to come.
 */
const past = (cell: Cell, isBehind: boolean): Cell =>
  isBehind && !isTold(cell) ? { ...cell, mark: 'unsaid' } : cell;

const gateCell = ({ hold, written }: FileTrail): Cell => {
  if (hold === null) {
    return written === null ? Later : { at: written.display, mark: 'clean', text: 'no hold' };
  }
  const titles = hold.rules.map(({ title }) => title).join(', ');
  return hold.released === null
    ? {
        at: hold.display,
        mark: 'held',
        text: `HELD ${hold.read.length} of ${hold.total} read: ${titles}`,
      }
    : { at: hold.released, mark: 'clean', text: `${plural(hold.total, 'rule')}: ${titles}` };
};

const linesOf = ({ added, lines, removed }: NonNullable<FileTrail['written']>): string => {
  if (added !== null) {
    return removed > 0 ? `+${added} −${removed}` : `+${added}`;
  }
  return lines > 0 ? plural(lines, 'line') : 'written';
};

const writtenCell = ({ hold, written }: FileTrail): Cell => {
  if (written !== null) {
    return { at: written.display, mark: 'clean', text: linesOf(written) };
  }
  const released = hold?.released ?? null;
  return released === null ? Later : { at: released, mark: 'running', text: 'writing' };
};

const formatCell = ({ format }: FileTrail): Cell =>
  format === null
    ? Later
    : {
        at: format.display,
        mark: format.isRunning ? 'running' : 'clean',
        text: format.isRunning ? 'formatting' : 'formatted',
      };

/**
 * Returns what a lane's findings come to: the first still open, else the last one settled,
 * or undefined with none.
 */
const findingCell = (findings: readonly FindingRow[]): Cell | undefined => {
  const open = findings.find(({ fixed }) => fixed === null);
  if (open !== undefined) {
    return { at: open.raisedDisplay, mark: 'finding', text: open.message };
  }
  return findings
    .slice(-1)
    .map(
      (finding): Cell => ({
        at: finding.fixed?.display ?? finding.raisedDisplay,
        ...(isFixed(finding)
          ? { mark: 'fixed', text: `fixed: ${finding.message}` }
          : { mark: 'clean', text: `dismissed: ${finding.message}` }),
      }),
    )
    .at(0);
};

const judgeMark = {
  failed: 'finding',
  passed: 'clean',
  started: 'running',
} as const satisfies Record<JudgeState, GuardMark>;

const judgeCell = ({ judge }: FileTrail, findings: readonly FindingRow[]): Cell => {
  const found = findingCell(findings);
  if (found !== undefined || judge === null) {
    return found ?? Later;
  }
  return {
    at: judge.display,
    mark: judgeMark[judge.state],
    text: {
      failed: 'found a problem',
      passed: `clean, ${plural(judge.rules, 'rule')}`,
      started: `reading, ${plural(judge.rules, 'rule')}`,
    }[judge.state],
  };
};

const stopCell = ({ stop, written }: FileTrail, findings: readonly FindingRow[]): Cell => {
  const found = findingCell(findings);
  if (found !== undefined) {
    return found;
  }
  if (stop === null || written === null || written.display > stop.display) {
    return Later;
  }
  return {
    at: stop.display,
    mark: stop.isRunning ? 'running' : 'clean',
    text: stop.isRunning ? 'checking' : 'clean',
  };
};

const commitHead = (
  state: CommitState,
  sha: null | string,
  { found, waiting }: { found: number; waiting: number },
): Pick<Cell, 'mark' | 'text'> => {
  switch (state) {
    case 'committed':
      return { mark: 'fixed', text: `COMMITTED ${sha?.slice(0, 7) ?? ''}`.trimEnd() };
    case 'refused':
      // It is tried again once what it was refused on is settled.
      return waiting > 0 || found === 0
        ? { mark: 'finding', text: 'REFUSED' }
        : { mark: 'running', text: 'TRYING AGAIN' };
    case 'restaged':
    case 'started':
      return { mark: 'running', text: 'COMMITTING' };
  }
};

const commitJudge = {
  failed: { mark: 'finding', text: 'judge: a finding' },
  passed: { mark: 'fixed', text: 'judge: 0 findings' },
  started: { mark: 'running', text: 'judge reads it all' },
} as const satisfies Record<JudgeState, Pick<Cell, 'mark' | 'text'>>;

/**
 * Returns the lines the commit lane stacks, which every file's row runs into: what its checks
 * found, what was settled on the way, and how the commit ended.
 */
const commitCells = (
  change: ChangeTrail,
  findings: readonly FindingRow[],
  docs: Owed | undefined,
): Cell[] => {
  if (change.commit === null) {
    return [Later];
  }
  const at = change.commit.display;
  return [
    findingCell(findings) ??
      (hasLanded(change)
        ? { at, mark: 'fixed', text: 'format, lint, spelling' }
        : change.commit.reason === null
          ? { at, mark: 'running', text: `checking ${plural(change.files.length, 'file')}` }
          : { at, mark: 'finding', text: change.commit.reason }),
    ...(change.commit.restaged.length > 0
      ? [
          {
            at,
            mark: 'fixed' as const,
            text: `re-staged ${plural(change.commit.restaged.length, 'file')}`,
          },
        ]
      : []),
    ...(change.judge === null
      ? []
      : [{ at: change.judge.display, ...commitJudge[change.judge.state] }]),
    ...(docs === undefined
      ? []
      : [
          {
            at: docs.display,
            mark: docs.now === 0 ? ('fixed' as const) : ('held' as const),
            text: `doc blocks owed: ${docs.now}`,
          },
        ]),
    {
      at,
      ...commitHead(change.commit.state, change.sha, {
        found: findings.length,
        waiting: findings.filter(({ fixed }) => fixed === null).length,
      }),
    },
  ];
};

/**
 * Returns how the CI run of a push went. A failure a later run of the same pull request got past is
 * told as fixed.
 */
const ciCell = (run: CiRunRow | undefined, isGreenNow: boolean): Cell => {
  switch (run?.state) {
    case 'cancelled':
    case undefined:
      return Later;
    case 'failed':
      return isGreenNow
        ? { at: run.changedDisplay, mark: 'fixed', text: 'CI fixed' }
        : { at: run.changedDisplay, mark: 'finding', text: 'CI failed' };
    case 'passed':
      return { at: run.changedDisplay, mark: 'fixed', text: 'CI passed' };
    case 'started':
      return { at: run.startedDisplay, mark: 'running', text: 'CI running' };
  }
};

const isGreen = (run: CiRunRow | undefined): boolean => {
  switch (run?.state) {
    case 'cancelled':
    case 'failed':
    case 'started':
    case undefined:
      return false;
    case 'passed':
      return true;
  }
};

const pushCells = (
  ctx: FrameContext,
  { pushed, sha, types }: ChangeTrail,
  findings: readonly FindingRow[],
): Cell[] => {
  if (types === null && pushed === null) {
    return [Later];
  }
  const number = pushed?.pullRequest ?? null;
  const run = ctx.state.activity.ciRuns.findLast(entry =>
    sha === null
      ? entry.pullRequest === number
      : entry.sha.startsWith(sha) || sha.startsWith(entry.sha),
  );
  return [
    past(
      findingCell(findings) ??
        (types === null
          ? Later
          : {
              at: types.display,
              mark: types.isRunning ? 'running' : 'clean',
              text: types.isRunning ? 'typecheck' : 'types pass',
            }),
      pushed !== null,
    ),
    pushed === null
      ? Later
      : {
          at: pushed.display,
          mark: 'clean',
          text: number === null ? 'pushed' : `pushed #${number}`,
        },
    ciCell(run, run !== undefined && isGreen(latestRuns(ctx.state.activity).get(run.pullRequest))),
  ];
};

/**
 * Tells whether the background judge raised a finding, rather than one of the checks.
 */
export const isJudged = ({ by }: FindingRow): boolean => {
  switch (by) {
    case 'judge':
      return true;
    case undefined:
      return false;
  }
};

/**
 * Tells whether a file is a page of prose, which the formatter and the code checks pass over.
 */
const isPage = (file: string): boolean => file.endsWith('.md');

/**
 * Returns the findings on the files of one change, raised since it began, whichever of its agents
 * they were raised against.
 */
export const findingsOn = (
  ctx: FrameContext,
  { files, started }: ChangeTrail,
  changeId: string,
): FindingRow[] =>
  Object.values(ctx.state.activity.findings).filter(
    ({ agentId, file, raisedDisplay }) =>
      agentId !== null &&
      raisedDisplay >= started &&
      files.some(entry => entry.file === file) &&
      changeOwnerOf(ctx.state.tree, agentId) === changeId,
  );

/**
 * Returns everything the panel says of one change. `docs` is what it owes in doc blocks, which its
 * commit waits for.
 */
export const cellsOf = (
  ctx: FrameContext,
  change: ChangeTrail,
  changeId: string,
  docs?: Owed,
): ChangeCells => {
  const found = findingsOn(ctx, change, changeId);
  const checked = Map.groupBy(
    found.filter(finding => !isJudged(finding)),
    ({ stage }) => stage,
  );
  const landed = hasLanded(change);

  const onFile = (file: string, stage: CodeStage): FindingRow[] =>
    (checked.get(stage) ?? []).filter(row => row.file === file);
  return {
    commit: commitCells(change, checked.get('commit') ?? [], docs),
    files: change.files.map(trail => ({
      cells: {
        format: past(
          findingCell(onFile(trail.file, 'after-write')) ?? formatCell(trail),
          landed || isPage(trail.file),
        ),
        gate: gateCell(trail),
        judge: past(
          judgeCell(
            trail,
            found.filter(finding => isJudged(finding) && finding.file === trail.file),
          ),
          landed || isPage(trail.file),
        ),
        stop: past(stopCell(trail, onFile(trail.file, 'stop')), landed || isPage(trail.file)),
        written: writtenCell(trail),
      },
      name: baseName(trail.file),
      trail,
    })),
    push: pushCells(ctx, change, checked.get('push') ?? []),
  };
};
