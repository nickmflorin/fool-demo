import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { FakeGh } from '../../fake-github/gh/cli.mts';
import { fakePathsOf } from '../../fake-github/paths.mts';
import { BareRemote } from '../../fake-github/store/remote.mts';
import { FakeGitHub } from '../../fake-github/store/service.mts';
import { emptyState, FakeStore } from '../../fake-github/store/store.mts';

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com' },
  }).trim();

/**
 * A fake GitHub over a temporary bare remote, with a working clone that commits and pushes
 * branches to it.
 */
export class FakeFixture {
  public readonly github: FakeGitHub;
  public readonly root: string;
  readonly #clone: string;

  private constructor(root: string) {
    this.root = root;
    const paths = fakePathsOf(root);
    mkdirSync(dirname(paths.remote), { recursive: true });
    execFileSync('git', ['init', '--bare', '--quiet', '--initial-branch=main', paths.remote]);
    this.#clone = join(root, 'clone');
    execFileSync('git', ['init', '--quiet', '--initial-branch=main', this.#clone]);
    git(this.#clone, 'remote', 'add', 'origin', paths.remote);
    this.commit('main', { 'README.md': 'larder\n', 'src/stock.mts': 'export const a = 1;\nexport const b = 2;\nexport const c = 3;\n' }, 'chore: start');
    const store = FakeStore.at(paths.state);
    store.write(emptyState());
    this.github = FakeGitHub.of(store, BareRemote.at(paths.remote));
  }

  public static create(): FakeFixture {
    return new FakeFixture(mkdtempSync(join(tmpdir(), 'fake-github-spec-')));
  }

  /**
   * Commits the files to the branch, creating it from `from` when it does not exist, and pushes it.
   */
  public commit(branch: string, files: Readonly<Record<string, string>>, message: string, from = 'main'): string {
    const exists = execFileSync('git', ['ls-remote', '--heads', 'origin', branch], { cwd: this.#clone, encoding: 'utf8' }).trim() !== '';
    if (exists) {
      git(this.#clone, 'fetch', '--quiet', 'origin', branch);
      git(this.#clone, 'checkout', '--quiet', '-B', branch, `origin/${branch}`);
    } else if (branch !== 'main') {
      git(this.#clone, 'fetch', '--quiet', 'origin', from);
      git(this.#clone, 'checkout', '--quiet', '-B', branch, `origin/${from}`);
    }
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(this.#clone, path)), { recursive: true });
      writeFileSync(join(this.#clone, path), content);
    }
    git(this.#clone, 'add', '-A');
    git(this.#clone, 'commit', '--quiet', '--no-verify', '-m', message);
    git(this.#clone, 'push', '--quiet', '--no-verify', 'origin', `HEAD:refs/heads/${branch}`);
    return git(this.#clone, 'rev-parse', 'HEAD');
  }

  /**
   * Runs the `gh` stand-in in-process as the given login.
   */
  public gh(actor: string, ...args: string[]): { readonly status: number; readonly stderr: string; readonly stdout: string } {
    return FakeGh.run(args, { cwd: this.#clone, env: { ...process.env, FAKE_GITHUB_ACTOR: actor, FAKE_GITHUB_ROOT: this.root, GH_TOKEN: '' } });
  }

  public remove(): void {
    rmSync(this.root, { force: true, recursive: true });
  }
}
