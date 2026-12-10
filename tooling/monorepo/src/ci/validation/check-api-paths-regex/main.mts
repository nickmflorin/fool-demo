import { readFileSync } from 'node:fs';

import { escapeRegExp } from '@tooling/lib/regexp';

import type { IRepository } from '../../../model/index.mts';

import { Paths } from '../../../config/paths.mts';

/**
 * Derives the gate's `_API_PATHS_REGEX` value from Cloud Build `includedFiles` globs.
 */
export const includedFilesToRegex = (includedFiles: readonly string[]): string => {
  const parts = includedFiles.map(pattern =>
    pattern.endsWith('/**') ? `${escapeRegExp(pattern.slice(0, -3))}/` : escapeRegExp(pattern),
  );
  return `^(${parts.join('|')})`;
};

const IncludedFilesHeader = /^includedFiles:\s*$/;
const IncludedFilesItem = /^ {2}- (.+)$/;

/**
 * Reads `includedFiles` from the api trigger YAML, a flat `- item` list under the key.
 *
 * @throws {Error} When the trigger carries no `includedFiles` array.
 */
export const readIncludedFiles = (repository: IRepository): string[] => {
  const text = readFileSync(repository.resolve(Paths.deploy['api-trigger']), 'utf8');
  const files: string[] = [];
  let inSection = false;
  for (const line of text.split('\n')) {
    if (IncludedFilesHeader.test(line)) {
      inSection = true;
      continue;
    }
    if (!inSection) {
      continue;
    }
    const item = IncludedFilesItem.exec(line);
    if (item !== null) {
      /* istanbul ignore next -- the pattern's one capture group is `(.+)`, which cannot match and
         leave the group undefined, so the fallback is unreachable. */
      files.push((item.at(1) ?? '').trim());
      continue;
    }
    if (files.length > 0) {
      break;
    }
  }
  if (files.length === 0) {
    throw new Error(`${Paths.deploy['api-trigger'].path}: missing includedFiles array`);
  }
  return files;
};

const ApiPathsRegexSubstitution = /^ {2}_API_PATHS_REGEX: '([^']+)'$/m;

/**
 * Reads the `_API_PATHS_REGEX` substitution from the bridge cloudbuild YAML.
 *
 * @throws {Error} When the file carries no `_API_PATHS_REGEX` substitution.
 */
export const readApiPathsRegex = (repository: IRepository): string => {
  const text = readFileSync(repository.resolve(Paths.deploy['bridge-build']), 'utf8');
  const match = ApiPathsRegexSubstitution.exec(text);
  if (match === null) {
    throw new Error(`${Paths.deploy['bridge-build'].path}: missing _API_PATHS_REGEX substitution`);
  }
  /* istanbul ignore next -- the pattern's one capture group is `([^']+)`, which cannot match and
     leave the group undefined, so the fallback is unreachable. */
  return match.at(1) ?? '';
};

/**
 * Defines the result of comparing the two files' regexes.
 */
export type ApiPathsRegexCheck =
  | {
      readonly actual: string;
      readonly expected: string;
      readonly message: string;
      readonly ok: false;
    }
  | { readonly actual: string; readonly expected: string; readonly ok: true };

/**
 * Compares the trigger's `includedFiles` against the cloudbuild substitution they should produce.
 */
export const checkApiPathsRegex = (repository: IRepository): ApiPathsRegexCheck => {
  const included = readIncludedFiles(repository);
  const expected = includedFilesToRegex(included);
  const actual = readApiPathsRegex(repository);
  if (expected === actual) {
    return { actual, expected, ok: true };
  }
  return {
    actual,
    expected,
    message:
      `${Paths.deploy['bridge-build'].path} _API_PATHS_REGEX drifted from ` +
      `${Paths.deploy['api-trigger'].path} includedFiles.\n  expected: ${expected}\n  actual:   ` +
      `${actual}`,
    ok: false,
  };
};
