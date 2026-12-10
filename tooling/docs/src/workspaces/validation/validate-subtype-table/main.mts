import { runValidator } from '@tooling/lib/validator';
import { RuleId } from '@tooling/monorepo/config/rules';
import type { SubtypeDefinition, WorkspaceType } from '@tooling/monorepo/config/workspaces';
import { WorkspaceTaxonomy, WorkspaceTypes } from '@tooling/monorepo/config/workspaces';
import type { IRepository, IRuleFile } from '@tooling/monorepo/model';
import { Repository } from '@tooling/monorepo/model';
import { nameFormOf } from '@tooling/monorepo/workspaces';

const tabulatingPagesOf = (
  repository: IRepository,
): readonly { readonly file: IRuleFile; readonly path: string }[] => {
  const rule = repository.rule(RuleId.Taxonomy);
  return [
    { file: rule, path: rule.path },
    { file: rule.wikiFile, path: rule.wikiPath },
  ];
};

const Columns = [
  'Sub-type',
  'Type',
  'Folder group',
  'Name form',
  'Delivery',
  'Sources root',
  'Producing task',
  '`exports`',
  'Test env',
];

const listCell = (values: readonly string[], joiner: string): string =>
  values.length === 0 ? '-' : values.map(value => `\`${value}\``).join(` ${joiner} `);

const rowFor = (type: WorkspaceType, subtype: string, definition: SubtypeDefinition): string[] => [
  `\`${subtype}\``,
  type === 'app' ? 'App' : 'Package',
  `\`${definition.group}/\``,
  `\`${nameFormOf(definition)}\``,
  listCell(definition.deliveryModels, 'or'),
  listCell(definition.sourceRoots, 'or'),
  listCell(definition.producingTasks, 'or'),
  listCell(definition.exportsRoots, 'or'),
  definition.testEnvironment === null ? '-' : `\`${definition.testEnvironment}\``,
];

const rows = (): string[][] =>
  WorkspaceTypes.flatMap(type =>
    Object.entries<SubtypeDefinition>(WorkspaceTaxonomy[type]).map(([subtype, definition]) =>
      rowFor(type, subtype, definition),
    ),
  );

/**
 * Renders the whole table as GitHub-flavored markdown, unaligned.
 *
 * Prettier aligns a markdown table's pipes when it formats the page, so what a page carries is this
 * table padded.
 *
 * @returns {string} The header, the separator and one row per sub-type, newline-joined.
 */
export const renderTable = (): string =>
  [
    `| ${Columns.join(' | ')} |`,
    `| ${Columns.map(() => '---').join(' | ')} |`,
    ...rows().map(cells => `| ${cells.join(' | ')} |`),
  ].join('\n');

const cellsOf = (line: string): string[] =>
  line
    .replace(/^\||\|$/g, '')
    .split('|')
    .map(cell => cell.trim());

/**
 * Reads the rows a page carries for the sub-types, keyed by the sub-type each names.
 *
 * A page is free to carry other tables about the same sub-types, because a short one naming what
 * each is for reads better than a ninth column. A row is therefore selected by naming a sub-type
 * **and** having this table's width, rather than by the table's position on the page.
 */
const tabulatedIn = (text: string): Map<string, string[]> => {
  const wanted = new Set(rows().map(cells => cells[0]));
  const found = new Map<string, string[]>();
  for (const line of text.split('\n')) {
    if (!line.trimStart().startsWith('|')) {
      continue;
    }
    const cells = cellsOf(line);
    const key = cells.at(0);
    if (
      key !== undefined &&
      wanted.has(key) &&
      cells.length === Columns.length &&
      !found.has(key)
    ) {
      found.set(key, cells);
    }
  }
  return found;
};

/**
 * Checks every tabulating page against the declaration.
 *
 * @returns {{ errors: string[] }} What each page gets wrong, in the order the pages are listed.
 */
export const validate = (repository: IRepository = Repository.current()): { errors: string[] } => ({
  errors: tabulatingPagesOf(repository).flatMap(page => {
    const found = tabulatedIn(page.file.raw);
    return rows().flatMap(expected => {
      /* istanbul ignore next -- every rendered row opens with its sub-type, so the fallback is
         unreachable; it is written because the index access is typed as possibly absent. */
      const key = expected[0] ?? '';
      const actual = found.get(key);
      if (actual === undefined) {
        return [`${page.path}: tabulates no row for ${key}`];
      }
      return actual.join(' | ') === expected.join(' | ')
        ? []
        : [
            `${page.path}: the ${key} row is "${actual.join(' | ')}", and should be ` +
              `"${expected.join(' | ')}"`,
          ];
    });
  }),
});

/* istanbul ignore next -- the CLI shell: it validates the real repository and sets the process's
   exit code, and what it reports is `validate` above and `runValidator`, each covered directly.
   Remove this when the shell grows logic of its own rather than reporting what is tested. */
export const main = (): void => {
  process.exitCode = runValidator({
    errors: validate().errors,
    success: `every sub-type table matches the declaration (${rows().length} rows)`,
    summary: count =>
      `\nThe table the declaration produces:\n\n${renderTable()}\n\n${count} sub-type table ` +
      `error(s). The declaration is tooling/monorepo/src/config/monorepo.mts.`,
  });
};
