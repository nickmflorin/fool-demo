import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ignoredAmong } from '@tooling/github/git';
import { withoutFencedLines } from '@tooling/lib/markdown';
import { Paths } from '@tooling/monorepo/config/paths';
import { RuleTrees } from '@tooling/monorepo/model';

import type { CheckInput, ValidationResult } from './types.mts';
import type { ReferenceContext } from '../../path-references.mts';

import {
  isDanglingReference,
  parsePathReferences,
  parseScopedNames,
  workspaceLocationsOf,
} from '../../path-references.mts';

const ProseCheckedTrees = [Paths.docs.wiki.path, RuleTrees.rules.dir];

/**
 * Returns which of `paths` git would ignore, whether or not they exist.
 *
 * A reference to an ignored path names a file one machine holds (`.claude/local/`, a `*.local.md`,
 * a nested worktree), so its absence from a CI checkout is expected rather than a broken reference.
 * The flag `--no-index` answers from the ignore rules alone, which is what makes a path that does
 * not exist answerable at all.
 *
 * Each path is asked about twice, bare and with a trailing slash. A pattern ending in a slash
 * matches only a directory, and with nothing on disk git cannot tell that a bare path is one, so
 * `.claude/worktrees` misses a `.claude/worktrees/` pattern that `.claude/worktrees/` itself
 * matches.
 */
const gitIgnoredReferences = (root: string, paths: readonly string[]): Set<string> => {
  if (paths.length === 0) {
    return new Set();
  }
  const trim = (path: string): string => path.replace(/\/+$/, '');
  const queries = new Set(paths.flatMap(path => [trim(path), `${trim(path)}/`]));
  const ignored = new Set(ignoredAmong(root, [...queries]).map(trim));
  return new Set(paths.filter(path => ignored.has(trim(path))));
};

const unknownNamesIn = (
  root: string,
  pages: readonly string[],
  declaredNames: ReadonlySet<string>,
): string[] =>
  declaredNames.size === 0
    ? []
    : pages.flatMap(page =>
        parseScopedNames(readFileSync(join(root, page), 'utf8'))
          .filter(name => !declaredNames.has(name))
          .map(name => `${page}: names "${name}", which no workspace declares`),
      );

export const pathFindings = ({ repository, walk }: CheckInput): ValidationResult => {
  const missing: { readonly doc: string; readonly path: string }[] = [];
  const references: ReferenceContext = {
    locations: workspaceLocationsOf(repository),
    repository,
  };
  for (const doc of walk.docs) {
    for (const path of parsePathReferences(readFileSync(join(repository.root, doc), 'utf8'))) {
      if (isDanglingReference(path, references)) {
        missing.push({ doc, path });
      }
    }
  }
  for (const page of walk.skillPages) {
    for (const path of parsePathReferences(readFileSync(join(repository.root, page), 'utf8'))) {
      if (
        path.startsWith(Paths.claude.withTrailingSlash) &&
        isDanglingReference(path, references)
      ) {
        missing.push({ doc: page, path });
      }
    }
  }
  const prosePages = walk.pages.filter(path =>
    ProseCheckedTrees.some(tree => path.startsWith(`${tree}/`)),
  );
  for (const page of prosePages) {
    const prose = withoutFencedLines(readFileSync(join(repository.root, page), 'utf8'), {
      fill: 'empty',
    });
    for (const path of parsePathReferences(prose)) {
      if (isDanglingReference(path, references)) {
        missing.push({ doc: page, path });
      }
    }
  }
  const ignoredReferences = gitIgnoredReferences(
    repository.root,
    missing.map(({ path }) => path),
  );
  const { data, error } = repository.declaredNames();
  const nameErrors =
    error === undefined
      ? unknownNamesIn(repository.root, prosePages, new Set(data))
      : [`workspace names could not be read: ${error.message}`];
  return {
    errors: [
      ...missing
        .filter(({ path }) => !ignoredReferences.has(path))
        .map(({ doc, path }) => `${doc}: references "${path}", which does not exist`),
      ...nameErrors,
    ],
    notes: [],
  };
};
