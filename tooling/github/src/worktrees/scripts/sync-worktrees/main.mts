import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';

import { ArgumentsErrorKind, Command } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { ManagedWorktreesPrefix } from '@tooling/monorepo/config/paths';

import type { CarryOutcome, DiscardOutcome, ShowOutcome } from '../../seeding/carry.mts';
import type { SeedOutput, WorktreeRoots } from '../../seeding/context.mts';

import { parseWorktrees } from '../../list.mts';
import { carryLocalCopy, discardLocalCopy, showLocalCopy } from '../../seeding/carry.mts';
import { primaryWorktreeOf, readGit, readGitIn } from '../../seeding/context.mts';
import { KeptLocalLine, syncLocalCorpus } from '../../seeding/local-corpus.mts';

const CarryHint =
  "Carry a kept copy into the primary checkout with 'yarn worktrees:sync --carry --worktree " +
  "<name> --path <path>', or explain it first.";

const CommandName = 'worktrees:sync';

const SyncWorktreesCommand = Command.named(CommandName)
  .option('--carry', 'carry the kept copy into the primary checkout')
  .option('--discard', "discard the worktree's kept copy for the primary's file")
  .option('--show', 'show the class of the kept copy and what each side changed')
  .option('--path <path>', 'the path of the copy, relative to the checkout root')
  .option('--worktree <name>', 'the name or path of the managed worktree holding the copy');

interface Checkouts {
  readonly mainRoot: string;
  readonly worktrees: readonly string[];
}

interface CopyActionArgs {
  readonly relative: string;
  readonly roots: WorktreeRoots;
}

interface SyncWorktreesOptions {
  readonly git: (args: readonly string[]) => string;
  readonly output: SeedOutput;
}

const checkoutsOf = (porcelain: string): Checkouts => ({
  mainRoot: primaryWorktreeOf(porcelain),
  worktrees: parseWorktrees(porcelain)
    .map(({ path }) => path)
    .filter(path => path.includes(ManagedWorktreesPrefix)),
});

const syncEvery = ({ mainRoot, worktrees }: Checkouts, output: SeedOutput): boolean => {
  let kept = 0;
  let failed = 0;
  for (const worktreeRoot of worktrees) {
    output.stdout('');
    if (!existsSync(worktreeRoot)) {
      output.stdout(
        `skipped ${worktreeRoot}: the directory is gone; 'git worktree prune' drops it`,
      );
      continue;
    }
    const synced = syncLocalCorpus({
      env: { WT_SETUP_DST: worktreeRoot, WT_SETUP_SRC: mainRoot },
      git: readGitIn(mainRoot),
      output: {
        stderr: output.stderr,
        stdout: line => {
          if (KeptLocalLine.test(line)) {
            kept += 1;
          }
          output.stdout(line);
        },
      },
    });
    if (!synced) {
      failed += 1;
    }
  }
  output.stdout('');
  output.stdout(
    `worktrees:sync: ${String(worktrees.length)} worktrees, ${String(kept)} copies kept, ` +
      `${String(failed)} failed.`,
  );
  if (kept > 0) {
    output.stdout(CarryHint);
  }
  return kept === 0 && failed === 0;
};

const printLines = (text: string, output: SeedOutput): void => {
  for (const line of text.trimEnd().split('\n')) {
    output.stdout(line);
  }
};

const reportCarry = (outcome: CarryOutcome, output: SeedOutput): boolean => {
  switch (outcome.kind) {
    case 'carried': {
      printLines(outcome.diff, output);
      if (outcome.previous !== null) {
        output.stdout(`The primary's file as it stood before is kept at ${outcome.previous}.`);
      }
      output.stdout(
        "Carried. Run 'yarn rules:build' in the primary checkout where the carried file is a " +
          'library rule, so its links and its mirror follow.',
      );
      return true;
    }
    case 'conflicted': {
      printLines(outcome.text, output);
      output.stderr(
        `The merge conflicts in ${String(outcome.conflicts)} ` +
          `${outcome.conflicts === 1 ? 'hunk' : 'hunks'}, so nothing was written to the primary ` +
          `checkout. The marked text is at ${outcome.marked}.`,
      );
      return false;
    }
    case 'refused': {
      output.stderr(`Nothing was carried: ${outcome.reason}.`);
      return false;
    }
  }
};

const reportShow = (outcome: ShowOutcome, output: SeedOutput): boolean => {
  if (outcome.kind === 'refused') {
    output.stderr(`Nothing to show: ${outcome.reason}.`);
    return false;
  }
  output.stdout(`class: ${outcome.view.copyClass}`);
  for (const { diff, heading } of outcome.view.differences) {
    output.stdout('');
    output.stdout(`== ${heading}`);
    printLines(diff.trimEnd() === '' ? '(no difference)' : diff, output);
  }
  return true;
};

const reportDiscard = (outcome: DiscardOutcome, output: SeedOutput): boolean => {
  if (outcome.kind === 'refused') {
    output.stderr(`Nothing was discarded: ${outcome.reason}.`);
    return false;
  }
  output.stdout(`Discarded. The worktree's copy as it stood is kept at ${outcome.kept}.`);
  return true;
};

const CopyAction = Object.freeze({
  Carry: 'carry',
  Discard: 'discard',
  Show: 'show',
} as const);

type CopyAction = (typeof CopyAction)[keyof typeof CopyAction];

const CopyActions = {
  [CopyAction.Carry]: (args, output) => reportCarry(carryLocalCopy(args), output),
  [CopyAction.Discard]: (args, output) => reportDiscard(discardLocalCopy(args), output),
  [CopyAction.Show]: (args, output) => reportShow(showLocalCopy(args), output),
} as const satisfies Record<CopyAction, (args: CopyActionArgs, output: SeedOutput) => boolean>;

const isCopyAction = (name: string): name is CopyAction => Object.hasOwn(CopyActions, name);

/**
 * Runs the command the arguments select: the sync of every managed worktree, or one of the per-copy
 * options on the copy `--worktree` and `--path` name.
 *
 * @returns {boolean}
 *   Whether the command finished with nothing kept, conflicted or refused. It is true after
 *   printing help, and false for an invalid invocation, which reports one stderr line prefixed
 *   `worktrees:sync:`.
 */
export const syncWorktrees = (
  argv: readonly string[],
  { git, output }: SyncWorktreesOptions,
): boolean => {
  const { data, error } = SyncWorktreesCommand.parseArguments(argv);
  if (error?.kind === ArgumentsErrorKind.Help) {
    printLines(error.message, output);
    return true;
  }
  if (error !== undefined) {
    output.stderr(`${CommandName}: ${error.message}`);
    return false;
  }
  const checkouts = checkoutsOf(git(['worktree', 'list', '--porcelain']));
  const actions = Object.keys(data.options).filter(isCopyAction);
  const action = actions.at(0);
  if (action === undefined) {
    if (data.options.worktree !== undefined || data.options.path !== undefined) {
      output.stderr('worktrees:sync: --worktree and --path take --carry, --show or --discard.');
      return false;
    }
    return syncEvery(checkouts, output);
  }
  if (actions.length > 1) {
    output.stderr(`worktrees:sync: take one of --${actions.join(', --')} at a time.`);
    return false;
  }
  if (data.options.worktree === undefined || data.options.path === undefined) {
    output.stderr(`worktrees:sync: --${action} takes --worktree <name> and --path <path>.`);
    return false;
  }
  const name = data.options.worktree;
  const worktreeRoot = checkouts.worktrees.find(
    path => basename(path) === name || path === resolve(name),
  );
  if (worktreeRoot === undefined) {
    output.stderr(`worktrees:sync: no managed worktree is named ${name}.`);
    return false;
  }
  return CopyActions[action](
    { relative: data.options.path, roots: { mainRoot: checkouts.mainRoot, worktreeRoot } },
    output,
  );
};

/**
 * Runs the command on the process's own streams, exiting 1 where it kept, conflicted or refused.
 */
/* istanbul ignore next -- the CLI shell: it writes to the real process streams and sets the exit
   code, which the suite never does, and every decision it reports is `syncWorktrees`, covered
   directly. Remove this when the streams and the exit code are injected. */
export const main = (argv: readonly string[]): void => {
  const finished = syncWorktrees(argv, {
    git: readGit,
    output: {
      stderr: line => process.stderr.write(`${line}\n`),
      stdout: line => {
        stdout.write(line);
      },
    },
  });
  process.exitCode = finished ? 0 : 1;
};
