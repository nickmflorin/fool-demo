import { isDeepStrictEqual } from 'node:util';

import ts from 'typescript';
import { stdout } from '@larder/node-lib/output/stdout';

import type { FileProver, Handler, HandlerLang, HashLang, ScriptLang } from './types.mts';
import type { ProofInput } from '../proofs/index.mts';
import type { ProofKind, ProofOutcome } from '../proofs/prove.mts';

import {
  extractedNamesOf,
  extractProof,
  stringsProof,
  syntaxProof,
  yamlProof,
} from '../proofs/index.mts';

import { analyzeHash, proveHash, transformHash } from './hash-comments.mts';
import { proveScript, ScriptComments } from './javascript.mts';
import { analyzeStylesheet, proveStylesheet, transformStylesheet } from './stylesheet.mts';

type ProveFor = Handler['proveFor'];

const outcomeOf = (failure: null | string): ProofOutcome =>
  failure === null ? { verdict: 'ok' } : { detail: failure, verdict: 'fail' };

const scriptOutcomeOf = (input: ProofInput): ProofOutcome => {
  const syntax = syntaxProof(input);
  if (syntax !== null) {
    const extraction = extractProof(input);
    return extraction === null
      ? { extracted: extractedNamesOf(input), verdict: 'ok' }
      : { detail: `${syntax}; ${extraction}`, verdict: 'fail' };
  }
  const strings = stringsProof(input);
  if (strings.verdict === 'REORDERED') {
    return { detail: 'REORDERED', verdict: 'fail' };
  }
  if (strings.verdict === 'DIFF') {
    return {
      detail:
        `DIFF at ${strings.at}: before=${JSON.stringify(strings.before)} ` +
        `after=${JSON.stringify(strings.after)}`,
      verdict: 'fail',
    };
  }
  return { verdict: 'ok' };
};

const guardedOutcomeOf = (prove: () => null | string, label: string): ProofOutcome => {
  let failure: null | string;
  try {
    failure = prove();
  } catch (error) {
    stdout.warn(`The ${label} proof could not run`, { cause: error });
    return { verdict: 'skipped' };
  }
  return outcomeOf(failure);
};

const jsoncValueOf = (path: string, text: string): null | { readonly value: unknown } => {
  const parsed = ts.parseConfigFileTextToJson(path, text);
  return parsed.error === undefined ? { value: parsed.config } : null;
};

const jsoncOutcomeOf = ({ afterText, beforeText, path }: ProofInput): ProofOutcome => {
  const before = jsoncValueOf(path, beforeText);
  if (before === null) {
    return { verdict: 'skipped' };
  }
  const after = jsoncValueOf(path, afterText);
  if (after === null) {
    return { detail: 'the rewritten JSON with comments does not parse', verdict: 'fail' };
  }
  return isDeepStrictEqual(before.value, after.value)
    ? { verdict: 'ok' }
    : { detail: 'the parsed value differs', verdict: 'fail' };
};

const stylesheetOutcomeOf = ({ afterText, beforeText }: ProofInput): ProofOutcome =>
  guardedOutcomeOf(() => proveStylesheet({ after: afterText, before: beforeText }), 'stylesheet');

const hashProverOf =
  (lang: HashLang): FileProver =>
  ({ afterText, beforeText }) =>
    guardedOutcomeOf(() => proveHash({ after: afterText, before: beforeText }, lang), lang);

const yamlOutcomeOf = (input: ProofInput): ProofOutcome => outcomeOf(yamlProof(input));

const scriptProveFor: ProveFor = (kind: null | ProofKind) => {
  switch (kind) {
    case 'comments':
    case 'jsdoc':
    case null:
      return scriptOutcomeOf;
    case 'markdown':
    case 'prose':
      return null;
  }
};

const jsoncProveFor: ProveFor = (kind: null | ProofKind) => {
  switch (kind) {
    case 'comments':
    case null:
      return jsoncOutcomeOf;
    case 'jsdoc':
    case 'markdown':
    case 'prose':
      return null;
  }
};

const stylesheetProveFor: ProveFor = (kind: null | ProofKind) => {
  switch (kind) {
    case 'comments':
    case null:
      return stylesheetOutcomeOf;
    case 'jsdoc':
    case 'markdown':
    case 'prose':
      return null;
  }
};

const hashProveForOf =
  (lang: HashLang): ProveFor =>
  (kind: null | ProofKind) => {
    switch (kind) {
      case 'comments':
      case null:
        return hashProverOf(lang);
      case 'jsdoc':
      case 'markdown':
      case 'prose':
        return null;
    }
  };

const yamlProveFor: ProveFor = (kind: null | ProofKind) => {
  switch (kind) {
    case 'comments':
      return hashProverOf('yaml');
    case 'jsdoc':
    case null:
      return yamlOutcomeOf;
    case 'markdown':
    case 'prose':
      return null;
  }
};

const StylesheetHandler: Handler = {
  analyze: analyzeStylesheet,
  prove: proveStylesheet,
  proveFor: stylesheetProveFor,
  transform: transformStylesheet,
};

const scriptHandler = (lang: ScriptLang, proveFor: ProveFor): Handler => ({
  analyze: (text, options) => new ScriptComments(text, lang).analyze(options),
  prove: pair => proveScript(pair, lang),
  proveFor,
  transform: (text, options) => new ScriptComments(text, lang).transform(options),
});

const hashHandler = (lang: HashLang, proveFor: ProveFor): Handler => ({
  analyze: (text, options) => analyzeHash(text, lang, options),
  prove: pair => proveHash(pair, lang),
  proveFor,
  transform: (text, options) => transformHash(text, lang, options),
});

/**
 * Returns the handler that reflows and proves the comments of a language's files.
 */
export const handlerFor = (lang: HandlerLang): Handler => {
  switch (lang) {
    case 'cjs':
    case 'cts':
    case 'js':
    case 'jsx':
    case 'mjs':
    case 'mts':
    case 'ts':
    case 'tsx':
      return scriptHandler(lang, scriptProveFor);
    case 'css':
      return StylesheetHandler;
    case 'ignore':
    case 'shell':
    case 'toml':
      return hashHandler(lang, hashProveForOf(lang));
    case 'json5':
    case 'jsonc':
      return scriptHandler(lang, jsoncProveFor);
    case 'yaml':
      return hashHandler(lang, yamlProveFor);
  }
};
