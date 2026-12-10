import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

import { topLevelDeclarationsOf } from '@tooling/monorepo/source';

const BuiltInNames: ReadonlySet<string> = new Set([
  'any',
  'Array',
  'boolean',
  'Date',
  'Error',
  'Map',
  'never',
  'null',
  'number',
  'object',
  'Partial',
  'Promise',
  'Readonly',
  'Record',
  'Request',
  'Response',
  'Set',
  'string',
  'undefined',
  'unknown',
  'void',
]);
const ImportClausePattern = /^[ \t]*import\s+(?:type\s+)?([^'";]*?)\s+from\s+['"]/gm;
const ClauseDelimiterPattern = /[{},]/;
const SourceCommentPattern = /\/\/[^\n]*|\/\*[\s\S]*?\*\//g;
const ExportEntryAliasPattern = /\s+as\s+/;
const TypeModifierPattern = /^type\s+/;
const IdentifierPattern = /^[A-Za-z_$][\w$]*$/;
const FencedBlockPattern = /^[ \t]*```[\s\S]*?^[ \t]*```[^\n]*$/gm;
const InlineLinkPattern = /\{@link(?:code|plain)?\s[^}]*\}/g;
const TagTypeOpenPattern = /@[A-Za-z]+[ \t]*\{/g;
const BracePattern = /[{}]/g;
const BacktickTokenPattern = /`([^`\n]+)`/g;

const namesMatching = (pattern: RegExp, text: string): string[] =>
  [...text.matchAll(pattern)].map(({ 1: name }) => name);

const importedNamesOf = (text: string): string[] =>
  namesMatching(ImportClausePattern, text).flatMap(clause =>
    clause
      .replaceAll(SourceCommentPattern, '')
      .split(ClauseDelimiterPattern)
      .flatMap(entry => {
        const name = entry
          .trim()
          .replace(TypeModifierPattern, '')
          .split(ExportEntryAliasPattern)
          .at(-1);
        return name !== undefined && IdentifierPattern.test(name) ? [name] : [];
      }),
  );

const closingBraceAfter = (text: string, open: number): number => {
  let depth = 0;
  for (const { 0: brace, index } of text.slice(open).matchAll(BracePattern)) {
    depth += brace === '{' ? 1 : -1;
    if (depth === 0) {
      return open + index;
    }
  }
  return text.length;
};

const withoutTagTypes = (text: string): string => {
  let kept = '';
  let cursor = 0;
  for (const match of text.matchAll(TagTypeOpenPattern)) {
    const open = match.index + match[0].length - 1;
    if (open >= cursor) {
      kept += text.slice(cursor, open);
      cursor = closingBraceAfter(text, open) + 1;
    }
  }
  return kept + text.slice(cursor);
};

const backtickedNamesOf = (prose: readonly string[]): string[] => [
  ...new Set(
    namesMatching(
      BacktickTokenPattern,
      withoutTagTypes(
        prose.join('\n').replaceAll(FencedBlockPattern, '').replaceAll(InlineLinkPattern, ''),
      ),
    ).filter(token => IdentifierPattern.test(token) && !BuiltInNames.has(token)),
  ),
];

/**
 * Defines the files a {@link SymbolIndex} reads its names from, and the checkout they resolve in.
 */
export interface SymbolIndexOptions {
  readonly root: string;
}

/**
 * Resolves which backticked names in a block's prose name a construct a `{@link}` could point at:
 * a top-level declaration of the block's own file, or a name imported into it.
 */
export class SymbolIndex {
  readonly #declaredByFile = new Map<string, ReadonlySet<string>>();
  readonly #importedByFile = new Map<string, ReadonlySet<string>>();
  readonly #root: string;

  public constructor({ root }: SymbolIndexOptions) {
    this.#root = root;
  }

  public knows(name: string, file: string): boolean {
    return this.#declaredIn(file).has(name) || this.#importedIn(file).has(name);
  }

  public linkableNamesIn(prose: readonly string[], file: string): string[] {
    return backtickedNamesOf(prose).filter(name => this.knows(name, file));
  }

  #declaredIn(file: string): ReadonlySet<string> {
    const cached = this.#declaredByFile.get(file);
    if (cached !== undefined) {
      return cached;
    }
    const declared = new Set(
      topLevelDeclarationsOf(this.#textOf(file), file).map(({ name }) => name),
    );
    this.#declaredByFile.set(file, declared);
    return declared;
  }

  #importedIn(file: string): ReadonlySet<string> {
    const cached = this.#importedByFile.get(file);
    if (cached !== undefined) {
      return cached;
    }
    const imported = new Set(importedNamesOf(this.#textOf(file)));
    this.#importedByFile.set(file, imported);
    return imported;
  }

  #textOf(file: string): string {
    const path = resolve(this.#root, file);
    return existsSync(path) && statSync(path).isFile() ? readFileSync(path, 'utf8') : '';
  }
}
