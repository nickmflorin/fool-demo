import { existsSync, readdirSync, readlinkSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

import type { RuleTreeKey } from './trees.mts';
import type { ILibraryRule } from './types.mts';
import type { IRepository } from '../repository/index.mts';

import { Paths } from '../../config/paths.mts';
import { NavigationPages, RuleCorpora, RuleCorpus } from '../../config/rules.mts';
import { Repository } from '../repository/index.mts';

import { namesLocalRule } from './library-rule/index.mts';
import { RuleTrees } from './trees.mts';

const isInCorpus = (name: string, corpus: RuleCorpus): boolean =>
  namesLocalRule(name) === (corpus === RuleCorpus.Local);

/**
 * Defines the stems one tree holds and the files in it no tool would attach.
 */
export interface TreeStems {
  /**
   * The files carrying the wrong suffix, relative to the tree's root, sorted.
   */
  readonly malformed: string[];
  /**
   * The stems, sorted.
   */
  readonly stems: string[];
}

/**
 * Lists every rule stem in a tree, as paths relative to that tree's root with the suffix removed,
 * alongside the files that carry the wrong suffix to be seen by the tool the tree feeds.
 *
 * @param {RuleTreeKey} tree The tree to walk.
 * @param {string} [repoRoot] The repository root the tree sits under.
 * @param {RuleCorpus} [corpus] The corpus whose files are stems; the other corpus's are skipped.
 *
 * @returns {TreeStems} The stems and the malformed files, each sorted.
 */
export const findStems = (
  tree: RuleTreeKey,
  repoRoot: string = Repository.current().root,
  corpus: RuleCorpus = RuleCorpus.Committed,
): TreeStems => {
  const { dir, suffix } = RuleTrees[tree];
  const base = join(repoRoot, dir);
  const stems: string[] = [];
  const malformed: string[] = [];

  if (!existsSync(base)) {
    return { malformed, stems };
  }

  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (!isInCorpus(entry.name, corpus) || NavigationPages.has(entry.name)) {
        // The other corpus's files and navigation pages are skipped: not stems, and not malformed.
      } else if (entry.name.endsWith(suffix)) {
        stems.push(relative(base, full).slice(0, -suffix.length));
      } else if (entry.name.endsWith('.md')) {
        /* A `.md` in an instructions directory that is not `.instructions.md` is invisible to
           Copilot, which is exactly the kind of silence this script exists to break. */
        malformed.push(relative(base, full));
      }
    }
  };

  walk(base);
  return { malformed: malformed.sort(), stems: stems.sort() };
};

export interface IndexEntry {
  /**
   * Whether the entry is a symlink rather than a regular file.
   */
  readonly isLink: boolean;
  /**
   * The absolute path the entry reaches: a symlink's target, or the file itself.
   */
  readonly resolved: string;
}

export interface RuleIndex {
  /**
   * The entries, keyed by stem.
   */
  readonly entries: Map<string, IndexEntry>;
  /**
   * One error per file that is not a rule link at all.
   */
  readonly malformed: string[];
}

/**
 * Walks the index and reports what each entry is, keyed by stem.
 */
export const readIndex = (
  repository: IRepository,
  corpus: RuleCorpus = RuleCorpus.Committed,
): RuleIndex => {
  const base = repository.resolve(Paths.rules);
  const entries = new Map<string, IndexEntry>();
  const malformed: string[] = [];
  if (!existsSync(base)) {
    return { entries, malformed };
  }

  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!isInCorpus(entry.name, corpus) || NavigationPages.has(entry.name)) {
        continue;
      }
      const path = relative(repository.root, full);
      if (!entry.name.endsWith('.md')) {
        malformed.push(`${path}: is not a rule file, so it does not belong in the index`);
        continue;
      }
      const stem = relative(base, full).slice(0, -'.md'.length);
      entries.set(stem, {
        isLink: entry.isSymbolicLink(),
        resolved: entry.isSymbolicLink() ? resolve(dirname(full), readlinkSync(full)) : full,
      });
    }
  };

  walk(base);
  return { entries, malformed };
};

/**
 * Defines which corpora {@link libraryEntries} reads beside the checkout.
 */
export interface LibraryEntriesOptions {
  /**
   * The corpora whose files are read, committed first.
   *
   * @default ['committed', 'local']
   */
  readonly corpora?: readonly RuleCorpus[];
}

/**
 * Reads every file in the rule library, parsed once, in tree order, the local rules after the
 * committed ones.
 *
 * A local rule is read like a committed one, so a consumer wanting the committed corpus alone, such
 * as a check whose answer must not depend on the machine, says so.
 *
 * @param {string} repoRoot The checkout to read the library from.
 * @param {LibraryEntriesOptions} [options] The corpora to read.
 *
 * @returns {LibraryRule[]} One rule per library file.
 */
export const libraryEntries = (
  repoRoot: string,
  { corpora = RuleCorpora }: LibraryEntriesOptions = {},
): ILibraryRule[] => {
  const { rules } = Repository.at(repoRoot);
  return corpora.flatMap(corpus => rules.filter(rule => rule.corpus === corpus));
};
