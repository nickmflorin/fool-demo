import { readFileSync } from 'node:fs';

import { escapeRegExp } from '@tooling/lib/regexp';
import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepository } from '@tooling/monorepo/model';

/**
 * Defines the fewest distinct workspace directories a file names for it to count as a listing of
 * workspaces rather than a reference to one or two of them.
 */
export const MinimumNamedWorkspaces = 4;

const BasenameTokens: ReadonlySet<string> = new Set(['Dockerfile']);

const ExcludedPaths =
  /(^docs\/|^\.github\/instructions\/|^\.claude\/|(^|\/)yarn\.lock$|\.md$|(^|\/)tests?\/|\.(?:test|spec)\.)/;

/**
 * Defines a tracked text file the check reads.
 */
export interface TrackedText {
  /**
   * The file's path, relative to the repository root.
   */
  readonly path: string;
  readonly text: string;
}

export interface TrackedTextOptions {
  readonly path: string;
  readonly repository: Pick<IRepository, 'resolve'>;
}

/**
 * Reads a tracked file as text, or null where it holds a NUL byte, which marks it as binary.
 *
 * @returns {TrackedText | null} The file and its text, or null for a binary file.
 */
export const trackedTextOf = ({ path, repository }: TrackedTextOptions): null | TrackedText => {
  const text = readFileSync(repository.resolve(path), 'utf8');
  return text.includes('\0') ? null : { path, text };
};

export interface TouchpointSearch {
  readonly files: readonly TrackedText[];
  readonly repository: Pick<IRepository, 'workspacePaths'>;
}

/**
 * Lists the workspace directories a file names, leaving out the workspace the file sits in.
 *
 * @param {TrackedText & { readonly workspaces: readonly string[] }} input
 *   The file and every workspace directory.
 *
 * @returns {string[]} The directories the file's text names.
 */
export const namedWorkspacesOf = ({
  path,
  text,
  workspaces,
}: TrackedText & { readonly workspaces: readonly string[] }): string[] =>
  workspaces.filter(
    directory =>
      !path.startsWith(`${directory}/`) &&
      new RegExp(`(^|[^\\w/.@-])${escapeRegExp(directory)}(/|['"\\s,:)]|$)`, 'm').test(text),
  );

/**
 * Lists the files that name enough workspace directories to be a listing of workspaces.
 *
 * Documentation, the rule trees, markdown, specs and the lockfile are left out, because each names
 * workspaces to describe them and none is something a new workspace is added to.
 *
 * @param {TouchpointSearch} search The files and the workspace directories.
 *
 * @returns {string[]}
 *   The path of each file naming at least {@link MinimumNamedWorkspaces} directories.
 */
export const touchpointsOf = ({ files, repository }: TouchpointSearch): string[] =>
  files
    .filter(
      ({ path, text }) =>
        !ExcludedPaths.test(path) &&
        namedWorkspacesOf({ path, text, workspaces: repository.workspacePaths }).length >=
          MinimumNamedWorkspaces,
    )
    .map(({ path }) => path);

const backtickedTokensOf = (page: string): string[] =>
  [...page.matchAll(/`([^`\n]+)`/g)].flatMap(match => match.slice(1, 2));

const matcherOf = (token: string): ((path: string) => boolean) => {
  if (!token.includes('/')) {
    return BasenameTokens.has(token)
      ? path => path.split('/').at(-1) === token
      : path => path === token;
  }
  const pattern = escapeRegExp(token).replace(/<[a-z-]+>/g, '.+');
  return token.endsWith('/')
    ? path => new RegExp(`^${pattern}`).test(path)
    : path => new RegExp(`^${pattern}$`).test(path);
};

/**
 * Lists the touchpoints that no backticked path on a page covers.
 *
 * A path is covered by a backticked token naming it, by one whose `<name>` placeholders match it,
 * by a directory token that holds it, or by the `Dockerfile` token for a file of that name.
 *
 * @param {{ readonly page: string; readonly touchpoints: readonly string[] }} input
 *   The page text and the touchpoints to look for.
 *
 * @returns {string[]} The touchpoints with no row or entry on the page.
 */
export const uncoveredTouchpoints = ({
  repository,
  touchpoints,
}: {
  readonly repository: Pick<IRepository, 'resolve'>;
  readonly touchpoints: readonly string[];
}): string[] => {
  const matchers = backtickedTokensOf(
    readFileSync(
      repository.resolve(Paths.docs.references.monorepo['adding-a-workspace'].path),
      'utf8',
    ),
  ).map(matcherOf);
  return touchpoints.filter(path => !matchers.some(covers => covers(path)));
};
