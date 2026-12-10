import { escapeRegExp } from '@tooling/lib/regexp';

import type { ExpandedGlob } from './types.mts';
import type { SpelledOutPathToken } from '../types.mts';

import { PathToken, PathTokenExpansions } from '../../../config/rules.mts';

const TokenPattern = /<([^<>/]+)>/g;

const PathTokensByExpansionSize = Object.values(PathToken).toSorted(
  (first, second) => PathTokenExpansions[second].length - PathTokenExpansions[first].length,
);

const isPathToken = (name: string): name is PathToken =>
  Object.values(PathToken).some(token => token === name);

/**
 * Expands every declared token in a glob into one glob per member of its set, or returns the glob
 * alone where it names no declared token.
 *
 * The first token varies slowest, so `'<folder-group>/*.<stylesheet>'` lists every stylesheet
 * extension under one folder group before moving to the next. A token no set declares is left in
 * place, where it matches no file, and {@link RuleFrontMatter.unknownTokensIn} names it.
 */
export const expandGlob = (glob: string): string[] => {
  for (const [placeholder, name] of glob.matchAll(TokenPattern)) {
    if (isPathToken(name)) {
      return PathTokenExpansions[name].flatMap(member =>
        expandGlob(glob.replace(placeholder, () => member)),
      );
    }
  }
  return [glob];
};

export const expandGlobList = (globs: null | string[]): null | string[] =>
  globs === null ? null : [...new Set(globs.flatMap(expandGlob))];

const templatesFor = (glob: string, token: PathToken): string[] =>
  PathTokenExpansions[token].flatMap(member => {
    if (member.includes('*')) {
      return member === glob ? [`<${token}>`] : [];
    }
    const occurrence = new RegExp(`(?<!\\w)${escapeRegExp(member)}(?!\\w)`, 'g');
    return [...glob.matchAll(occurrence)].map(
      ({ index }) => `${glob.slice(0, index)}<${token}>${glob.slice(index + member.length)}`,
    );
  });

const narrowedBy = (entries: readonly ExpandedGlob[], template: string): null | string[] => {
  const covered = new Set(expandGlob(template));
  const replaced = new Set(
    entries.filter(({ literals }) => literals.every(literal => covered.has(literal))),
  );
  const reached = new Set([...replaced].flatMap(({ literals }) => literals));
  if (replaced.size < 2 || reached.size !== covered.size) {
    return null;
  }
  const first = entries.findIndex(entry => replaced.has(entry));
  return [
    ...entries.slice(0, first).map(({ glob }) => glob),
    template,
    ...entries.slice(first).flatMap(entry => (replaced.has(entry) ? [] : [entry.glob])),
  ];
};

const narrowedOnce = (globs: readonly string[]): null | string[] => {
  const entries = globs.map(glob => ({ glob, literals: expandGlob(glob) }));
  for (const token of PathTokensByExpansionSize) {
    const templates = entries.flatMap(({ glob, literals }) =>
      [glob, ...literals].flatMap(form => templatesFor(form, token)),
    );
    for (const template of templates) {
      const narrowed = narrowedBy(entries, template);
      if (narrowed !== null) {
        return narrowed;
      }
    }
  }
  return null;
};

/**
 * Returns a glob list with a token in place of each complete set of globs the token expands to,
 * the token with the most members winning where two could apply.
 */
export const tokenizedGlobs = (globs: readonly string[]): readonly string[] => {
  const narrowed = narrowedOnce(globs);
  return narrowed === null ? globs : tokenizedGlobs(narrowed);
};

/**
 * Lists each tokened glob a glob list could name in place of globs it spells out, with the globs
 * it would replace.
 */
export const spelledOutTokensIn = (globs: readonly string[]): readonly SpelledOutPathToken[] => {
  const declared = new Set(globs);
  return tokenizedGlobs(globs).flatMap(glob => {
    if (declared.has(glob)) {
      return [];
    }
    const expanded = new Set(expandGlob(glob));
    return [
      {
        glob,
        replaces: globs.filter(input => expandGlob(input).every(literal => expanded.has(literal))),
      },
    ];
  });
};

/**
 * Splits a comma-joined `applyTo` scalar into globs.
 *
 * A comma inside a brace expansion separates alternatives within one glob, never two globs, so
 * only a comma at brace depth zero splits.
 */
export const splitApplyTo = (scalar: string): string[] => {
  const globs: string[] = [];
  let current = '';
  let depth = 0;
  for (const character of scalar) {
    if (character === ',' && depth === 0) {
      globs.push(current);
      current = '';
      continue;
    }
    if (character === '{') {
      depth += 1;
    } else if (character === '}') {
      depth -= 1;
    }
    current += character;
  }
  globs.push(current);
  return globs.map(glob => glob.trim()).filter(Boolean);
};

/**
 * Lists the tokens a glob names that no set in {@link PathTokenExpansions} declares, each once,
 * in the order the glob names them.
 */
export const unknownTokensIn = (glob: string): string[] => [
  ...new Set(
    [...glob.matchAll(TokenPattern)].map(([, name]) => name).filter(name => !isPathToken(name)),
  ),
];
