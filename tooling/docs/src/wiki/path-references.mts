import { existsSync } from 'node:fs';

import { FolderGroups, InternalScopes } from '@tooling/monorepo/config/workspaces';
import { pathTokenPattern } from '@tooling/monorepo/markdown';
import type { IRepository } from '@tooling/monorepo/model';

/**
 * Defines the roots under which a path in prose always names a repository path.
 *
 * The roots `packages/` and `tooling/` are folder groups as well, and they are checked as plain
 * roots.
 */
const PathRoots = ['.claude', 'docs', 'packages', 'tooling'];

/**
 * Defines the folder groups whose paths count only where a workspace starts them.
 *
 * Their names are ordinary directory names inside a package (a `services/` folder in the api, a
 * `ui/` folder in a shared library), so a package's own docs name `services/index.ts` meaning a
 * path inside that package, and only a declared workspace at the head of the path says it is a
 * repository path.
 */
const WorkspaceRoots = FolderGroups.filter(group => !PathRoots.includes(group));

/**
 * Defines the zone names that, bare, name a tree root rather than a path.
 */
const BareRoots: readonly string[] = [...PathRoots, ...WorkspaceRoots];

/**
 * Defines the pattern matching a repository path in prose under {@link BareRoots}, glob tokens
 * kept, as {@link pathTokenPattern} builds it.
 *
 * A root after a word character, a dot, a slash, a tilde, a hyphen or an `@` starts no path:
 * `~/.claude/projects/…` is the harness's per-user directory, a root inside a longer path or a URL
 * is not a path from the root, and `@tooling/docs/…` is a module specifier.
 */
const PathReference = pathTokenPattern(BareRoots, { globs: true });

const TrailingBracket = /[)\]]+$/;

const NonLiteralCharacter = /[*[\]()]/;

/**
 * Defines a markdown link's destination, which the link check resolves relative to the page and so
 * is never read as a path from the root.
 */
const LinkDestination = /\]\([^)\s]*\)/g;

const IllustrativePaths = /<!--\s*illustrative-paths:([^>]*)-->/g;

const illustrativePathsIn = (markdown: string): ReadonlySet<string> =>
  new Set(
    [...markdown.matchAll(IllustrativePaths)].flatMap(([, list]) =>
      list.split(/\s+/).filter(Boolean),
    ),
  );

const withoutTrailingBracket = (raw: string): string => raw.replace(TrailingBracket, '');

const isLiteralPath = (token: string): boolean => !NonLiteralCharacter.test(token);

/**
 * Lists the repository paths mentioned anywhere in prose, code fences included, sorted and each
 * once, leaving out every path the page declares illustrative.
 */
export const parsePathReferences = (markdown: string): string[] => {
  const illustrative = illustrativePathsIn(markdown);
  return [
    ...new Set(
      (markdown.replace(LinkDestination, ']').match(PathReference) ?? [])
        .map(withoutTrailingBracket)
        .filter(path => isLiteralPath(path) && !illustrative.has(path)),
    ),
  ].sort();
};

const ScopedName = new RegExp(
  `(?<![\\w/.@-])(?:${InternalScopes.join('|')})/[a-z0-9][a-z0-9-]*[a-z0-9]`,
  'g',
);

const IllustrativeNames = /<!--\s*illustrative-names:([^>]*)-->/g;

/**
 * Lists the workspace package names mentioned anywhere in prose, code fences included, sorted and
 * each once, leaving out every name the page declares illustrative.
 *
 * Only a name under one of the repository's own scopes counts, since a name under any other scope
 * is a third-party package.
 *
 * @param {string} markdown The page text.
 *
 * @returns {string[]} The scoped names the page cites.
 */
export const parseScopedNames = (markdown: string): string[] => {
  const illustrative = new Set(
    [...markdown.matchAll(IllustrativeNames)].flatMap(([, list]) =>
      list.split(/\s+/).filter(Boolean),
    ),
  );
  return [
    ...new Set((markdown.match(ScopedName) ?? []).filter(name => !illustrative.has(name))),
  ].sort();
};

/**
 * Defines where the workspaces sit now and where they are headed.
 */
export interface WorkspaceLocations {
  readonly paths: readonly string[];
  /**
   * The target paths the workspace manifests declare, which a workspace not yet moved names before
   * it exists.
   */
  readonly targets: readonly string[];
}

/**
 * Reads the workspace paths the root manifest declares and the target each one's manifest names.
 *
 * A manifest that is missing or fails the model's schema contributes nothing rather than failing
 * the read: a manifest problem is `yarn constraints`'s to report, and a docs check failing on one
 * would report it twice and in the wrong place.
 *
 * @param {IRepository} repository The repository whose manifests are read.
 *
 * @returns {WorkspaceLocations}
 *   The paths and targets, empty where the root has no readable manifest or declares a glob.
 */
export const workspaceLocationsOf = (repository: IRepository): WorkspaceLocations => {
  const paths = repository.literalWorkspacePaths().data ?? [];
  return {
    paths: [...paths],
    targets: paths.flatMap(path => repository.declaredTarget(path).data?.path ?? []),
  };
};

const isUnder = (path: string, base: string): boolean =>
  path === base || path.startsWith(`${base}/`);

/**
 * Defines what deciding a reference reads beside the path itself.
 */
export interface ReferenceContext {
  readonly locations: WorkspaceLocations;
  readonly repository: IRepository;
}

/**
 * Reports whether a path a page names is a repository path that does not exist.
 *
 * A path under a declared target is a planned location rather than a dangling one, and a path under
 * a workspace-only folder group that no declared workspace starts is a path inside some package.
 *
 * @param {string} path The repository-relative path the page names.
 * @param {ReferenceContext} context The repository and its workspace locations.
 *
 * @returns {boolean} Whether the reference dangles.
 */
export const isDanglingReference = (
  path: string,
  { locations, repository }: ReferenceContext,
): boolean => {
  if (
    existsSync(repository.resolve(path)) ||
    locations.targets.some(target => isUnder(path, target))
  ) {
    return false;
  }
  const group = path.split('/').at(0);
  return (
    !WorkspaceRoots.some(workspaceRoot => workspaceRoot === group) ||
    locations.paths.some(base => isUnder(path, base))
  );
};
