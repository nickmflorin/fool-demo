import { existsSync, readFileSync } from 'node:fs';

import { Checkout } from '@tooling/github/checkouts';
import { existsAt, fileAtRevision } from '@tooling/github/git';
import { FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';

import type { MarkdownProofDifference, MarkdownProofResult, ProofInput } from './index.mts';
import type { FileProver, HandlerLang } from '../comments/types.mts';

import { handlerFor } from '../comments/handlers.mts';
import { FenceInfoWordSeparatorPattern, FenceLanguages } from '../comments/markdown.mts';
import { langOf } from '../comments/scope.mts';
import { isUnderPrefix } from '../scope/exclusions.mts';
import { scopeSourceAt } from '../scope/resolve.mts';

import { markdownProof } from './index.mts';

const DefaultBase = 'HEAD';
const ProofKinds = ['jsdoc', 'comments', 'prose', 'markdown'] as const;

/**
 * Defines the kinds of sweep a proof run can name with `--kind`.
 */
export type ProofKind = (typeof ProofKinds)[number];

/**
 * Defines what a file prover returns: a failure with its detail, a skip, or a pass with the names
 * an extraction added.
 */
export type ProofOutcome =
  | { readonly detail: string; readonly extracted?: never; readonly verdict: 'fail' }
  | { readonly detail?: never; readonly extracted?: never; readonly verdict: 'skipped' }
  | { readonly detail?: never; readonly extracted?: readonly string[]; readonly verdict: 'ok' };

/**
 * Defines the verdict a proof reaches on one changed file.
 */
export type ProofVerdict = 'added' | 'fail' | 'ok' | 'skipped';

/**
 * Defines the run {@link proveChangedFiles} makes: which changes it proves, against which ref, and
 * how much the sweep may have changed.
 */
export interface ProveOptions {
  readonly base: string;
  readonly durable?: boolean;
  /**
   * The kind of sweep the proof is run for, or null where none is named.
   */
  readonly kind: null | ProofKind;
  readonly root: string;
  /**
   * The workspace names and path prefixes the run is limited to, or none for every changed file.
   * An entry that matches no tracked file stops the run.
   */
  readonly scope: readonly string[];
}

/**
 * Defines the result of proving one file: its verdict, its path and what failed.
 */
export interface ProofLine {
  readonly detail: string;
  readonly path: string;
  readonly verdict: ProofVerdict;
}

/**
 * Defines the result of a proof run: a line per changed file, and a count per verdict.
 */
export interface ProofReport {
  readonly added: number;
  readonly failed: number;
  readonly lines: readonly ProofLine[];
  /**
   * The number of files whose verdict is `ok`.
   */
  readonly proved: number;
  readonly skipped: number;
}

type ProofRun = Required<Omit<ProveOptions, 'scope'>>;

const isProofKind = (value: string): value is ProofKind => ProofKinds.includes(value as ProofKind);

/**
 * Parses the `sweeps:prove` command line into the base ref, the scope, the kind and whether the run
 * is durable.
 *
 * @param {readonly string[]} argv The command line, without the node binary and the script path.
 *
 * @throws {TypeError}
 *   If a flag is unknown, `--base` has no ref, `--kind` names an unknown kind, or `--scope` has no
 *   path.
 *
 * @returns {Required<Pick<ProveOptions, 'base' | 'durable' | 'kind' | 'scope'>>}
 *   The parsed options, with `HEAD` as the base, an empty scope, a null kind and a run that is not
 *   durable where unset.
 */
export const proveArgumentsOf = (
  argv: readonly string[],
): Required<Pick<ProveOptions, 'base' | 'durable' | 'kind' | 'scope'>> => {
  let base = DefaultBase;
  let durable = false;
  let kind: null | ProofKind = null;
  const scope: string[] = [];
  let index = 0;
  while (index < argv.length) {
    const flag = argv[index];
    index += 1;
    if (flag === '--base') {
      const value = argv.at(index);
      if (value === undefined || value.startsWith('--')) {
        throw new TypeError('Expected a ref after --base.');
      }
      base = value;
      index += 1;
    } else if (flag === '--durable') {
      durable = true;
    } else if (flag === '--kind') {
      const value = argv.at(index);
      if (value === undefined || !isProofKind(value)) {
        throw new TypeError(
          `Expected one of ${ProofKinds.join(', ')} after --kind, but received '${String(value)}'.`,
        );
      }
      kind = value;
      index += 1;
    } else if (flag === '--scope') {
      let path = argv.at(index);
      while (path !== undefined && !path.startsWith('--')) {
        scope.push(path);
        index += 1;
        path = argv.at(index);
      }
      if (scope.length === 0) {
        throw new TypeError('Expected at least one path after --scope.');
      }
    } else {
      throw new TypeError(`Unknown argument '${String(flag)}'.`);
    }
  }
  return { base, durable, kind, scope };
};

const scopePrefixesOf = (root: string, scope: readonly string[]): string[] => {
  if (scope.length === 0) {
    return [];
  }
  const source = scopeSourceAt(root);
  const tracked = source.trackedFiles();
  return scope.map(entry => {
    const prefix = source.workspacePath(entry) ?? entry;
    if (!tracked.some(path => isUnderPrefix(path, prefix))) {
      throw new Error(`--scope entry "${entry}" matches no tracked file or workspace`);
    }
    return prefix;
  });
};

const changedPathsOf = (root: string, base: string, prefixes: readonly string[]): string[] =>
  Checkout.at(root)
    .changedSince(base)
    .filter(path => prefixes.length === 0 || prefixes.some(prefix => isUnderPrefix(path, prefix)));

const baseTextOf = (root: string, base: string, path: string): null | string => {
  const text = fileAtRevision(root, base, path);
  if (text !== null) {
    return text;
  }
  if (existsAt(path, { cwd: root, revision: base })) {
    throw new Error(`git could not read ${path} at ${base}, though the revision holds it.`);
  }
  return null;
};

const describeDifference = ({ after, before, kind }: MarkdownProofDifference): string =>
  `${kind}: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`;

const markdownOutcomeOf = (result: MarkdownProofResult): ProofOutcome =>
  result.ok
    ? { verdict: 'ok' }
    : { detail: result.differences.map(describeDifference).join('; '), verdict: 'fail' };

interface Fence {
  readonly body: string[];
  readonly info: string;
}

const FenceMarkerPattern = /^[`~]+/;

const fencesOf = (text: string): Fence[] => {
  const kinds = fenceLineKindsOf(text);
  const fences: Fence[] = [];
  for (const [index, line] of text.split('\n').entries()) {
    const kind = kinds.at(index);
    if (kind === FenceLineKind.Opening) {
      fences.push({ body: [], info: line.trim().replace(FenceMarkerPattern, '').trim() });
    } else if (kind === FenceLineKind.Inside) {
      fences.at(-1)?.body.push(line);
    }
  }
  return fences;
};

const withoutFenceBodiesOf = (text: string): string => {
  const kinds = fenceLineKindsOf(text);
  return text
    .split('\n')
    .filter((_line, index) => kinds.at(index) !== FenceLineKind.Inside)
    .join('\n');
};

const fenceWordOf = (info: string): string =>
  info.split(FenceInfoWordSeparatorPattern, 1).join('').toLowerCase();

const fenceOutcomeOf = (
  lang: HandlerLang | undefined,
  input: Omit<ProofInput, 'path'>,
): ProofOutcome => {
  if (lang === undefined) {
    return { verdict: 'skipped' };
  }
  return (
    handlerFor(lang).proveFor('comments')?.({ ...input, path: `fence.${lang}` }) ?? {
      verdict: 'skipped',
    }
  );
};

const commentsMarkdownOutcomeOf = (
  { afterText, beforeText }: ProofInput,
  durable: boolean,
): ProofOutcome => {
  const prose = markdownProof({
    afterText: withoutFenceBodiesOf(afterText),
    beforeText: withoutFenceBodiesOf(beforeText),
    durable,
  });
  if (!prose.ok) {
    return markdownOutcomeOf(prose);
  }
  const fencesAfter = fencesOf(afterText);
  const pairs = fencesOf(beforeText).flatMap((fence, index) =>
    fencesAfter.slice(index, index + 1).map(counterpart => ({ counterpart, fence, index })),
  );
  for (const { counterpart, fence, index } of pairs) {
    if (fence.info !== counterpart.info) {
      return { detail: `fence ${index} info differs`, verdict: 'fail' };
    }
    const body = fence.body.join('\n');
    const counterpartBody = counterpart.body.join('\n');
    if (body === counterpartBody) {
      continue;
    }
    const word = fenceWordOf(fence.info);
    const outcome = fenceOutcomeOf(FenceLanguages.get(word), {
      afterText: counterpartBody,
      beforeText: body,
    });
    if (outcome.verdict === 'skipped') {
      return {
        detail: `fence ${index} (${word}) changed and its language has no proof`,
        verdict: 'fail',
      };
    }
    if (outcome.verdict === 'fail') {
      return { detail: `fence ${index} (${word}): ${outcome.detail}`, verdict: 'fail' };
    }
  }
  return { verdict: 'ok' };
};

const markdownProverFor = (kind: null | ProofKind, durable: boolean): FileProver | null => {
  switch (kind) {
    case 'comments':
      return input => commentsMarkdownOutcomeOf(input, durable);
    case 'jsdoc':
      return null;
    case 'markdown':
    case null:
    case 'prose':
      return input => markdownOutcomeOf(markdownProof({ ...input, durable }));
  }
};

const skippedOutcomeOf: FileProver = () => ({ verdict: 'skipped' });

const proverFor = (path: string, { durable, kind }: ProofRun): FileProver | null => {
  const lang = langOf(path);
  if (lang === null) {
    return kind === null ? skippedOutcomeOf : null;
  }
  if (lang === 'md') {
    return markdownProverFor(kind, durable);
  }
  return handlerFor(lang).proveFor(kind);
};

const lineOf = (path: string, outcome: ProofOutcome): ProofLine => {
  switch (outcome.verdict) {
    case 'fail':
      return { detail: outcome.detail, path, verdict: 'fail' };
    case 'ok':
      return {
        detail: outcome.extracted === undefined ? '' : `extracted: ${outcome.extracted.join(', ')}`,
        path,
        verdict: 'ok',
      };
    case 'skipped':
      return { detail: '', path, verdict: 'skipped' };
  }
};

const proofLineOf = (path: string, run: ProofRun): ProofLine => {
  if (!existsSync(`${run.root}/${path}`)) {
    return { detail: 'the file was deleted', path, verdict: 'fail' };
  }
  const prover = proverFor(path, run);
  if (prover === null) {
    return { detail: '', path, verdict: 'skipped' };
  }
  const beforeText = baseTextOf(run.root, run.base, path);
  if (beforeText === null) {
    return { detail: '', path, verdict: 'added' };
  }
  const afterText = readFileSync(`${run.root}/${path}`, 'utf8');
  return lineOf(path, prover({ afterText, beforeText, path }));
};

/**
 * Proves, for each file changed against the base ref, that its text still matches the base apart
 * from what the sweep may touch.
 *
 * A file outside what the `--kind` sweep may touch, a file in a format with no proof and a file
 * whose proof cannot run are reported as skipped, and a script file whose syntax proof fails is
 * tried against the extraction proof, so it passes as an extraction where that proof holds. On a
 * durable run a markdown file may also differ in a number, and in an identifier or inline code that
 * holds no `/`.
 *
 * A deleted file is among the changes, and a renamed one is listed as the deletion of its old path
 * and the addition of its new one, so a listed path missing from disk fails. The listing turns
 * rename detection off, because git would otherwise list a renamed file under its new path alone
 * and hide the old one.
 *
 * @throws {Error}
 *   If a `scope` entry matches no tracked file, or git cannot read a path the base revision holds.
 */
export const proveChangedFiles = ({
  base,
  durable = false,
  kind,
  root,
  scope,
}: ProveOptions): ProofReport => {
  const lines = changedPathsOf(root, base, scopePrefixesOf(root, scope)).map(path =>
    proofLineOf(path, { base, durable, kind, root }),
  );

  const count = (verdict: ProofVerdict): number =>
    lines.filter(line => line.verdict === verdict).length;
  return {
    added: count('added'),
    failed: count('fail'),
    lines,
    proved: count('ok'),
    skipped: count('skipped'),
  };
};

/**
 * Builds the lines the command prints: one tab-separated line per file, then the counts.
 */
export const proofReportSummaryOf = (report: ProofReport): string[] => [
  ...report.lines.map(({ detail, path, verdict }) => `${verdict}\t${path}\t${detail}`),
  `proved ${report.proved}, failed ${report.failed}, added ${report.added}, skipped ` +
    `${report.skipped}`,
];
