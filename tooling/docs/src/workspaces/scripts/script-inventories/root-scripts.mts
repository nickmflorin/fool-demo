import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { Paths } from '@tooling/monorepo/config/paths';
import type { IRepository } from '@tooling/monorepo/model';

import { RootScriptPurposes } from './root-purposes.mts';

/**
 * Defines the page that documents a root script, as the index links it.
 */
export interface DocumentingPage {
  /**
   * The link target, relative to the index page.
   */
  readonly href: string;
  /**
   * The page's title, which is the link text.
   */
  readonly title: string;
}

interface Family {
  readonly matches: RegExp;
  readonly name: string;
}

/**
 * Defines the families the index groups the root scripts into, in the order it lists them.
 *
 * A script belongs to the first family that matches it, and one that matches none belongs to
 * {@link FallbackFamily}.
 */
export const RootScriptFamilies: readonly Family[] = [
  {
    matches: /^(?:dev|build|libs:check|libs:compile(?::fast)?|postinstall|test(?::cov)?)$/,
    name: 'Build, run and test',
  },
  { matches: /^typecheck(?::|$)/, name: 'Type checking' },
  { matches: /^(?:eslint|format|lint|prettier)(?::|$)/, name: 'Lint and format' },
  { matches: /^(?:dictionary|spelling):/, name: 'Spelling' },
  {
    matches: /^(?:docs:|components:check$|symlinks:check$|workspaces:table$)/,
    name: 'Documentation',
  },
  { matches: /^contract:/, name: 'API contract' },
  { matches: /^(?:workspaces|images|ci|generated):/, name: 'Workspace and CI checks' },
  { matches: /^settings:/, name: 'Claude settings' },
  { matches: /^context-budget:/, name: 'Context budget' },
  { matches: /^rules:/, name: 'Rule corpus' },
  { matches: /^(?:agents|jsdoc|move|split|worktrees):/, name: 'Agent tooling' },
  { matches: /^portrait:/, name: 'Repository imports' },
  { matches: /^docker:/, name: 'Docker' },
];

/**
 * Defines the family of a script that no other family claims.
 */
export const FallbackFamily = 'Other';

export const familyOf = (script: string): string =>
  RootScriptFamilies.find(({ matches }) => matches.test(script))?.name ?? FallbackFamily;

const VocabularyModifiers = ['cached', 'changed', 'errors', 'fast', 'format', 'root'];

const VocabularyVerbs: Readonly<Record<string, readonly [check: string, fix: string]>> = {
  eslint: ['Lints with type-aware ESLint', 'Applies the ESLint fixes'],
  format: ['Runs the Prettier and ESLint fixers', 'Runs the Prettier and ESLint fixers'],
  lint: ['Runs the ESLint and Prettier checks', 'Runs the ESLint and Prettier checks'],
  prettier: ['Checks formatting with Prettier', 'Rewrites files with Prettier'],
};

/**
 * Says what a lint or formatting script at the root does, composed from the parts of its name.
 *
 * The parts are a tool (`eslint`, `prettier`, `lint` or `format`) and modifiers that narrow it, so
 * a name the function does not know reads as undefined and fails the check rather than being
 * described wrongly.
 *
 * @param {string} script The script's name.
 *
 * @returns {string | undefined} The sentence, or undefined where a part of the name is unknown.
 */
export const vocabularyPurposeOf = (script: string): string | undefined => {
  const [tool, ...modifiers] = script.split(':');
  const verbs: readonly [string, string] | undefined = Object.hasOwn(VocabularyVerbs, tool)
    ? VocabularyVerbs[tool]
    : undefined;
  if (verbs === undefined || modifiers.some(modifier => !VocabularyModifiers.includes(modifier))) {
    return undefined;
  }
  const verb = modifiers.includes('format') ? verbs[1] : verbs[0];
  const verbPhrase = modifiers.includes('fast') ? `${verb} that need no type program` : verb;
  const scope = modifiers.includes('root')
    ? 'over the files outside every workspace'
    : 'over the whole repository';
  const narrowing = [
    tool === 'prettier' && !modifiers.includes('format') ? 'writing nothing' : '',
    modifiers.includes('changed')
      ? 'limited to the files this branch changed plus the working tree'
      : '',
    modifiers.includes('cached') ? 'through a cache, so a repeat run reads only what changed' : '',
    modifiers.includes('errors') ? 'reporting errors only' : '',
  ].filter(clause => clause !== '');
  return `${[`${verbPhrase} ${scope}`, ...narrowing].join(', ')}.`;
};

/**
 * Says what a root script does: its own entry, or for a lint or formatting script the sentence its
 * name composes.
 *
 * @param {string} script The script's name.
 * @param {Readonly<Record<string, string>>} [purposes] The entries, keyed by script name.
 *
 * @returns {string | undefined} The purpose, or undefined where nothing describes the script.
 */
export const purposeOf = (
  script: string,
  purposes: Readonly<Record<string, string>> = RootScriptPurposes,
): string | undefined =>
  Object.hasOwn(purposes, script) ? purposes[script] : vocabularyPurposeOf(script);

/**
 * Lists where the root manifest and the purposes disagree.
 *
 * @param {readonly string[]} scripts The root manifest's script names.
 * @param {Readonly<Record<string, string>>} [purposes] The entries, keyed by script name.
 *
 * @returns {string[]} One defect per script nothing describes and per entry describing no script.
 */
export const rootScriptDefects = (
  scripts: readonly string[],
  purposes: Readonly<Record<string, string>> = RootScriptPurposes,
): string[] => [
  ...scripts
    .filter(script => purposeOf(script, purposes) === undefined)
    .map(script => `the root script '${script}' has no entry in RootScriptPurposes`),
  ...Object.keys(purposes)
    .filter(script => !scripts.includes(script))
    .map(
      script =>
        `RootScriptPurposes describes '${script}', which the root manifest does not declare`,
    ),
];

const ScriptHeading = /^#{2,3} `([^`]+)`/;

const TableSubject = /^\|\s*`([^`]+)`/;

const titleOf = (text: string): string => /^# (.+)$/m.exec(text)?.at(1) ?? '';

const pageNamesOf = (text: string, pattern: RegExp): string[] =>
  text.split('\n').flatMap(line => {
    const name = pattern.exec(line)?.at(1);
    return name === undefined ? [] : [name];
  });

/**
 * Finds the page that documents each root script.
 *
 * A script is documented where a page of the root scripts module gives it a heading, or where the
 * workspace scripts page gives it a row, so the answer is read off the pages and never asserted.
 *
 * @param {IRepository} repository The checkout the pages are read from.
 * @param {readonly string[]} scripts The root manifest's script names.
 *
 * @returns {Readonly<Record<string, DocumentingPage>>} The page for each documented script.
 */
export const documentingPagesOf = (
  repository: IRepository,
  scripts: readonly string[],
): Readonly<Record<string, DocumentingPage>> => {
  const moduleDirectory = repository.resolve(Paths.docs.references.scripts);
  const structurePage = repository.resolve(Paths.docs.references.monorepo['structure-scripts']);
  const sources = [
    ...readdirSync(moduleDirectory)
      .filter(name => name.endsWith('.md') && name !== 'index.md')
      .toSorted()
      .map(name => ({
        href: `./${name}`,
        path: join(moduleDirectory, name),
        pattern: ScriptHeading,
      })),
    {
      href: relative(moduleDirectory, structurePage),
      path: structurePage,
      pattern: TableSubject,
    },
  ];
  const documented: Record<string, DocumentingPage> = {};
  for (const { href, path, pattern } of sources) {
    const text = readFileSync(path, 'utf8');
    for (const name of pageNamesOf(text, pattern)) {
      if (scripts.includes(name) && !Object.hasOwn(documented, name)) {
        documented[name] = { href, title: titleOf(text) };
      }
    }
  }
  return documented;
};

/**
 * Renders the index of every root script: one row each, grouped by family.
 *
 * @param {readonly string[]} scripts The root manifest's script names.
 * @param {Readonly<Record<string, DocumentingPage>>} documented The page of each documented script.
 * @param {Readonly<Record<string, string>>} [purposes] The entries, keyed by script name.
 *
 * @returns {string} The table, with the script first so the check can key on it.
 */
export const renderRootScriptIndex = (
  scripts: readonly string[],
  documented: Readonly<Record<string, DocumentingPage>>,
  purposes: Readonly<Record<string, string>> = RootScriptPurposes,
): string => {
  const order = [...RootScriptFamilies.map(({ name }) => name), FallbackFamily];
  const rows = scripts
    .toSorted((left, right) => {
      const byFamily = order.indexOf(familyOf(left)) - order.indexOf(familyOf(right));
      return byFamily === 0 ? left.localeCompare(right) : byFamily;
    })
    .map(script => {
      const page = Object.hasOwn(documented, script) ? documented[script] : undefined;
      return [
        `\`${script}\``,
        familyOf(script),
        purposeOf(script, purposes) ?? '',
        page === undefined ? '-' : `[${page.title}](${page.href})`,
      ];
    });
  const line = (cells: readonly string[]): string =>
    `| ${cells.map(cell => cell.replaceAll('|', '\\|')).join(' | ')} |`;
  const headers = ['Script', 'Family', 'What it does', 'Documented in'];
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
};

/**
 * Lists the root scripts no family claims.
 *
 * @param {readonly string[]} scripts The root manifest's script names.
 *
 * @returns {string[]} One defect per script that would be filed under the fallback family.
 */
export const ungroupedScriptDefects = (scripts: readonly string[]): string[] =>
  scripts
    .filter(script => familyOf(script) === FallbackFamily)
    .map(script => `the root script '${script}' belongs to no family in RootScriptFamilies`);
