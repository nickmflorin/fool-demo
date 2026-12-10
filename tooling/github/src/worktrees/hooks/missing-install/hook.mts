import type { Hook } from '../../../../../lib/src/claude-hooks.mts';

import { settingOr, stringField } from '../../../../../lib/src/claude-hooks.mts';
import { FenceStem } from '../../fence/stand-ins.mts';

const UnresolvedPatterns = [
  /Cannot find (?:package|module) '(?<specifier>[^']+)'/g,
  /Failed to resolve import "(?<specifier>[^"]+)"/g,
];

/**
 * Defines the compiler's message for a `types` entry it could not load.
 *
 * The message repeats the entry as the tsconfig writes it, and the compiler loads an entry from its
 * `@types/` package before the package itself, so `node` is installed as `@types/node` and
 * `vite/client` as part of `vite`.
 */
const TypeLibraryPattern = /Cannot find type definition file for '(?<specifier>[^']+)'/g;

/**
 * Defines a bare specifier, the only kind an install resolves, capturing the package it names.
 *
 * A relative or absolute path, a `node:` builtin, a subpath import and an alias such as `@/` or
 * `~/` resolve inside the code, so a failure naming one is a defect an install cannot repair.
 */
const BareSpecifier = /^(?!node:)(?<name>@[\w.-]+\/[\w.-]+|\w[\w.-]*)(?:\/|$)/;

const FencedPatterns = [
  new RegExp(
    String.raw`\.claude/worktrees/node_modules/(?<name>(?:@[^/\s'"]+/)?[^/\s'"]+)/${FenceStem}`,
    'g',
  ),
  /"(?<name>[^"]+)" is not installed in this worktree/g,
];

const StandInFilePattern = new RegExp(String.raw`${FenceStem}\.(?:cjs|d\.ts)`);

const namesMatching = (text: string, patterns: readonly RegExp[], group: string): string[] =>
  patterns.flatMap(pattern =>
    [...text.matchAll(pattern)]
      .map(match => match.groups?.[group])
      .filter(name => name !== undefined),
  );

const listOf = (names: readonly string[]): string =>
  [...new Set(names)]
    .sort()
    .map(name => `\`${name}\``)
    .join(', ');

const packagesOf = (specifiers: readonly string[]): string[] =>
  specifiers.flatMap(specifier => {
    const name = BareSpecifier.exec(specifier)?.groups?.name;
    return name === undefined ? [] : [name];
  });

/**
 * Names the `@types/` package the compiler tries first for a type library.
 *
 * DefinitelyTyped publishes a scoped package's types under one flattened name, so `@scope/pkg` is
 * installed as `@types/scope__pkg`.
 */
const typesPackageOf = (name: string): string =>
  `@types/${name.startsWith('@') ? name.slice(1).replace('/', '__') : name}`;

const unresolvedPackagesOf = (output: string): string[] => [
  ...packagesOf(namesMatching(output, UnresolvedPatterns, 'specifier')),
  ...packagesOf(namesMatching(output, [TypeLibraryPattern], 'specifier')).flatMap(name => [
    typesPackageOf(name),
    name,
  ]),
];

/**
 * Composes what the session is told about a failed command whose output shows a package that did
 * not resolve, or null where it shows none.
 *
 * A lookup that reached the fence is named apart from one that found nothing, because the fence
 * also answers for a stand-in an earlier format wrote, which the same install rewrites.
 */
export const missingInstallNotice = (output: string): null | string => {
  const fenced = namesMatching(output, FencedPatterns, 'name');
  if (fenced.length > 0 || StandInFilePattern.test(output)) {
    return (
      `missing-install: the command resolved ${fenced.length > 0 ? listOf(fenced) : 'a package'} ` +
      'to the fence under .claude/worktrees/node_modules, which stands in for the primary ' +
      "checkout's packages, so this worktree's own install lacks it or the fence is out of date. " +
      'That is an install to run rather than a defect in the code: run `yarn install` at the ' +
      "root of this worktree, which installs what its branch declares and brings the fence's " +
      'stand-ins up to date, then re-run the command before reporting it as failing. Never ' +
      'delete, edit or route around the fence.'
    );
  }
  const names = unresolvedPackagesOf(output);
  if (names.length === 0) {
    return null;
  }
  return (
    `missing-install: the command could not resolve ${listOf(names)}. Where a package it names ` +
    'is declared in the manifest of the workspace importing it, the install of this checkout is ' +
    'missing or stale, which is not a defect in the code: run `yarn install` at the root of this ' +
    'checkout, then re-run the command before reporting it as failing. Where the package is not ' +
    'declared, the import is the defect.'
  );
};

/**
 * Answers a `PostToolUseFailure` payload, which carries the failed command's output as its `error`,
 * with the notice for a package that did not resolve.
 */
export const hook: Hook = (payload, context) => {
  if (settingOr(context.mode, 'warn') === 'off') {
    return null;
  }
  const output = stringField(payload, 'error');
  const notice = output === undefined ? null : missingInstallNotice(output);
  return notice === null
    ? null
    : { additionalContext: notice, hookEventName: 'PostToolUseFailure' };
};
