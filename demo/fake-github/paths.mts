import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Where the fake GitHub keeps its files: the bare remote, the sandbox clone and the store. One
 * environment variable, FAKE_GITHUB_ROOT, moves all of them, which is how the specs isolate
 * themselves.
 */
export interface FakeGitHubPaths {
  /**
   * The folder holding the `gh` and `ssh` stand-ins, put first on PATH in fake mode.
   */
  readonly binDirectory: string;
  /**
   * The `gh` stand-in's entry script in the checkout that wrote the wrappers.
   */
  readonly ghEntry: string;
  /**
   * An empty `gh` config folder, so a real `gh` reached by mistake has no account to act as.
   */
  readonly ghConfigDirectory: string;
  readonly remote: string;
  readonly root: string;
  readonly sandbox: string;
  readonly seedState: string;
  readonly state: string;
}

export const FakeOwner = 'nickmflorin';

export const FakeRepositoryName = 'fool-demo';

export const Presenter = 'nickmflorin';

export const Teammate = 'nicksfriend-ai';

export const FakeRemoteUrl = `git@github.com:${FakeOwner}/${FakeRepositoryName}.git`;

export const RealHttpsUrl = `https://github.com/${FakeOwner}/${FakeRepositoryName}.git`;

/**
 * The prefix of a token that makes the fake act as the account it names, as `fake:nicksfriend-ai`.
 */
export const FakeTokenPrefix = 'fake:';

export const fakeTokenOf = (login: string): string => `${FakeTokenPrefix}${login}`;

export const DefaultFakeRoot = join(homedir(), '.local', 'share', 'fool-demo', 'fake-github');

export const fakeRootOf = (env: NodeJS.ProcessEnv = process.env): string =>
  env.FAKE_GITHUB_ROOT !== undefined && env.FAKE_GITHUB_ROOT !== ''
    ? env.FAKE_GITHUB_ROOT
    : DefaultFakeRoot;

export const fakePathsOf = (root: string = fakeRootOf()): FakeGitHubPaths => ({
  binDirectory: join(root, 'bin'),
  ghConfigDirectory: join(root, 'gh-config'),
  ghEntry: fileURLToPath(new URL('gh/exec.mts', import.meta.url)),
  remote: join(root, 'remote', `${FakeRepositoryName}.git`),
  root,
  sandbox: join(root, 'sandbox', FakeRepositoryName),
  seedState: join(root, 'store', 'seed.json'),
  state: join(root, 'store', 'state.json'),
});

/**
 * Returns the environment a process runs in fake mode: the stand-ins first on PATH, the store's
 * root named, and every credential that could reach github.com removed.
 */
export const fakeEnvironmentOf = (
  paths: FakeGitHubPaths,
  env: NodeJS.ProcessEnv = process.env,
): NodeJS.ProcessEnv => {
  const next: NodeJS.ProcessEnv = {
    ...env,
    FAKE_GITHUB: '1',
    FAKE_GITHUB_ROOT: paths.root,
    GH_CONFIG_DIR: paths.ghConfigDirectory,
    GH_PROMPT_DISABLED: '1',
    // Overrides any GIT_SSH_COMMAND the caller carries, which would outrank core.sshCommand.
    GIT_SSH_COMMAND: join(paths.binDirectory, 'ssh'),
    PATH: `${paths.binDirectory}:${(env.PATH ?? '').split(':').filter(entry => entry !== paths.binDirectory).join(':')}`,
  };
  delete next.GH_TOKEN;
  delete next.GITHUB_TOKEN;
  delete next.GITHUB_PAT;
  delete next.GH_ENTERPRISE_TOKEN;
  delete next.GIT_SSH;
  return next;
};
