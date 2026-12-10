import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { RuleCorpus } from '@tooling/monorepo/config/rules';
import type { ILibraryRule, IRepository } from '@tooling/monorepo/model';
import { findStems, LibraryRule } from '@tooling/monorepo/model';

import type { Mirror } from '../../mirror.mts';

import { mirrorOf, syncLocalIndex } from '../../mirror.mts';

/**
 * Renders every mirror the library calls for.
 *
 * @param {string} root The repository root.
 * @param {RuleCorpus} corpus The corpus whose library rules are mirrored.
 *
 * @returns {Promise<Mirror[]>} The mirrors, in stem order.
 */
export const renderMirrors = async (root: string, corpus: RuleCorpus): Promise<Mirror[]> => {
  const mirrors: Mirror[] = [];
  for (const stem of findStems('rules', root, corpus).stems) {
    const mirror = await mirrorOf(root, { corpus, stem });
    if (mirror !== null) {
      mirrors.push(mirror);
    }
  }
  return mirrors;
};

const isGeneratedMirror = (rule: ILibraryRule): boolean =>
  rule.mirrorFile.isGeneratedFrom({ path: rule.path });

/**
 * Writes the mirrors and the card file of each rule that holds writes, and removes any mirror or
 * card file the library no longer calls for. For the committed corpus it writes and removes the
 * card-bundle skills the same way.
 *
 * @param {IRepository} repository The repository to read from.
 * @param {RuleCorpus} [corpus] The corpus whose mirrors, card files and bundles are written.
 *
 * @returns {Promise<object>}
 *   What changed on disk: the mirrors, the card files and the bundles each have a written list and
 *   a removed list, and the bundle lists are empty for any corpus but the committed one.
 */
export const build = async (
  repository: IRepository,
  corpus: RuleCorpus = RuleCorpus.Committed,
): Promise<{
  bundlesRemoved: string[];
  bundlesWritten: string[];
  cardsRemoved: string[];
  cardsWritten: string[];
  removed: string[];
  written: string[];
}> => {
  const mirrors = await renderMirrors(repository.root, corpus);
  const written: string[] = [];
  for (const mirror of mirrors) {
    const absolute = join(repository.root, mirror.path);
    if (existsSync(absolute) && readFileSync(absolute, 'utf8') === mirror.content) {
      continue;
    }
    mkdirSync(dirname(absolute), { recursive: true });
    writeFileSync(absolute, mirror.content);
    written.push(mirror.path);
  }
  const expected = new Set(mirrors.map(mirror => mirror.path));
  const removed: string[] = findStems('instructions', repository.root, corpus)
    .stems.map(stem => LibraryRule.at(repository.root, { corpus, stem }))
    .filter(rule => !expected.has(rule.mirrorPath))
    .filter(rule => corpus === RuleCorpus.Committed || isGeneratedMirror(rule))
    .map(rule => rule.mirrorPath);
  for (const path of removed) {
    rmSync(join(repository.root, path));
  }
  if (corpus === RuleCorpus.Local) {
    const links = syncLocalIndex(repository);
    written.push(...links.written);
    removed.push(...links.removed);
  }
  const library = repository.library(corpus);
  const { removed: cardsRemoved, written: cardsWritten } = library.buildCards();
  const { removed: bundlesRemoved, written: bundlesWritten } =
    corpus === RuleCorpus.Committed ? library.syncBundles() : { removed: [], written: [] };
  return { bundlesRemoved, bundlesWritten, cardsRemoved, cardsWritten, removed, written };
};

/**
 * Reports every mirror and card file that differs from what the generator writes, without writing
 * anything. For the committed corpus it also reports card-bundle drift and each bundle that no
 * committed agent lists in `skills:`.
 *
 * @param {IRepository} repository The repository to read from.
 * @param {RuleCorpus} [corpus] The corpus whose mirrors and card files are checked.
 *
 * @returns {Promise<string[]>}
 *   One line per stale, missing or stray mirror, card file or bundle, and per bundle that names a
 *   rule it cannot carry.
 */
export const check = async (
  repository: IRepository,
  corpus: RuleCorpus = RuleCorpus.Committed,
): Promise<string[]> => {
  const root = repository.root;
  const library = repository.library(corpus);
  const mirrors = await renderMirrors(root, corpus);
  const expected = new Set(mirrors.map(mirror => mirror.path));
  return [
    ...mirrors.flatMap(mirror => {
      const absolute = join(root, mirror.path);
      if (!existsSync(absolute)) {
        return [`${mirror.path}: missing`];
      }
      return readFileSync(absolute, 'utf8') === mirror.content ? [] : [`${mirror.path}: stale`];
    }),
    ...findStems('instructions', root, corpus)
      .stems.map(stem => LibraryRule.at(root, { corpus, stem }))
      .filter(rule => !expected.has(rule.mirrorPath))
      .filter(rule => corpus === RuleCorpus.Committed || isGeneratedMirror(rule))
      .map(rule => `${rule.mirrorPath}: has no library file, so nothing generates it`),
    ...library.checkCards(),
    ...(corpus === RuleCorpus.Committed
      ? [...library.bundleDrift(), ...library.preloadDefects]
      : []),
  ];
};
