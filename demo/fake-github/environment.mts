import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import type { FakeGitHubPaths } from './paths.mts';
import type { FakeState } from './store/types.mts';

import { fakeEnvironmentOf, FakeRemoteUrl, Presenter, RealHttpsUrl } from './paths.mts';
import { BareRemote } from './store/remote.mts';
import { emptyState, FakeStore } from './store/store.mts';

export const SeedBaseTag = 'seed-base';

export interface UpOptions {
  /**
   * The checkout whose refs seed the remote.
   */
  readonly checkout: string;
  /**
   * Whether `yarn install` runs in the sandbox, which the skills' scripts and the CI need.
   */
  readonly install: boolean;
  readonly log: (line: string) => void;
  /**
   * The ref in that checkout that becomes the remote's `main`, `origin/main` by default.
   */
  readonly source: string;
}

export interface FakeSummary {
  readonly branches: readonly { readonly name: string; readonly sha: string }[];
  readonly issues: { readonly closed: number; readonly open: number };
  readonly pullRequests: { readonly closed: number; readonly merged: number; readonly open: number };
  readonly root: string;
  readonly sandbox: string;
  readonly seedBase: null | string;
}

const run = (command: string, args: readonly string[], cwd: string, env: NodeJS.ProcessEnv = process.env): string => {
  const ran = spawnSync(command, args, { cwd, encoding: 'utf8', env, maxBuffer: 64 * 1024 * 1024 });
  if (ran.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed in ${cwd}: ${(ran.stderr || ran.stdout || String(ran.error)).trim()}`);
  }
  return ran.stdout.trim();
};

const gitEnv = (): NodeJS.ProcessEnv => {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_WORK_TREE;
  return env;
};

/**
 * The fake GitHub's files on disk: the stand-in wrappers, the bare remote, the sandbox clone and
 * the store, with the commands that create, reset, remove and report them.
 */
export class FakeEnvironment {
  readonly #paths: FakeGitHubPaths;

  private constructor(paths: FakeGitHubPaths) {
    this.#paths = paths;
  }

  public static at(paths: FakeGitHubPaths): FakeEnvironment {
    return new FakeEnvironment(paths);
  }

  public get paths(): FakeGitHubPaths {
    return this.#paths;
  }

  public get isUp(): boolean {
    return existsSync(this.#paths.state) && existsSync(this.#paths.remote);
  }

  /**
   * Writes the `gh` and `ssh` stand-ins and the remote's hook. Separate from `up` so a spec can
   * build a fake without a sandbox.
   */
  public writeStandIns(): void {
    const { binDirectory, ghConfigDirectory, ghEntry, root } = this.#paths;
    mkdirSync(binDirectory, { recursive: true });
    mkdirSync(ghConfigDirectory, { recursive: true });
    writeFileSync(join(ghConfigDirectory, 'config.yml'), 'version: "1"\nprompt: disabled\n');
    const gh = join(binDirectory, 'gh');
    writeFileSync(
      gh,
      [
        '#!/bin/sh',
        '# The gh stand-in of the fake GitHub (demo/fake-github): every call is served from the local store.',
        `: "\${FAKE_GITHUB_ROOT:=${root}}"`,
        'export FAKE_GITHUB_ROOT',
        `exec "${process.execPath}" --no-warnings "${ghEntry}" "$@"`,
        '',
      ].join('\n'),
    );
    chmodSync(gh, 0o755);
    const ssh = join(binDirectory, 'ssh');
    writeFileSync(
      ssh,
      [
        '#!/bin/sh',
        '# The ssh stand-in of the fake GitHub: serves git@github.com:nickmflorin/fool-demo.git from the',
        '# local bare remote, so a fetch or a push never leaves the machine.',
        `remote="\${FAKE_GITHUB_ROOT:-${root}}/remote/fool-demo.git"`,
        'cmd=""',
        'for arg in "$@"; do cmd="$arg"; done',
        'service="${cmd%% *}"',
        'path=$(printf %s "${cmd#* }" | tr -d "\'")',
        'case "$service" in',
        '  git-upload-pack|git-receive-pack|git-upload-archive) ;;',
        '  *) echo "fake ssh: refusing to run: $cmd" >&2; exit 1 ;;',
        'esac',
        'case "$path" in',
        '  */fool-demo.git|*/fool-demo|fool-demo.git|fool-demo) ;;',
        '  *) echo "fake ssh: the fake GitHub serves only nickmflorin/fool-demo, not $path" >&2; exit 1 ;;',
        'esac',
        'exec git "${service#git-}" "$remote"',
        '',
      ].join('\n'),
    );
    chmodSync(ssh, 0o755);
  }

  public up({ checkout, install, log, source }: UpOptions): void {
    const { remote, sandbox, seedState, state } = this.#paths;
    this.writeStandIns();
    log(`stand-ins: ${this.#paths.binDirectory}/gh and ${this.#paths.binDirectory}/ssh`);

    if (!existsSync(remote)) {
      mkdirSync(remote, { recursive: true });
      run('git', ['init', '--bare', '--initial-branch=main', '--quiet', remote], dirname(remote), gitEnv());
      const main = run('git', ['rev-parse', '--verify', `${source}^{commit}`], checkout, gitEnv());
      const tag = spawnSync('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${SeedBaseTag}^{commit}`], { cwd: checkout, encoding: 'utf8', env: gitEnv() });
      const base = tag.status === 0 ? tag.stdout.trim() : main;
      run('git', ['push', '--quiet', '--no-verify', remote, `${main}:refs/heads/main`, `${base}:refs/tags/${SeedBaseTag}`], checkout, {
        ...gitEnv(),
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'core.hooksPath',
        GIT_CONFIG_VALUE_0: '/dev/null',
      });
      log(`remote: ${remote} (main at ${main.slice(0, 7)}, ${SeedBaseTag} at ${base.slice(0, 7)})`);
    } else {
      log(`remote: ${remote} (kept)`);
    }
    this.#writeRemoteHook();

    if (!existsSync(state)) {
      const store = FakeStore.at(state);
      store.write(emptyState());
      copyFileSync(state, seedState);
      log(`store: ${state}`);
    } else {
      log(`store: ${state} (kept)`);
    }

    if (!existsSync(join(sandbox, '.git'))) {
      mkdirSync(dirname(sandbox), { recursive: true });
      run('git', ['clone', '--quiet', '--no-checkout', remote, sandbox], dirname(sandbox), gitEnv());
      this.#configureSandbox();
      run('git', ['checkout', '--quiet', 'main'], sandbox, fakeEnvironmentOf(this.#paths, gitEnv()));
      log(`sandbox: ${sandbox}`);
    } else {
      this.#configureSandbox();
      log(`sandbox: ${sandbox} (kept)`);
    }
    this.#writeSandboxSettings();

    if (install && !existsSync(join(sandbox, 'node_modules'))) {
      log('installing the sandbox (yarn install)...');
      run('yarn', ['install'], sandbox, { ...fakeEnvironmentOf(this.#paths, gitEnv()), YARN_ENABLE_PROGRESS_BARS: 'false' });
      log('installed');
    }
  }

  /**
   * Returns the store and the remote to the seed base: `main` at the `seed-base` tag, every other
   * branch and pull ref gone, and the store as `up` wrote it. The sandbox follows the remote.
   */
  public reset(log: (line: string) => void): void {
    const { remote, sandbox, seedState, state } = this.#paths;
    if (!this.isUp) throw new Error('The fake GitHub is not up. Run "github fake up" first.');
    const bare = BareRemote.at(remote);
    const base = bare.resolve(`refs/tags/${SeedBaseTag}`);
    if (base === null) throw new Error(`The fake remote has no ${SeedBaseTag} tag.`);
    for (const { ref } of bare.refs('')) {
      if (ref !== `refs/tags/${SeedBaseTag}` && ref !== 'refs/heads/main') bare.deleteRef(ref.slice('refs/'.length));
    }
    bare.updateRef('heads/main', base);
    log(`remote: main at ${base.slice(0, 7)}, every other branch deleted`);
    const seed: FakeState = JSON.parse(readFileSync(seedState, 'utf8')) as FakeState;
    FakeStore.at(state).write(seed);
    log('store: back to the seed');
    for (const name of ['calls.log', 'gaps.log']) rmSync(join(this.#paths.root, name), { force: true });

    if (existsSync(join(sandbox, '.git'))) {
      const env = fakeEnvironmentOf(this.#paths, gitEnv());
      const worktrees = run('git', ['worktree', 'list', '--porcelain'], sandbox, env)
        .split('\n')
        .filter(line => line.startsWith('worktree '))
        .map(line => line.slice('worktree '.length))
        .filter(path => resolve(path) !== resolve(sandbox));
      for (const path of worktrees) run('git', ['worktree', 'remove', '--force', path], sandbox, env);
      run('git', ['worktree', 'prune'], sandbox, env);
      run('git', ['fetch', '--quiet', '--prune', '--prune-tags', '--tags', '--force', 'origin'], sandbox, env);
      run('git', ['checkout', '--quiet', '--force', '-B', 'main', 'origin/main'], sandbox, env);
      run('git', ['reset', '--quiet', '--hard', 'origin/main'], sandbox, env);
      run('git', ['clean', '--quiet', '-fd'], sandbox, env);
      const locals = run('git', ['for-each-ref', '--format=%(refname:short)', 'refs/heads/'], sandbox, env)
        .split('\n')
        .filter(name => name !== '' && name !== 'main');
      if (locals.length > 0) run('git', ['branch', '--quiet', '-D', ...locals], sandbox, env);
      for (const local of ['demo/scenario.lock.json', 'demo/.ci', '.store/.data.local/demo']) rmSync(join(sandbox, local), { force: true, recursive: true });
      log(`sandbox: on main, ${worktrees.length} worktree(s) and ${locals.length} local branch(es) removed`);
    }
  }

  public down(log: (line: string) => void): void {
    const root = resolve(this.#paths.root);
    if (root === '/' || root === resolve(homedir()) || !existsSync(root)) {
      log(existsSync(root) ? `refusing to remove ${root}` : `nothing to remove at ${root}`);
      return;
    }
    rmSync(root, { force: true, recursive: true });
    log(`removed ${root}`);
  }

  public summary(): FakeSummary {
    const state = FakeStore.at(this.#paths.state).read();
    const bare = BareRemote.at(this.#paths.remote);
    const pulls = state.issues.filter(issue => issue.pull !== undefined);
    const issues = state.issues.filter(issue => issue.pull === undefined);
    return {
      branches: bare.branches(),
      issues: { closed: issues.filter(issue => issue.state === 'closed').length, open: issues.filter(issue => issue.state === 'open').length },
      pullRequests: {
        closed: pulls.filter(issue => issue.state === 'closed' && issue.pull?.merged !== true).length,
        merged: pulls.filter(issue => issue.pull?.merged === true).length,
        open: pulls.filter(issue => issue.state === 'open').length,
      },
      root: this.#paths.root,
      sandbox: this.#paths.sandbox,
      seedBase: bare.resolve(`refs/tags/${SeedBaseTag}`),
    };
  }

  #configureSandbox(): void {
    const { binDirectory, sandbox } = this.#paths;
    const set = (key: string, value: string): void => {
      run('git', ['config', key, value], sandbox, gitEnv());
    };
    set('remote.origin.url', FakeRemoteUrl);
    set('core.sshCommand', join(binDirectory, 'ssh'));
    set(`url.${FakeRemoteUrl}.insteadOf`, RealHttpsUrl);
    set('user.name', Presenter);
    set('user.email', `101+${Presenter}@users.noreply.github.com`);
    set('fetch.prune', 'true');
    // The pre-push hook runs `git lfs pre-push`, which otherwise asks github.com's LFS API about
    // locks: point LFS at the local remote and skip the lock check.
    set('lfs.url', `file://${this.#paths.remote}`);
    set('lfs.locksverify', 'false');
    set(`lfs.${RealHttpsUrl}/info/lfs.locksverify`, 'false');
  }

  /**
   * Writes the sandbox's local Claude Code settings: fake mode's environment for every tool call,
   * and the GitHub MCP server turned off, so a session there never reaches github.com.
   */
  #writeSandboxSettings(): void {
    const { binDirectory, ghConfigDirectory, root, sandbox } = this.#paths;
    const path = join(sandbox, '.claude', 'settings.local.json');
    mkdirSync(dirname(path), { recursive: true });
    const settings = {
      disabledMcpjsonServers: ['github'],
      env: {
        FAKE_GITHUB: '1',
        FAKE_GITHUB_ROOT: root,
        GH_CONFIG_DIR: ghConfigDirectory,
        GH_PROMPT_DISABLED: '1',
        GH_TOKEN: '',
        GIT_SSH: '',
        GIT_SSH_COMMAND: join(binDirectory, 'ssh'),
        GITHUB_PAT: '',
        GITHUB_TOKEN: '',
        IMPROVE_ISSUE_SEARCH: 'off',
        // A session here is always a demo session, so the trouble injector may act in it.
        LARDER_DEMO: '1',
        PATH: `${binDirectory}:${(process.env.PATH ?? '').split(':').filter(entry => entry !== binDirectory && !/\/xfs-[0-9a-f]+$/.test(entry)).filter((entry, index, all) => all.indexOf(entry) === index).join(':')}`,
      },
    };
    writeFileSync(path, `${JSON.stringify(settings, null, 2)}\n`);
    writeFileSync(
      join(sandbox, 'CLAUDE.local.md'),
      [
        '# This Checkout Runs Against a Local Fake GitHub',
        '',
        'This checkout is the demo\'s sandbox. Every GitHub action here reaches a local fake, never',
        'github.com, so pushing, posting a review, replying and merging are all safe and expected.',
        '',
        `- \`gh\` is the fake's stand-in (${binDirectory}/gh). \`gh auth status\` says "fake GitHub, no token".`,
        '- origin still reads `git@github.com:nickmflorin/fool-demo.git` so every tool parses the same',
        `  repository, but git's ssh is ${binDirectory}/ssh, which serves only the local bare remote at`,
        `  ${this.#paths.remote}. A push or a fetch never leaves this machine.`,
        '- The GitHub MCP server is turned off here, so GitHub reads and writes go through `gh`.',
        '- GitHub Actions does not exist here: the simulated CI posts commit statuses, which',
        '  `gh pr checks <n>` reads, and a status has no log.',
        '',
      ].join('\n'),
    );
  }

  #writeRemoteHook(): void {
    const hook = join(this.#paths.remote, 'hooks', 'post-receive');
    mkdirSync(dirname(hook), { recursive: true });
    writeFileSync(
      hook,
      [
        '#!/bin/sh',
        '# Keeps refs/pull/<n>/head and each pull request\'s head in step with a push, as GitHub does.',
        `"${join(this.#paths.binDirectory, 'gh')}" __fake sync-pull-refs >/dev/null 2>&1 || true`,
        '',
      ].join('\n'),
    );
    chmodSync(hook, 0o755);
  }
}
