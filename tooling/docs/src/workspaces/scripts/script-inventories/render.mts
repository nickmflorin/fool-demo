import type { IPackageJsonScripts } from '@tooling/monorepo/model';

const VocabularyScript = /^(?:eslint|format|lint|prettier)(?::|$)/;

const SpellingScript = /^(?:dictionary|spelling):/;

const NonWorkspaceScript = /:root(?::|$)/;

const RowSubject = /^\|\s*`([^`]+)`/;

const HooksHeading = '## The Hooks';

const renderTable = (headers: readonly string[], rows: readonly (readonly string[])[]): string => {
  const line = (cells: readonly string[]): string =>
    `| ${cells.map(cell => cell.replaceAll('|', '\\|')).join(' | ')} |`;
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
};

/**
 * Lists where the purposes disagree with the commands they describe.
 *
 * @param {Readonly<Record<string, string>>} commands The shared commands, keyed by script name.
 * @param {Readonly<Partial<Record<string, string>>>} purposes The purposes, keyed by script name.
 *
 * @returns {string[]} One defect per script missing a purpose and per purpose missing a script.
 */
export const purposeDefects = (
  commands: Readonly<Record<string, string>>,
  purposes: Readonly<Partial<Record<string, string>>>,
): string[] => [
  ...Object.keys(commands)
    .filter(script => !Object.hasOwn(purposes, script))
    .map(script => `the shared script '${script}' has no entry in SharedScriptPurposes`),
  ...Object.keys(purposes)
    .filter(script => !Object.hasOwn(commands, script))
    .map(script => `SharedScriptPurposes describes '${script}', which no shared script declares`),
];

/**
 * Renders the table of the scripts every workspace declares.
 *
 * @param {Readonly<Record<string, string>>} commands The shared commands, keyed by script name.
 * @param {Readonly<Partial<Record<string, string>>>} purposes The purposes, keyed by script name.
 *
 * @returns {string} The table, one row per shared script, with a missing purpose left blank.
 */
export const renderSharedScripts = (
  commands: Readonly<Record<string, string>>,
  purposes: Readonly<Partial<Record<string, string>>>,
): string =>
  renderTable(
    ['Script', 'Definition', 'Purpose'],
    Object.entries(commands).map(([script, command]) => [
      `\`${script}\``,
      `\`${command}\``,
      purposes[script] ?? '',
    ]),
  );

const byName = ([left]: readonly [string, string], [right]: readonly [string, string]): number =>
  left < right ? -1 : 1;

/**
 * Lists the root manifest's scripts of the lint and formatting vocabulary.
 *
 * @param {IPackageJsonScripts} scripts The root manifest's scripts.
 *
 * @returns {string[]} The script names in name order.
 */
export const rootVocabularyScripts = (scripts: IPackageJsonScripts): string[] =>
  scripts.names.filter(script => VocabularyScript.test(script)).toSorted();

/**
 * Lists the root manifest's spelling and dictionary scripts.
 *
 * @param {IPackageJsonScripts} scripts The root manifest's scripts.
 *
 * @returns {string[]} The script names in declaration order.
 */
export const spellingScripts = (scripts: IPackageJsonScripts): string[] =>
  scripts.names.filter(script => SpellingScript.test(script));

/**
 * Renders the table of the root manifest's lint and formatting scripts.
 *
 * @param {IPackageJsonScripts} scripts The root manifest's scripts.
 *
 * @returns {string} The table, one row per script in name order, with the scope each covers.
 */
export const renderRootVocabulary = (scripts: IPackageJsonScripts): string =>
  renderTable(
    ['Script', 'Scope', 'Definition'],
    scripts.entries
      .filter(([script]) => VocabularyScript.test(script))
      .toSorted(byName)
      .map(([script, command]) => [
        `\`${script}\``,
        NonWorkspaceScript.test(script) ? 'non-workspace files' : 'whole repo',
        `\`${command}\``,
      ]),
  );

/**
 * Renders the table of the root manifest's spelling and dictionary scripts.
 *
 * @param {IPackageJsonScripts} scripts The root manifest's scripts.
 *
 * @returns {string} The table, one row per script in declaration order.
 */
export const renderSpellingScripts = (scripts: IPackageJsonScripts): string =>
  renderTable(
    ['Script', 'Definition'],
    scripts.entries
      .filter(([script]) => SpellingScript.test(script))
      .map(([script, command]) => [`\`${script}\``, `\`${command}\``]),
  );

/**
 * Lists where a page's table of git hooks disagrees with the hook files on disk.
 *
 * @param {string} page The page's text.
 * @param {readonly string[]} hooks The names of the hook files under `.husky/`.
 *
 * @returns {string[]} One defect per hook with no row and per row with no hook.
 */
export const hookTableDefects = (page: string, hooks: readonly string[]): string[] => {
  const lines = page.split('\n');
  const start = lines.indexOf(HooksHeading);
  if (start === -1) {
    return [`the page has no '${HooksHeading}' section`];
  }
  const section = lines.slice(start + 1);
  const end = section.findIndex(line => line.startsWith('## '));
  const documented = (end === -1 ? section : section.slice(0, end)).flatMap(line => {
    const subject = RowSubject.exec(line)?.at(1);
    return subject === undefined ? [] : [subject];
  });
  return [
    ...hooks
      .filter(hook => !documented.includes(hook))
      .map(hook => `.husky/${hook} is a hook with no row in the table`),
    ...documented
      .filter(hook => !hooks.includes(hook))
      .map(hook => `the table has a row for '${hook}', which is not a file under .husky/`),
  ];
};
