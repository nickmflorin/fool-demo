import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { gitOrNull, linesOf } from '@tooling/github/git/runner';
import { fencedBlocks, withoutFencedLines } from '@tooling/lib/markdown';
import { Paths } from '@tooling/monorepo/config/paths';
import { treeRowOf } from '@tooling/monorepo/markdown';

import type { CheckInput, ValidationResult } from './types.mts';

import { captured } from './captured.mts';
import { isDirectory } from './walk.mts';

/* Both spellings in use, written out rather than a loose /Structure$/ so that a heading like
   `## Repo Structure Notes` can't quietly become the tree we validate. */
const StructureHeading = /^(#+)[ \t]+(?:Directory[ \t]+)?Structure[ \t]*$/m;

const BracketPlaceholder = /^\[[a-z][a-z0-9-]*\]$/;

const AfterFirstSegment = /\/.*$/s;

const LeadingSeparator = /^\//;

/* A bare `packages/` line opens the tree and roots every row beneath it; the trailing comment is
   optional. */
const TreeRoot = /^([A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*)\/(?:[ \t]+#.*)?[ \t]*$/;

/**
 * Defines a tree row the parser declined to read literally.
 */
export interface SkippedRow {
  readonly reason: string;
  readonly row: string;
}

/**
 * Defines a directory a Structure tree draws children beneath.
 */
export interface ExpandedDirectory {
  /**
   * The names the tree draws directly beneath the directory, each cut to its first segment.
   */
  readonly children: readonly string[];
  /**
   * Whether a placeholder or an ellipsis row among the children marks the listing as partial.
   */
  readonly isExcerpt: boolean;
  /**
   * The directory as the tree spells it, before the document's base is joined to it.
   */
  readonly path: string;
}

/**
 * Defines the paths reconstructed from a document's Structure tree.
 */
export interface StructureTree {
  readonly checked: readonly string[];
  readonly expanded: readonly ExpandedDirectory[];
  /**
   * Whether the document has a Structure section with a fenced tree at all, which separates a
   * document with no tree from one whose tree parsed to nothing.
   */
  readonly hasTree: boolean;
  /**
   * The directory the first tree opens on, or null where the tree opens on no root line.
   */
  readonly root: null | string;
  readonly skipped: readonly SkippedRow[];
}

/**
 * Returns why a row is skipped rather than read literally, or null where it is read.
 *
 * A skipped row is reported rather than dropped, because an unchecked row should be a visible
 * decision.
 */
const skipReason = (name: string): null | string => {
  if (name.includes(',')) {
    return 'comma-joined siblings';
  }
  if (/<[^>]*>/.test(name) || BracketPlaceholder.test(name)) {
    return 'placeholder segment';
  }
  if (name === '...' || name === '…') {
    return 'ellipsis';
  }
  return null;
};

const sectionEnd = (rest: string, level: number): number =>
  withoutFencedLines(rest, { fill: 'spaces' }).search(
    new RegExp(String.raw`^#{1,${level}}[ \t]`, 'm'),
  );

/**
 * Reconstructs the paths drawn in the fenced tree under a document's Structure heading.
 *
 * The section runs to the next heading at its own level or above, so a fence further down the page
 * is never read as its tree.
 */
export const parseStructureTree = (markdown: string): StructureTree => {
  const empty: StructureTree = {
    checked: [],
    expanded: [],
    hasTree: false,
    root: null,
    skipped: [],
  };

  const heading = StructureHeading.exec(markdown);
  if (heading === null) {
    return empty;
  }
  const rest = markdown.slice(heading.index + heading[0].length);
  const end = sectionEnd(rest, captured(heading, 1).length);

  const fence = fencedBlocks(end === -1 ? rest : rest.slice(0, end)).at(0);
  if (fence === undefined) {
    return empty;
  }

  const checked: string[] = [];
  const skipped: SkippedRow[] = [];
  const drawn = new Map<string, readonly string[]>();
  const excerpts = new Set<string>();
  const ancestors: string[] = [];
  let root: null | string = null;
  let firstRoot: null | string = null;
  let suppressedAt: null | number = null;

  for (const line of fence.code.split('\n')) {
    const row = treeRowOf(line);

    if (row === null) {
      const bare = TreeRoot.exec(line);
      if (bare !== null) {
        /* A doc can open more than one tree (`src/` then `public/`); each re-roots what follows,
           but the first is what tells us where the whole thing is anchored. */
        root = captured(bare, 1);
        firstRoot ??= root;
        ancestors.length = 0;
        suppressedAt = null;
        checked.push(root);
      }
      continue;
    }

    /* A skipped row takes its subtree with it; otherwise the filter below closes the gap the
       skipped ancestor left and reports a path the document never wrote. */
    if (suppressedAt !== null && row.depth > suppressedAt) {
      skipped.push({ reason: 'under a skipped row', row: line.trim() });
      continue;
    }
    suppressedAt = null;

    const name = row.text
      .replace(/\s+#.*$/, '')
      .trim()
      .replace(/\/$/, '');
    if (name === '') {
      continue;
    }

    /* The function `Boolean` also drops the holes a row nested more than one level below its parent
       leaves. */
    const parent = [root, ...ancestors.slice(0, row.depth)].filter(Boolean).join('/');
    ancestors[row.depth] = name;
    ancestors.length = row.depth + 1;

    const reason = skipReason(name);
    if (reason !== null) {
      skipped.push({ reason, row: line.trim() });
      suppressedAt = row.depth;
      excerpts.add(parent);
      continue;
    }

    drawn.set(parent, [...(drawn.get(parent) ?? []), name.replace(AfterFirstSegment, '')]);
    checked.push([root, ...ancestors].filter(Boolean).join('/'));
  }
  return {
    checked,
    expanded: [...drawn].map(([path, children]) => ({
      children,
      isExcerpt: excerpts.has(path),
      path,
    })),
    hasTree: true,
    root: firstRoot,
    skipped,
  };
};

/**
 * Resolves where a doc's tree is anchored, from the tree's own root line rather than by probing the
 * filesystem for the first path segment.
 *
 * Doc-relative deliberately beats repo-relative: a package doc drawing `scripts/` means its own.
 */
export const treeBase = (doc: string, root: null | string, repoRoot: string): string => {
  const docDir = dirname(doc) === '.' ? '' : dirname(doc);
  if (docDir === '') {
    return '';
  }
  if (root === null) {
    return docDir;
  }

  /* The tree names the directory the doc already lives in: let the root line re-supply it. */
  const segments = docDir.split('/');
  const rootSegments = root.split('/');
  if (
    segments.length >= rootSegments.length &&
    segments.slice(-rootSegments.length).join('/') === root
  ) {
    return segments.slice(0, -rootSegments.length).join('/');
  }

  if (isDirectory(join(repoRoot, docDir, root))) {
    return docDir;
  }
  if (isDirectory(join(repoRoot, root))) {
    return '';
  }
  return docDir;
};

/* Workspace coverage is not checked here: root CLAUDE.md draws no tree, and `yarn docs:index:check`
   compares the generated index against the manifests, covering every package by name, kind and
   description. This invariant against a CLAUDE.md with no tree would fail on every workspace. */
interface DrawnTree {
  readonly base: string;
  readonly doc: string;
  readonly tree: StructureTree;
}

const drawnTrees = ({ repository, walk }: CheckInput): DrawnTree[] => [
  ...walk.docs.map(doc => {
    const tree = parseStructureTree(readFileSync(join(repository.root, doc), 'utf8'));
    return { base: treeBase(doc, tree.root, repository.root), doc, tree };
  }),
  ...walk.pages
    .filter(page => page.startsWith(Paths.docs.wiki.withTrailingSlash))
    .map(doc => ({
      base: '',
      doc,
      tree: parseStructureTree(readFileSync(join(repository.root, doc), 'utf8')),
    }))
    .filter(({ tree }) => tree.checked.length > 0),
];

const trackedDirectoriesUnder = (tracked: readonly string[], dir: string): Set<string> => {
  const prefix = `${dir}/`.replace(LeadingSeparator, '');
  return new Set(
    tracked
      .filter(file => file.startsWith(prefix) && file.slice(prefix.length).includes('/'))
      .map(file => file.slice(prefix.length).replace(AfterFirstSegment, '')),
  );
};

/**
 * Reports what one tree draws wrong: a path that does not exist, a file, and a tracked directory
 * left out of a directory the tree expands.
 *
 * A tree drawn at folder depth holds while files come and go, and a directory it expands is
 * complete or carries a placeholder or an ellipsis row saying it is an excerpt, so a reader can
 * trust what a listing leaves out.
 */
const drawnTreeErrors = (
  { base, doc, tree }: DrawnTree,
  { repoRoot, tracked }: { readonly repoRoot: string; readonly tracked: readonly string[] },
): string[] => {
  const resolve = (path: string): string => (base === '' ? path : join(base, path));
  const paths = tree.checked.map(resolve);
  return [
    ...(tree.hasTree && paths.length === 0
      ? [`${doc}: has a Structure section but no row parsed; the parser or the tree changed`]
      : []),
    ...paths.flatMap(path => {
      if (!existsSync(join(repoRoot, path))) {
        return [`${doc}: structure tree documents "${path}", which does not exist`];
      }
      return isDirectory(join(repoRoot, path))
        ? []
        : [
            `${doc}: structure tree draws the file "${path}"; a tree is drawn at folder depth, ` +
              'and a file the reader needs is named in the prose',
          ];
    }),
    ...tree.expanded
      .filter(({ isExcerpt }) => !isExcerpt)
      .flatMap(({ children, path }) => {
        const drawnChildren = new Set(children);
        return [...trackedDirectoriesUnder(tracked, resolve(path))]
          .filter(child => !drawnChildren.has(child))
          .map(
            child =>
              `${doc}: structure tree expands "${resolve(path)}" but leaves out its tracked ` +
              `directory "${child}"; draw it, or add a "…" row to mark the listing an excerpt`,
          );
      }),
  ];
};

export const treeFindings = (input: CheckInput): ValidationResult => {
  const tracked = linesOf(
    gitOrNull(['-c', 'core.quotePath=false', 'ls-files'], { cwd: input.repository.root }),
  );
  const trees = drawnTrees(input);
  return {
    errors: trees.flatMap(drawn =>
      drawnTreeErrors(drawn, { repoRoot: input.repository.root, tracked }),
    ),
    notes: trees.flatMap(({ doc, tree }) =>
      tree.skipped.map(({ reason, row }) => `${doc}: skipped "${row}" (${reason})`),
    ),
  };
};
