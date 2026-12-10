import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Paths } from '@tooling/monorepo/config/paths';
import type { SubtypeDefinition } from '@tooling/monorepo/config/workspaces';
import { WorkspaceTaxonomy } from '@tooling/monorepo/config/workspaces';
import { Repository } from '@tooling/monorepo/model';

/**
 * Defines the pages carrying a sub-type table by hand that no other check reads.
 *
 * The rule page and its wiki twin are held cell for cell by `yarn workspaces:table`, so reading
 * them here would report the same drift twice in different words. The reference page states a
 * narrower table (category, folder group and name form), and this is the check that holds it.
 */
const SubtypeTablePages = [Paths.docs.references.monorepo.taxonomy.path];

interface SubtypeRow {
  readonly category: string;
  readonly group: string;
  readonly nameForm: string;
}

const cells = (row: string): string[] =>
  row
    .split('|')
    .slice(1, -1)
    .map(cell => cell.replaceAll('`', '').trim());

/**
 * Reduces a cell to the spelling the sub-type data uses.
 *
 * A table capitalizes a category (`App`, `Package`) where the manifest field is lower-case, and
 * {@link cells} has already dropped the backticks a sub-type key is written in.
 */
const normalize = (cell: string): string => cell.toLowerCase();

/**
 * Collects the body rows of every table on a page whose header names a Sub-type column.
 *
 * A page may carry more than one, because a short table naming what each sub-type is for reads
 * better than one more column on the wide table that says what each settles. Every such table is
 * scanned, and the caller keeps the rows wide enough to answer it.
 *
 * @param {string} markdown The page's contents.
 *
 * @returns {string[][]} Every row's cells, in the order the page states them.
 */
const tableRows = (markdown: string): string[][] => {
  const lines = markdown.split('\n');
  return lines.flatMap((line, index) => {
    if (!/^\|\s*Sub-type\s*\|/.test(line)) {
      return [];
    }
    const body = lines.slice(index + 2);
    const end = body.findIndex(row => !row.startsWith('|'));
    return (end === -1 ? body : body.slice(0, end)).map(cells);
  });
};

const rowsBySubtype = (markdown: string): Map<string, SubtypeRow> =>
  new Map(
    tableRows(markdown).flatMap(row =>
      row.length < 4
        ? []
        : [
            [
              normalize(row[0]),
              { category: normalize(row[1]), group: row[2], nameForm: row[3] },
            ] as const,
          ],
    ),
  );

const groupMatches = (row: SubtypeRow, group: string): boolean =>
  row.group.replace(/\/$/, '') === group;

/**
 * Reports whether a row's name form carries the sub-type's scope.
 *
 * An unscoped form is recognized by carrying no scope rather than by naming itself unscoped, so a
 * table is free to write `<name>` or `<name>, unscoped` and mean the same thing.
 */
const scopeMatches = (row: SubtypeRow, scope: null | string): boolean =>
  scope === null ? !row.nameForm.includes('/') : row.nameForm.includes(`${scope}/`);

/**
 * Lists where one page's sub-type table disagrees with the declared sub-types.
 *
 * @param {string} page The page's repository-relative path, which each defect names.
 * @param {string} markdown The page's contents.
 *
 * @returns {string[]} The defects, empty when the table matches.
 */
export const subtypePageDefects = (page: string, markdown: string): string[] => {
  const rows = rowsBySubtype(markdown);
  if (rows.size === 0) {
    return [`${page}: no sub-type table found — its header row names no Sub-type column`];
  }
  const declaredBySubtype = new Map<string, { group: string; scope: null | string; type: string }>(
    Object.entries<Record<string, SubtypeDefinition>>(WorkspaceTaxonomy).flatMap(
      ([type, subtypes]) =>
        Object.entries(subtypes).map(
          ([subtype, declared]) =>
            [subtype, { group: declared.group, scope: declared.scope, type }] as const,
        ),
    ),
  );
  const unknown = [...rows.keys()].filter(subtype => !declaredBySubtype.has(subtype));
  return [
    ...unknown.map(
      subtype => `${page}: the table has a row for '${subtype}', which is not a declared sub-type`,
    ),
    ...[...declaredBySubtype].flatMap(([subtype, declared]) => {
      const row = rows.get(subtype);
      if (row === undefined) {
        return [`${page}: the table has no row for the '${subtype}' sub-type`];
      }
      return [
        ...(row.category === declared.type
          ? []
          : [
              `${page}: '${subtype}' is of type ${declared.type}, and the table says ` +
                `${row.category}`,
            ]),
        ...(groupMatches(row, declared.group)
          ? []
          : [
              `${page}: '${subtype}' belongs under ${declared.group}/, and the table says ` +
                `${row.group}`,
            ]),
        ...(scopeMatches(row, declared.scope)
          ? []
          : [
              `${page}: '${subtype}' takes the name form ` +
                `${declared.scope === null ? 'unscoped' : `${declared.scope}/<name>`}, and the ` +
                `table says ${row.nameForm}`,
            ]),
      ];
    }),
  ];
};

/**
 * Lists where a hand-written sub-type table disagrees with
 * `tooling/monorepo/src/config/monorepo.mts`.
 *
 * The reference model's sub-type table is written by hand against that module, and nothing else
 * compares that page, so a seventh sub-type, a moved folder group or a changed scope would leave it
 * stating the old answer with every other check passing.
 *
 * @param {string} repoRoot The repository root the pages are read from.
 *
 * @returns {string[]} The defects, empty when every table matches the declared sub-types.
 */
export const subtypeTableDefects = (repoRoot: string = Repository.current().root): string[] =>
  SubtypeTablePages.flatMap(page =>
    subtypePageDefects(page, readFileSync(join(repoRoot, page), 'utf8')),
  );
