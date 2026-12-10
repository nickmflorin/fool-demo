import { existsSync, readdirSync, readlinkSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { errorCodeOf } from '@larder/node-lib/errors';
import { gitOrNull, linesOf } from '@tooling/github/git/runner';
import { Paths } from '@tooling/monorepo/config/paths';
import { Skill } from '@tooling/monorepo/model';

import type { CheckInput, RepositoryWalk, ValidationResult } from './types.mts';

import { SkipDirs } from './constants.mts';

export const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};

/**
 * Returns the paths git ignores, relative to `root` and without a trailing separator.
 *
 * Pruning the walk on these keeps a nested checkout out of the results, because
 * `.claude/worktrees/` holds full copies of this repository whose `CLAUDE.md` files, usually from
 * an older commit, name renamed paths this validator would report as broken and CI never would.
 *
 * Asking git rather than matching directory names is what covers both ignore sources: `.gitignore`
 * is committed and `.git/info/exclude` is personal, so a hardcoded list only ever catches the one
 * its author thought of.
 */
const gitIgnoredPaths = (root: string): Set<string> =>
  new Set(
    linesOf(
      gitOrNull(['ls-files', '--others', '--ignored', '--exclude-standard', '--directory'], {
        cwd: root,
      }),
    ).map(line => (line.endsWith('/') ? line.slice(0, -1) : line)),
  );

/* istanbul ignore next -- reached only from the walk's own ENOENT branch below, which the walk's
   doc comment admits cannot be staged synchronously: a directory has to disappear between its
   parent being listed and its own read. */
const isEnoent = (error: unknown): boolean => errorCodeOf(error) === 'ENOENT';

/**
 * Walks the working tree once, collecting what the path invariants read.
 *
 * The walk races anything creating and removing a directory while it runs: the hook suites write
 * scratch directories at the repository root, and the runner executes suites in parallel. A
 * directory that disappears between its parent being listed and its own read is skipped rather than
 * thrown on: it cannot hold a document this walk needed to find, because it no longer exists.
 *
 * The `pages` list covers the whole working tree rather than `docs/` alone, because a README or a
 * CLAUDE.md links into the corpus as readily as a wiki page does, and a heading renamed under
 * `docs/` strands those links just the same. A symlinked page is left out: the rule index under
 * `.claude/rules/` is links into the library, and each body is already read at its own path.
 *
 * A generated skill directory under `.claude/skills` is pruned, so none of its pages is collected.
 */
export const walkRepository = (root: string): RepositoryWalk => {
  const ignored = gitIgnoredPaths(root);
  const docs: string[] = [];
  const links: string[] = [];
  const pages: string[] = [];
  const skillPages: string[] = [];
  const walk = (dir: string, isRoot: boolean): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      /* istanbul ignore next -- the race this guards cannot be staged synchronously: the directory
         has to disappear between its parent being listed here and its own read. */
      if (!isRoot && isEnoent(error)) {
        return;
      }
      throw error;
    }
    for (const entry of entries) {
      const full = join(dir, entry.name);
      const path = relative(root, full);
      if (ignored.has(path) || (Paths.skills.contains(path) && Skill.isGeneratedDirectory(path))) {
        continue;
      }
      if (entry.isSymbolicLink()) {
        links.push(path);
      } else if (entry.name.endsWith('.md')) {
        pages.push(path);
      }
      if (entry.isDirectory()) {
        if (!SkipDirs.has(entry.name)) {
          walk(full, false);
        }
      } else if (entry.name === 'CLAUDE.md' || entry.name === 'SKILL.md') {
        docs.push(path);
      } else if (entry.name.endsWith('.md') && Paths.skills.contains(path)) {
        skillPages.push(path);
      }
    }
  };
  walk(root, true);
  return {
    docs: docs.sort(),
    links: links.sort(),
    pages: pages.sort(),
    skillPages: skillPages.sort(),
  };
};

/**
 * Lists every CLAUDE.md and SKILL.md in the repository, relative to the root.
 *
 * @see {@link walkRepository} for the pruning and the tolerance for a directory that vanishes.
 */
export const findDocs = (root: string): readonly string[] => walkRepository(root).docs;

/**
 * Lists every directory under `docs/`, relative to the root. A root with no `docs/` at all yields
 * nothing rather than throwing, so a fixture repo need not invent one to be validated.
 *
 * The walk is pruned on {@link gitIgnoredPaths} for the reason given there, because an ignored
 * scratch directory under `docs/` would otherwise report failures that a fresh CI checkout never
 * sees.
 */
export const findDocDirs = (repoRoot: string): string[] => {
  const found: string[] = [];
  if (!isDirectory(join(repoRoot, 'docs'))) {
    return found;
  }
  const ignored = gitIgnoredPaths(repoRoot);
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory() || SkipDirs.has(entry.name)) {
        continue;
      }
      const full = join(dir, entry.name);
      const path = relative(repoRoot, full);
      if (ignored.has(path)) {
        continue;
      }
      found.push(relative(repoRoot, full));
      walk(full);
    }
  };
  walk(join(repoRoot, 'docs'));
  return found;
};

const danglingLinkErrors = (repoRoot: string, links: readonly string[]): string[] =>
  links
    .filter(link => !existsSync(join(repoRoot, link)))
    .map(
      link =>
        `${link}: is a symlink to "${readlinkSync(join(repoRoot, link))}", which does not exist`,
    );

export const symlinkFindings = ({ repository, walk }: CheckInput): ValidationResult => ({
  errors: danglingLinkErrors(repository.root, walk.links),
  notes: [],
});
