import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { GitClient } from '@tooling/github/client';
import type { Result } from '@tooling/lib/errors';

import type { CommitPushOptions, PatchCommitOptions } from './types.mts';
import type { IScenarioGit } from '../scenario/types.mts';

import { DemoClientError } from './errors.mts';

const PatchIndexDirectoryPrefix = 'patch-index-';

const basicCredentialOf = (token: string): string =>
  Buffer.from(`x-access-token:${token}`).toString('base64');

const tokenPushEnvOf = (token: string): Readonly<Record<string, string>> => ({
  GIT_CONFIG_COUNT: '1',
  GIT_CONFIG_KEY_0: 'http.extraHeader',
  GIT_CONFIG_VALUE_0: `Authorization: Basic ${basicCredentialOf(token)}`,
  GIT_TERMINAL_PROMPT: '0',
});

/**
 * A git client for the demo alone: the repository's own `GitClient` for the reads and worktree
 * cleanup the scenario shares with the tooling, and the two writes only the scenario makes, a
 * commit built from a patch file and a push of one commit as another account.
 */
export class DemoGitClient implements IScenarioGit {
  readonly #cwd: string;
  readonly #git: GitClient;

  private constructor(git: GitClient, cwd: string) {
    this.#git = git;
    this.#cwd = cwd;
  }

  public static of(git: GitClient, cwd: string): DemoGitClient {
    return new DemoGitClient(git, cwd);
  }

  public commitPatch({
    author,
    message,
    parent,
    patchPath,
  }: PatchCommitOptions): Result<string, Error> {
    const indexDirectory = mkdtempSync(join(tmpdir(), PatchIndexDirectoryPrefix));
    const index = { GIT_INDEX_FILE: join(indexDirectory, 'index') };
    try {
      const seeded = this.#run(['read-tree', parent], index);
      if (seeded.error !== undefined) {
        return seeded;
      }
      const applied = this.#run(['apply', '--cached', '--whitespace=nowarn', patchPath], index);
      if (applied.error !== undefined) {
        return applied;
      }
      const tree = this.#run(['write-tree'], index);
      if (tree.error !== undefined) {
        return tree;
      }
      const committed = this.#run(['commit-tree', tree.data.trim(), '-p', parent, '-m', message], {
        GIT_AUTHOR_EMAIL: author.email,
        GIT_AUTHOR_NAME: author.name,
        GIT_COMMITTER_EMAIL: author.email,
        GIT_COMMITTER_NAME: author.name,
      });
      return committed.error === undefined ? { data: committed.data.trim() } : committed;
    } finally {
      rmSync(indexDirectory, { force: true, recursive: true });
    }
  }

  public fetchOriginRefs(refspecs: readonly string[]): Result<null, Error> {
    return this.#git.fetchOriginRefs(refspecs);
  }

  public getFileTextAt(options: { readonly path: string; readonly ref: string }): null | string {
    return this.#git.getFileTextAt(options);
  }

  public getWorktreesByBranch(): Map<string, string> {
    return this.#git.getWorktreesByBranch();
  }

  public pushCommitTo({
    branch,
    commit,
    force,
    remote,
    token,
  }: CommitPushOptions): Result<true, Error> {
    const pushed = this.#run(
      [
        '-c',
        'core.hooksPath=/dev/null',
        '-c',
        'credential.helper=',
        'push',
        ...(force === true ? ['--force'] : []),
        remote,
        `${commit}:refs/heads/${branch}`,
      ],
      token === undefined ? {} : tokenPushEnvOf(token),
    );
    return pushed.error === undefined ? { data: true } : pushed;
  }

  public removeWorktreeForcibly(path: string): Result<true, Error> {
    return this.#git.removeWorktreeForcibly(path);
  }

  #run(args: readonly string[], env: Readonly<Record<string, string>>): Result<string, Error> {
    const inherited = { ...process.env };
    delete inherited.GIT_DIR;
    delete inherited.GIT_INDEX_FILE;
    delete inherited.GIT_WORK_TREE;
    const ran = spawnSync('git', args, {
      cwd: this.#cwd,
      encoding: 'utf8',
      env: { ...inherited, ...env },
      maxBuffer: 64 * 1024 * 1024,
    });
    if (ran.error !== undefined) {
      return { error: new DemoClientError(`git ${args[0] ?? ''}: ${ran.error.message}`) };
    }
    if (ran.status !== 0) {
      return { error: new DemoClientError(`git ${args.join(' ')}: ${ran.stderr.trim()}`) };
    }
    return { data: ran.stdout };
  }
}
