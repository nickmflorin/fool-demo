import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { trackedFiles } from '@tooling/github/git';
import { runValidator } from '@tooling/lib/validator';
import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepository } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';

import { findOffSetVerdicts, findUnpairedVerdicts } from './parse.mts';

const ScannedPathspecs = [
  `:(glob)${Paths['rule-library'].path}/**/*.md`,
  ':(glob)docs/wiki/practices/**/*.md',
];

/**
 * Defines what one pass of the check found.
 */
export interface ExamplePairScan {
  readonly defects: readonly string[];
  /**
   * The defects on local library rules, which never fail the run.
   */
  readonly localDefects: readonly string[];
  /**
   * The number of committed pages read.
   */
  readonly pageCount: number;
}

const defectsOf = (root: string, path: string): string[] => {
  const markdown = readFileSync(join(root, path), 'utf8');
  return [
    ...findUnpairedVerdicts(markdown).map(
      verdict =>
        `${path}:${verdict.line}: a "${verdict.label}" example has no "Disallowed" example in ` +
        'its block or in the block beside it',
    ),
    ...findOffSetVerdicts(markdown).map(
      verdict =>
        `${path}:${verdict.line}: "${verdict.label}" is not a verdict label, so write ` +
        `"${verdict.replacement}" in its place`,
    ),
  ];
};

/**
 * Checks every scanned page of a repository for a positive verdict no `Disallowed` example answers
 * and a verdict labelled outside the set.
 */
export const scanExamplePairs = (repository: IRepository): ExamplePairScan => {
  const pages = new Set(trackedFiles(repository.root, ScannedPathspecs));
  return {
    defects: [...pages].flatMap(path => defectsOf(repository.root, path)),
    localDefects: repository
      .localFiles(Paths['rule-library'])
      .map(file => Paths['rule-library'].join(file))
      .filter(path => path.endsWith('.md'))
      .flatMap(path => defectsOf(repository.root, path)),
    pageCount: pages.size,
  };
};

/* istanbul ignore next -- the CLI shell: it prints a report and sets the process's exit code, and
   what it reports is `scanExamplePairs` and `runValidator`, each covered directly. */
export const main = (): void => {
  const scan = scanExamplePairs(Repository.current());
  process.exitCode = runValidator({
    errors: scan.defects,
    localFindings: scan.localDefects,
    success:
      `every verdict on a code example is paired and in the label set (${scan.pageCount} ` +
      'pages)',
    summary: count =>
      `\n${count} unpaired or mislabelled example(s). The convention is ` +
      'docs/wiki/practices/documentation/code-examples.md.',
  });
};
