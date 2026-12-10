import { CheckTrigger } from '@tooling/monorepo/config/checks';
import { checksOn } from '@tooling/monorepo/model/checks';

import type * as GitChecks from './verdict.mts';

import { loadCheckSettings } from '../../load-config.mts';

const BoundaryTriggers = ['at-commit', 'at-push'] as const satisfies readonly CheckTrigger[];

type BoundaryTrigger = (typeof BoundaryTriggers)[number];

const isBoundaryTrigger = (value: string | undefined): value is BoundaryTrigger =>
  BoundaryTriggers.includes(value as BoundaryTrigger);

/**
 * Defines the argument that runs no check: `.husky/post-commit` passes it once a commit has been
 * made, so it is not a trigger and has no schedule cell.
 */
const AfterCommitArgument = 'after-commit';

const messageOfError = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/**
 * Defines the module the committed index is put right through, which a test replaces and which the
 * entry point loads lazily so that an uninstalled checkout still exits cleanly after a commit.
 */
export interface IndexSync {
  readonly syncCommittedIndex: (root: string) => string[];
}

export type LoadIndexSync = () => Promise<IndexSync>;

/**
 * Defines the module the checks are loaded from once the schedule has something on, which a test
 * replaces to reach the refusal an uninstalled checkout produces.
 */
export type LoadGitChecks = () => Promise<typeof GitChecks>;

export interface RunChecksOptions {
  /**
   * The trigger, then at a push the URL of the remote the push goes to, as git hands the hook it.
   */
  readonly argv: readonly string[];
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly load: LoadGitChecks;
  /**
   * The loader of the committed-index repair `after-commit` runs, which a test replaces.
   */
  readonly loadIndexSync: LoadIndexSync;
  /**
   * A callback invoked with each line the developer needs before the verdict.
   *
   * @default a function that discards the line
   */
  readonly notify?: (line: string) => void;
  /**
   * The text the hook received on stdin, which holds the pushed ref lines at a push.
   */
  readonly refs: string;
  readonly root: string;
}

/**
 * Defines what the command prints to stderr and the code it exits with.
 */
export interface RunChecksVerdict {
  readonly code: 0 | 1 | 2;
  readonly lines: readonly string[];
}

/**
 * Puts right the index entries a pathspec commit left at their pre-fix text, and reports what it
 * did, never failing the commit that has already happened.
 */
const syncIndexAfterCommit = async (
  loadIndexSync: LoadIndexSync,
  root: string,
): Promise<RunChecksVerdict> => {
  let reset: string[];
  try {
    reset = await loadIndexSync().then(({ syncCommittedIndex }) => syncCommittedIndex(root));
  } catch (error) {
    return {
      code: 0,
      lines: [
        `check-runner: the index may hold the text of the committed files from before the fixers ` +
          `ran, because it could not be checked (${messageOfError(error)}).`,
      ],
    };
  }
  return {
    code: 0,
    lines:
      reset.length === 0
        ? []
        : [
            `check-runner: put ${String(reset.length)} committed file(s) back in the index, ` +
              'which a pathspec commit left at their text before the fixers ran:',
            ...reset,
          ],
  };
};

/**
 * Runs the boundary's checks and decides whether the git operation proceeds.
 */
export const runChecks = async ({
  argv,
  env,
  load,
  loadIndexSync,
  notify,
  refs,
  root,
}: RunChecksOptions): Promise<RunChecksVerdict> => {
  const trigger = argv.at(0);
  if (trigger === AfterCommitArgument) {
    return syncIndexAfterCommit(loadIndexSync, root);
  }
  if (!isBoundaryTrigger(trigger)) {
    return {
      code: 2,
      lines: [`run-checks takes one of: ${[...BoundaryTriggers, AfterCommitArgument].join(', ')}`],
    };
  }
  const settings = await loadCheckSettings({ env, root });
  const cells = settings.rowAt(trigger);
  const retiredLines = settings.retiredNotice === null ? [] : [settings.retiredNotice];
  if (checksOn(cells).length === 0) {
    return {
      code: 0,
      lines: [
        ...settings.rejected.map(({ file, key, reason }) => `${file}: ${key} ${reason}.`),
        ...retiredLines,
      ],
    };
  }
  let checks: Awaited<ReturnType<LoadGitChecks>>;
  try {
    checks = await load();
  } catch (error) {
    return {
      code: 1,
      lines: [
        `run-checks (${trigger}): the schedule has ${checksOn(cells).join(', ')} on, and the ` +
          `checks could not load (${messageOfError(error)}). Run \`yarn install\` in this ` +
          'checkout.',
      ],
    };
  }
  const verdict = await checks.runGitChecks({
    cells,
    conditions: trigger === CheckTrigger.AtPush ? settings.conditions[CheckTrigger.AtPush] : {},
    members: settings.members[trigger],
    notify,
    refs,
    rejected: settings.rejected,
    ...(trigger === CheckTrigger.AtPush && argv.at(1) !== undefined
      ? { remoteUrl: argv.at(1) }
      : {}),
    root,
    scopes: settings.scopes,
    sessionId: env.CLAUDE_CODE_SESSION_ID,
    trigger,
    trustLedger: settings.trustLedger,
  });
  return { ...verdict, lines: [...retiredLines, ...verdict.lines] };
};
