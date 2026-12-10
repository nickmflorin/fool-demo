import { existsSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

import { isLocalFile } from '@tooling/lib/local-files';
import { CommandSeparatorPattern, withoutSearchPatterns } from '@tooling/lib/shell';

import { Checkout, checkoutRootOf, sharedGitDirOf } from '../../../checkouts/index.mts';
import { isIgnored } from '../../../git/index.mts';

/**
 * Defines the pattern matching a token that could name a location outside the current checkout.
 *
 * Every other token resolves inside the checkout `cwd` sits in and cannot escape it.
 */
const EscapePattern = /^(\/|~\/|\.\.\/|\.\.$)|\.claude\/worktrees\//;

/**
 * Defines the pattern matching a `git worktree` invocation at the head of a command.
 *
 * The lifecycle subcommands take a worktree path by definition, so the path they carry is the
 * argument rather than an escape.
 *
 * A bare `\bgit\s+worktree\b` is a substring search, so an incidental "git worktree" (a quoted flag
 * value, an echoed string, a comment) would exempt a whole segment that also carries a genuine
 * reach: `cat --help="git worktree" .claude/worktrees/other/x` would skip escape detection
 * entirely.
 */
const WorktreeLifecyclePattern = /^\s*git\s+worktree\b/;

export interface CheckoutScope {
  /**
   * The directory a relative token resolves against, which is the payload `cwd` for every token but
   * a symlink's target.
   */
  readonly from: string;
  readonly home: string;
}

interface CommandEscape {
  readonly foreign: string;
  readonly via: string;
}

/**
 * Defines a symlink a command creates: the target as written, and the directory that target is read
 * from once the link exists.
 */
interface SymlinkCreation {
  readonly base: string;
  readonly target: string;
}

const unquote = (raw: string): string => raw.replace(/^['"]+|['"]+$/g, '');

const expandHome = (token: string): string =>
  token.startsWith('~/') ? resolve(homedir(), token.slice(2)) : token;

const within = (parent: string, path: string): boolean =>
  path === parent || path.startsWith(`${parent}${sep}`);

interface RunTarget {
  readonly token: string;
}

/**
 * Reports whether a token is the file one shell command runs: the command's first word, or the
 * first operand of `node`.
 *
 * The plugin carve-out in {@link findCommandEscape} needs running a file told apart from writing
 * it, because the same path in the main checkout is a legitimate target to run and a forbidden
 * target to write.
 */
const isRunBy = (command: string, { token }: RunTarget): boolean => {
  const words = command.trim().split(/\s+/).map(unquote);
  return token === (words.at(0) === 'node' ? words.at(1) : words.at(0));
};

/**
 * Resolves a path with every symlink in it followed, including where the path itself does not
 * exist.
 *
 * The shared git directory is read through `realpathSync`, so a token compared against it raw
 * misses wherever any ancestor is a link: `/var` is a link to `/private/var` on macOS, which is
 * every temporary directory.
 */
const realOf = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    const parent = dirname(path);
    /* istanbul ignore if -- only the filesystem root is its own parent, and the root always
       resolves. Permanent: the guard ends a walk no test can send past the root. */
    if (parent === path) {
      return path;
    }
    return join(realOf(parent), basename(path));
  }
};

/**
 * Answers whether a path is the clone's shared git metadata rather than another checkout's working
 * tree.
 *
 * Every checkout of a clone reads and writes one `.git` directory: this worktree's own commits land
 * in its object store, and its `info/exclude`, `config` and hook scripts govern this session as
 * much as any other. Treating that directory as foreign denies a session its own metadata over a
 * path that merely begins with the main checkout's, which is a spelling rather than a reach.
 *
 * What stays foreign is `worktrees/<name>/`, where each linked checkout keeps the private state
 * (its `HEAD`, its index) that belongs to the checkout it was created for. This session's own is
 * foreign too, because nothing needs to reach it by path when every git command run inside the
 * checkout already does.
 */
const isSharedGitMetadata = (resolved: string, home: string): boolean => {
  const shared = sharedGitDirOf(home);
  if (shared === null) {
    return false;
  }
  const real = realOf(resolved);
  if (!within(shared, real)) {
    return false;
  }
  return !within(join(shared, 'worktrees'), real);
};

interface ReachedCheckout {
  readonly root: string;
}

/**
 * Reports whether a path is one of the main checkout's local files, which a session in a worktree
 * reaches rather than holds.
 *
 * A worktree is created from tracked contents alone, so the per-machine files a developer keeps
 * live in the main checkout, which a seeded worktree links to or copies from, and a file git
 * ignores and does not track is on no branch another session could be building. Past its links back
 * into the main checkout, a sibling worktree holds only its own copies of the local rules and the
 * local settings of whichever session runs there.
 */
const isMainCheckoutLocalFile = (resolved: string, { root }: ReachedCheckout): boolean => {
  if (!statSync(join(root, '.git')).isDirectory()) {
    return false;
  }
  const checkoutPath = relative(root, resolved);
  return isLocalFile(checkoutPath, path => isIgnored(path, { cwd: root }));
};

/**
 * Reports whether a path is a file strictly inside the `bin/` directory of a Claude Code plugin
 * folder in the main checkout, which is the nearest ancestor holding `.claude-plugin/plugin.json`.
 *
 * Claude Code expands `${CLAUDE_PLUGIN_ROOT}` into the main checkout, so a plugin command run by a
 * worktree session names a path there, and the hook would deny a command the plugin was written to
 * run. Nothing else in a plugin folder passes.
 */
const isMainCheckoutPluginBinFile = (resolved: string, { root }: ReachedCheckout): boolean => {
  if (!statSync(join(root, '.git')).isDirectory()) {
    return false;
  }
  for (
    let directory = dirname(resolved);
    within(root, directory) && directory !== dirname(directory);
    directory = dirname(directory)
  ) {
    if (existsSync(join(directory, '.claude-plugin', 'plugin.json'))) {
      return resolved !== join(directory, 'bin') && within(join(directory, 'bin'), resolved);
    }
  }
  return false;
};

/**
 * Returns the checkout a token reaches when that is a different checkout of the same clone as
 * `home`, or null when the token stays inside `home`, names no checkout, names an unrelated
 * repository, or names the clone's shared git metadata or a local file of the main checkout.
 */
export const foreignCheckoutOf = (token: string, { from, home }: CheckoutScope): null | string => {
  const resolved = resolve(from, expandHome(token));
  if (isSharedGitMetadata(resolved, home)) {
    return null;
  }
  const root = checkoutRootOf(resolved);
  if (root === null || root === home || !Checkout.at(home).isSameRepositoryAs(root)) {
    return null;
  }
  return isMainCheckoutLocalFile(resolved, { root }) ? null : root;
};

/**
 * Returns the symlink one command creates, or null where it creates none in a form this hook
 * models.
 *
 * A symlink's target is stored verbatim and read relative to the directory holding the link, never
 * relative to the directory the command ran in. The command
 * `ln -s ../../../.rule-library/x .claude/rules/y/x` reaches one level above `.claude/rules/y` and
 * lands inside the checkout, while the same token judged against `cwd` reads as three levels above
 * the checkout root and denies a safe call.
 *
 * Only the two-operand form is modelled. The command `ln -s <target>` creates the link in the
 * working directory, so its target resolves against `cwd` like any other token and needs nothing
 * here.
 */
const symlinkCreationOf = (command: string, cwd: string): null | SymlinkCreation => {
  const tokens = command.trim().split(/\s+/).map(unquote);
  if (tokens[0] !== 'ln') {
    return null;
  }
  const rest = tokens.slice(1);
  if (!rest.some(token => token.startsWith('-') && token.includes('s'))) {
    return null;
  }
  const operands = rest.filter(token => !token.startsWith('-'));
  const target = operands.at(0);
  const link = operands.at(1);
  if (operands.length !== 2 || target === undefined || link === undefined) {
    return null;
  }
  return { base: dirname(resolve(cwd, link)), target };
};

/**
 * Returns the first token of one shell command that reaches into another checkout, with the
 * checkout it reaches, or null when every token stays home or the command runs a `bin/` file of a
 * plugin in the main checkout.
 *
 * Claude Code expands `${CLAUDE_PLUGIN_ROOT}` into the main checkout, so a plugin command run from
 * a worktree names a path there. Only running the file passes: a `cp` or an `rm` of it, or the file
 * handed to another program as an argument, is still an escape.
 */
const findCommandEscape = (
  command: string,
  { from, home }: CheckoutScope,
): CommandEscape | null => {
  const symlink = symlinkCreationOf(command, from);
  for (const raw of command.split(/\s+/)) {
    const token = unquote(raw);
    if (!EscapePattern.test(token)) {
      continue;
    }
    const base = symlink !== null && token === symlink.target ? symlink.base : from;
    const foreign = foreignCheckoutOf(token, { from: base, home });
    if (foreign === null) {
      continue;
    }
    if (
      isRunBy(command, { token }) &&
      isMainCheckoutPluginBinFile(resolve(base, expandHome(token)), { root: foreign })
    ) {
      continue;
    }
    return { foreign, via: token };
  }
  return null;
};

/**
 * Returns the first token of a Bash call that reaches into another checkout, with the checkout it
 * reaches, or null when every token stays home.
 *
 * The lifecycle exemption is applied to the command that earns it and to nothing else, so
 * `cat <foreign-path> && git worktree list` is still read for what its first command names.
 */
export const findBashEscape = (call: string, scope: CheckoutScope): CommandEscape | null => {
  for (const command of withoutSearchPatterns(call).split(CommandSeparatorPattern)) {
    if (WorktreeLifecyclePattern.test(command)) {
      continue;
    }
    const escape = findCommandEscape(command, scope);
    if (escape !== null) {
      return escape;
    }
  }
  return null;
};
