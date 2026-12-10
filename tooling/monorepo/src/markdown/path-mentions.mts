import { escapeRegExp } from '@tooling/lib/regexp';

import { FolderGroups } from '../config/workspaces.mts';

import { fileTreeEntryNamesIn, fileTreesOf, isFilePath, pathSegmentSource } from './file-trees.mts';

const InlineCode = /`([^`\n]+)`/g;

const Whitespace = /\s+/;

const FileToken =
  /[\w$@()[\]-]+(?:\.[\w-]+)*\.(?:[cm]?[jt]sx?|json|ya?ml|toml|s?css|sass|py|go|rs|sh|sql|prisma|graphql|proto|mdx|cpp|hpp|h|cs)(?![\w-])/g;

const ScopedPackage = /(?<![\w.@/-])@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*/gi;

const ProtocolReference = /\b(?:workspace|catalog):[^\s`"',)]*/g;

const DependencyLine =
  /^\s*"[@\w./-]+"\s*:\s*"(?:[~^<>=*]|\d|workspace:|catalog:|npm:|file:|link:)[^"\n]*"/gm;

const RootedPath = new RegExp(
  String.raw`(?<![\w./@-])(?:${[...FolderGroups, 'src'].join('|')})\/[\w$@.()[\]/-]*`,
  'g',
);

/**
 * Defines how {@link pathTokenPattern} builds its pattern.
 */
export interface PathTokenOptions {
  /**
   * Whether a segment may hold `*`, so a glob token is kept, for a caller that drops globs later.
   *
   * @default false
   */
  readonly globs?: boolean;
}

/**
 * Builds the pattern of a repository path under one of the given roots.
 *
 * A root preceded by a word character, `.`, `/`, `@`, `~` or `-` starts no path, and a segment may
 * open on one dot.
 *
 * @param {readonly string[]} roots The first segments a path may open on.
 * @param {PathTokenOptions} [options] Whether glob tokens are kept.
 *
 * @returns {RegExp} The pattern, global.
 */
export const pathTokenPattern = (
  roots: readonly string[],
  { globs = false }: PathTokenOptions = {},
): RegExp => {
  const rootAlternation = roots.map(escapeRegExp).join('|');
  return new RegExp(
    String.raw`(?<![\w./@~-])(?:${rootAlternation})` +
      String.raw`(?:/\.?${pathSegmentSource(globs ? '*' : '')})+`,
    'g',
  );
};

const ProsePath = pathTokenPattern(FolderGroups);

const matchesOf = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map(match => match.at(1) ?? match[0]);

const inlinePathsOf = (text: string): string[] =>
  matchesOf(text, InlineCode)
    .flatMap(code => code.split(Whitespace))
    .filter(token => token.includes('/') && !token.includes('://'));

/**
 * Collects the paths, file names, package names and dependency declarations a markdown text
 * mentions, each once.
 *
 * The set over-matches on purpose, so a doubtful edit is treated as adding structure. A file name
 * counts only with a code or configuration extension, leaving markdown out, because a link to
 * another page adds no module.
 */
export const pathMentionsOf = (text: string): Set<string> =>
  new Set([
    ...fileTreeEntryNamesIn(text),
    ...inlinePathsOf(text),
    ...matchesOf(text, FileToken),
    ...matchesOf(text, ScopedPackage),
    ...matchesOf(text, ProtocolReference),
    ...matchesOf(text, DependencyLine).map(line => line.trim()),
    ...matchesOf(text, RootedPath),
  ]);

/**
 * Reports whether a text mentions a package: a scoped package name, a `workspace:` or `catalog:`
 * range, or a manifest's dependency line.
 *
 * Adding a package manifest introduces a workspace, so a mention of one marks a text that adds a
 * workspace rather than prose about one.
 */
export const mentionsPackage = (text: string): boolean =>
  matchesOf(text, ScopedPackage).length > 0 ||
  matchesOf(text, ProtocolReference).length > 0 ||
  matchesOf(text, DependencyLine).length > 0;

/**
 * Defines one repository path a text mentions in prose, with where it sits in the text.
 */
export interface PathMention {
  /**
   * The offset one past the mention's last character.
   */
  readonly end: number;
  readonly path: string;
  readonly start: number;
}

/**
 * Lists the repository paths a text mentions in prose, each rooted at a folder group, in text
 * order.
 */
export const repositoryPathMentionsIn = (text: string): PathMention[] =>
  [...text.matchAll(ProsePath)].map(match => ({
    end: match.index + match[0].length,
    path: match[0],
    start: match.index,
  }));

/**
 * Lists the repository files a text names, from its prose and from its file trees, each once.
 */
export const repositoryPathsIn = (text: string): string[] => [
  ...new Set([
    ...repositoryPathMentionsIn(text).flatMap(mention =>
      isFilePath(mention.path) ? [mention.path] : [],
    ),
    ...fileTreesOf(text).flatMap(tree => tree.paths),
  ]),
];
