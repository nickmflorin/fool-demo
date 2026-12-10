import { execFileSync } from 'node:child_process';

export interface SeedOutput {
  readonly stderr: (line: string) => void;
  readonly stdout: (line: string) => void;
}

export interface SeedContext {
  readonly env: Readonly<Partial<Record<string, string>>>;
  readonly git: (args: readonly string[]) => string;
  readonly output: SeedOutput;
}

let repositoryAddressing: ReadonlySet<string> | undefined;

/**
 * Returns a copy of an environment without the variables git treats as addressing one repository,
 * as the installed git's `rev-parse --local-env-vars` lists them, asked once per process.
 */
const withoutRepositoryAddressing = (env: NodeJS.ProcessEnv): NodeJS.ProcessEnv => {
  repositoryAddressing ??= new Set(
    execFileSync('git', ['rev-parse', '--local-env-vars'], { encoding: 'utf8' }).split('\n'),
  );
  const addressing = repositoryAddressing;
  return Object.fromEntries(Object.entries(env).filter(([name]) => !addressing.has(name)));
};

/**
 * Builds a runner for git in a directory, which returns git's standard output and lets its standard
 * error through to the terminal.
 *
 * Git finds the repository from the directory alone, never from an inherited `GIT_DIR`. Git exports
 * one, without `GIT_WORK_TREE`, to the hooks a merge or a rebase runs in a linked worktree, and
 * under it `rev-parse --show-toplevel` answers the working directory itself, so the `yarn install`
 * those hooks start would seed `tooling/agents` as though it were the worktree's root.
 *
 * @param {string} [cwd] The directory git runs in, the process's own where omitted.
 */
export const readGitIn =
  (cwd?: string) =>
  (args: readonly string[]): string =>
    execFileSync('git', [...args], {
      cwd,
      encoding: 'utf8',
      env: withoutRepositoryAddressing(process.env),
      stdio: ['ignore', 'pipe', 'inherit'],
    });

export const readGit = readGitIn();

/**
 * Reads an override from the environment, treating an empty value as absent the way a shell's
 * `${NAME:-fallback}` does.
 */
const overrideOf = (value: string | undefined): null | string =>
  value === undefined || value === '' ? null : value;

/**
 * Reads the primary worktree's root out of `git worktree list --porcelain`, which always lists the
 * primary first.
 */
export const primaryWorktreeOf = (porcelain: string): string => {
  const line = porcelain.split('\n').find(entry => entry.startsWith('worktree '));
  if (line === undefined) {
    throw new Error('`git worktree list` named no worktree.');
  }
  return line.slice('worktree '.length);
};

export interface WorktreeRoots {
  readonly mainRoot: string;
  readonly worktreeRoot: string;
}

export const resolveRoots = ({ env, git }: SeedContext): WorktreeRoots => ({
  mainRoot:
    overrideOf(env.WT_SETUP_SRC) ?? primaryWorktreeOf(git(['worktree', 'list', '--porcelain'])),
  worktreeRoot: overrideOf(env.WT_SETUP_DST) ?? git(['rev-parse', '--show-toplevel']).trim(),
});
