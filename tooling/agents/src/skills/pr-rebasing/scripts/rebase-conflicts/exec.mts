/**
 * Settles the conflicts of a pull request's rebase, through one of four subcommands:
 *
 * 1. **`predict`**: trial-merges a head into a base, and prints whether the rebase would conflict
 *    and in which paths.
 * 2. **`resolve`**: resolves each conflict of a rebase stop that has a mechanical resolution, and
 *    prints what it did with every conflicted path.
 * 3. **`report`**: writes both sides of each conflict left without one to files, and prints a
 *    brief of each.
 * 4. **`dropped`**: lists the branch's lockfile resolutions that the regenerated lockfile dropped.
 *
 * Arguments:
 *
 * - `<command>`: the subcommand to run.
 * - `--base <ref>`: the base `predict` merges the head into.
 * - `--head <ref>`: the head `predict` merges.
 * - `--old-base <ref>`: the commit `predict` takes as the merge base, where the base's history was
 *   rewritten since the branch was cut from it.
 * - `--old-head <ref>`: the branch's head before the rebase, whose resolutions `dropped` reads.
 * - `--new-base <ref>`: the base the branch was rebased onto, for `dropped`.
 * - `--json`: prints the report as JSON.
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:conflicts predict --base origin/main --head HEAD \
 *   --old-base 4f2c1ab --json
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:conflicts resolve
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:conflicts report
 *
 * @example
 * yarn workspace @tooling/agents pr-rebasing:conflicts dropped --old-head ORIG_HEAD \
 *   --new-base origin/main
 */
import { rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const Argv = process.argv.slice(2);

/**
 * Loads the modules the script runs on.
 *
 * The imports are dynamic because a static import is resolved before any of the script runs, so a
 * tooling file a rebase stop left with conflict markers would fail the script where no handler
 * could catch the failure and run the script from the last commit instead.
 */
const loadEntry = () =>
  Promise.all([
    import('@tooling/github/checkouts'),
    import('@tooling/github/client'),
    import('@tooling/monorepo/model'),
    import('./main.mts'),
  ]);

const runEntry = ([
  { workTreeRootOf },
  { GitClient },
  { ConflictBriefs, ConflictResolverManifest, Repository },
  { main },
]: Awaited<ReturnType<typeof loadEntry>>): number => {
  const checkoutRoot = workTreeRootOf(process.cwd());
  const repository = Repository.at(checkoutRoot, { cwd: checkoutRoot });
  const git = GitClient.at({ cwd: checkoutRoot });
  return main(Argv, {
    briefsOf: entries => {
      const { data, error } = ConflictBriefs.locate(git);
      return error === undefined
        ? { data: ConflictBriefs.of({ directory: data, entries }) }
        : { error };
    },
    conflicts: repository.rebaseConflicts(git),
    git,
    removeFile: path => {
      rmSync(repository.resolve(path), { force: true });
    },
    writeFile: ({ path, text }) => {
      writeFileSync(repository.resolve(path), text);
    },
    writeManifest: paths => {
      const located = ConflictResolverManifest.locate(git);
      if (located.error !== undefined) {
        throw located.error;
      }
      repository.writeConflictResolverManifest(located.data, paths);
    },
  });
};

process.exitCode = await loadEntry().then(
  modules => runEntry(modules),
  async (failure: unknown) => {
    const { exitStatusFromLastCommit } = await import('./last-commit.mts');
    return exitStatusFromLastCommit({
      argv: Argv,
      failure,
      script: fileURLToPath(import.meta.url),
    });
  },
);
