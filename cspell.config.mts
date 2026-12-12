import fs from 'node:fs';

import { ProjectDictionaries } from '@tooling/cspell/dictionaries';

import type { CSpellUserSettings, OverrideSettings } from '@cspell/cspell-types';

/**
 * Defines the pattern matching text outside Latin and Latin Extended, such as the box-drawing
 * characters and arrows in tree diagrams, which never represents an English typo and which no
 * bundled dictionary covers.
 *
 * Everything from U+0370 up is outside Latin and Latin Extended, so accented es/fr/de text stays
 * checked.
 */
const NonLatinScriptPattern = /[Ͱ-￿]+/g;

/**
 * Defines the patterns matching the value span of every non-English locale key in a copy example,
 * so the `en:` strings are held to real English while the sibling translations are not checked at
 * all.
 *
 * There are three patterns because a translation is written three ways and no single pattern spans
 * all of them. The patterns are scoped to the files shaped this way rather than enabled globally,
 * so an English typo that happens to spell a German word still fails everywhere else.
 */
const NonEnglishLocalePatterns = {
  /**
   * A {@link RegExp} that matches a locale-keyed object, bare or wrapped in a call.
   *
   * Both `de: { body: '...' },` and `de: plural({ ... }),` qualify. A value that opens and closes
   * on the key's line, nesting at most two levels of braces, ends at that line. Otherwise the span
   * closes at the `},` or `}),` line indented as the key is, so an object nested inside the
   * locale's own does not end it early, and the optional call wrapper has to be matched at both
   * ends or the wrapped form is left checked.
   */
  Object:
    /^([ \t]*)(?:de|es|fr|ja|zh):[ \t]*(?:\w+\()?\{(?:(?:[^{}\n]|\{(?:[^{}\n]|\{[^{}\n]*\})*\})*\}\)?,[ \t]*$|[\s\S]*?\n\1\}\)?,)/gm,
  /**
   * A {@link RegExp} that matches a quoted or template value wherever the key sits, inline objects
   * and JSON-shaped copy included, such as `es: 'Tipo'` and `"es": "Tipo"`.
   */
  String:
    /(?<![\w$])["']?(?:de|es|fr|ja|zh)["']?:[ \t]*(?:'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`)/g,
  /**
   * A {@link RegExp} that matches a value wrapped across `+`-concatenated lines.
   *
   * The key sits alone on its line and the span ends at the line closing `',`, which is the one
   * shape neither sibling pattern reaches: there is no brace to close and no value on the key's own
   * line.
   */
  Wrapped: /^[ \t]*(?:de|es|fr|ja|zh):[\s\S]*?['"`],[ \t]*$/gm,
};

const AlwaysIgnored: string[] = [
  '.claude/skills/*/LICENSE',
  '.store/.data.local/**',
  '**/node_modules/**',
  '**/generated/**',
  '**/dist/**',
  '**/build/**',
  '**/coverage/**',
  '**/*.svg',
  'cspell.config.mts',
  '**/package.json',
  'demo/mission-control/recordings/**',
];

/**
 * Merges the formatter's ignore surface into the checker's.
 *
 * CSpell reads .gitignore only when `useGitignore` is set, and has no equivalent for
 * .prettierignore. Two hand-maintained ignore lists over one repository drift within a quarter
 * without anyone noticing, so the formatter's list is read rather than restated.
 */
const withFormatterIgnores = async (patterns: string[]): Promise<string[]> => {
  const file = await fs.promises.readFile('./.prettierignore', 'utf-8');
  return file
    .split('\n')
    .map(line => line.trim())
    .filter(line => line !== '' && !line.startsWith('#'))
    .map(pattern => (pattern.endsWith('/') ? `${pattern}**` : pattern))
    .reduce<string[]>(
      (acc, pattern) => (acc.includes(pattern) ? acc : [...acc, pattern]),
      patterns,
    );
};

/**
 * Defines the documentation pages whose non-English value spans are ignored wholesale, so the `en:`
 * strings are checked against real English alone.
 */
const LocaleKeyedCopyOverride: OverrideSettings = {
  filename: ['docs/**/*.md'],
  ignoreRegExpList: [
    NonEnglishLocalePatterns.Object,
    NonEnglishLocalePatterns.String,
    NonEnglishLocalePatterns.Wrapped,
  ],
};

export default async (): Promise<CSpellUserSettings> => ({
  allowCompoundWords: true,
  dictionaries: [
    ...ProjectDictionaries.map(dictionary => dictionary.name),
    'typescript',
    'node',
    'softwareTerms',
    'bash',
    'css',
    'html',
    'filetypes',
    'fonts',
    'python',
    'go',
    'cpp',
    'powershell',
  ],
  dictionaryDefinitions: [...ProjectDictionaries],
  ignorePaths: await withFormatterIgnores(AlwaysIgnored),
  ignoreRandomStrings: true,
  ignoreRegExpList: ['Urls', NonLatinScriptPattern],
  language: 'en',
  minRandomLength: 20,
  overrides: [LocaleKeyedCopyOverride],
  useGitignore: true,
  version: '0.2',
});
