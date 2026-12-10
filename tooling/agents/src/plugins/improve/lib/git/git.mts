import path from 'node:path';

import { Checkout, workTreeRootOrNull } from '@tooling/github/checkouts';
import { CommandError, git } from '@tooling/github/git';

import type { Git, GitRunResult, SettingsRoots } from './types.mts';

const AfterFirstLine = /\n[\s\S]*$/;

const run = (dir: string, args: readonly string[]): GitRunResult => {
  try {
    return { ok: true, stdout: git(args, { cwd: path.resolve(dir) }).trim() };
  } catch (error) {
    if (error instanceof CommandError) {
      return { ok: false, status: error.status, stderr: error.detail };
    }
    throw error;
  }
};

const valueOrNull = (result: GitRunResult): null | string =>
  result.ok && result.stdout !== '' ? result.stdout : null;

export const checkoutsOf = (dir: string): null | SettingsRoots => {
  const workTree = workTreeRootOrNull(path.resolve(dir));
  if (workTree === null) {
    return null;
  }
  const { commonGitDir } = Checkout.at(workTree);
  return { checkout: commonGitDir === null ? workTree : path.dirname(commonGitDir), workTree };
};

const memoize = <T,>(
  cache: Map<string, { readonly value: T }>,
  key: string,
  compute: () => T,
): T => {
  const hit = cache.get(key);
  if (hit !== undefined) {
    return hit.value;
  }
  const value = compute();
  cache.set(key, { value });
  return value;
};

export const createGit = (checkout: string): Git => {
  const flags = new Map<string, { readonly value: boolean }>();
  const refs = new Map<string, { readonly value: null | string }>();

  const refExists = (ref: string): boolean =>
    run(checkout, ['show-ref', '--verify', '--quiet', ref]).ok;
  return {
    branchExists: name =>
      memoize(
        flags,
        `branch:${name}`,
        () => refExists(`refs/heads/${name}`) || refExists(`refs/remotes/origin/${name}`),
      ),
    branchTip: name =>
      valueOrNull(
        run(checkout, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}^{commit}`]),
      ) ??
      valueOrNull(
        run(checkout, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${name}^{commit}`]),
      ),
    checkout,
    currentBranch: () => valueOrNull(run(checkout, ['symbolic-ref', '--quiet', '--short', 'HEAD'])),
    currentBranchIn: dir => valueOrNull(run(dir, ['symbolic-ref', '--quiet', '--short', 'HEAD'])),
    fetch: () => run(checkout, ['fetch', '--prune', 'origin']),
    hasOriginMain: () =>
      memoize(flags, 'hasOriginMain', () => refExists('refs/remotes/origin/main')),
    isAncestor: (commit, ref) =>
      memoize(
        flags,
        `ancestor:${commit}:${ref}`,
        () => run(checkout, ['merge-base', '--is-ancestor', commit, ref]).ok,
      ),
    isIgnored: relativePath => run(checkout, ['check-ignore', '-q', relativePath]).ok,
    mainCommit() {
      const ref = this.mainRef();
      return ref === null ? null : this.resolve(ref);
    },
    mainRef: () =>
      memoize(refs, 'mainRef', () => {
        if (refExists('refs/remotes/origin/main')) {
          return 'origin/main';
        }
        if (refExists('refs/heads/main')) {
          return 'main';
        }
        return null;
      }),
    mergeCommitFor(tip, ref = 'origin/main') {
      const result = run(checkout, [
        'log',
        ref,
        '--merges',
        '--ancestry-path',
        '--reverse',
        '--format=%H',
        `${tip}..${ref}`,
      ]);
      const first = valueOrNull(result);
      return first === null ? null : first.replace(AfterFirstLine, '');
    },
    resolve: ref =>
      valueOrNull(run(checkout, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`])),
  };
};
