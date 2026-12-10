import { existsSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';

import type { IRepository } from '../model/index.mts';

import { Paths } from '../config/paths.mts';
import { WorkspaceId } from '../config/workspaces.mts';
import { DuplicateIdKeyError } from '../errors/index.mts';

interface IdEntry {
  readonly key: string;
  readonly value: string;
}

interface IdModule {
  readonly description: readonly string[];
  readonly entries: readonly IdEntry[];
  readonly name: string;
  readonly typeDescription: string;
}

const PrintWidth = 100;

const RuleIdModule = {
  description: [
    ' * Defines the identifier of every committed rule in the library, each the stem of its file.',
    ' *',
    ' * The module is generated from the rule library on disk by the monorepo workspace and held ' +
      'to it by',
    ' * `yarn rules:check`, so a rule added or renamed there is a compile error at every ' +
      'identifier',
    ' * written by hand until it is regenerated.',
    ' *',
    ' * A key is the shortest trailing part of the stem that no other rule shares, unless the ' +
      'override',
    ' * table in `rules.mts` names one.',
  ],
  name: 'RuleId',
  typeDescription: 'Defines one committed rule in the library.',
} as const;

const SkillIdModule = {
  description: [
    ' * Defines the identifier of every committed skill on disk, each the name of its folder.',
    ' *',
    ' * The module is generated from the skill folders on disk by the monorepo workspace and ' +
      'held to them',
    ' * by `yarn workspaces:check`, so a skill added or renamed there is a compile error at every',
    ' * identifier written by hand until it is regenerated.',
  ],
  name: 'SkillId',
  typeDescription: 'Defines one committed skill on disk.',
} as const;

const AgentIdModule = {
  description: [
    ' * Defines the identifier of every committed agent definition on disk, each the name of its ' +
      'file',
    ' * without the extension.',
    ' *',
    ' * The module is generated from the agent definitions on disk by the monorepo workspace and ' +
      'held to',
    ' * them by `yarn workspaces:check`, so an agent added or renamed there is a compile error ' +
      'at every',
    ' * identifier written by hand until it is regenerated.',
  ],
  name: 'AgentId',
  typeDescription: 'Defines one committed agent definition on disk.',
} as const;

const pascalOf = (segments: readonly string[]): string =>
  segments
    .flatMap(segment => segment.split('-'))
    .map(word => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join('');

const suffixKeyAt = (stem: string, count: number): string =>
  pascalOf(stem.split('/').slice(-count));

const tallyOf = (keys: readonly string[]): Map<string, number> =>
  keys.reduce((tally, key) => tally.set(key, (tally.get(key) ?? 0) + 1), new Map<string, number>());

const distinctKeys = (entries: readonly IdEntry[]): readonly IdEntry[] => {
  const valuesByKey = entries.reduce(
    (byKey, entry) => byKey.set(entry.key, [...(byKey.get(entry.key) ?? []), entry.value]),
    new Map<string, string[]>(),
  );

  const shared = Array.from(valuesByKey, ([key, values]) => ({ key, values })).find(
    ({ values }) => values.length > 1,
  );

  if (shared !== undefined) {
    throw new DuplicateIdKeyError({ key: shared.key, values: shared.values });
  }
  return entries;
};

const entryLinesOf = ({ key, value }: IdEntry): string[] => {
  const line = `  ${key}: '${value}',`;
  return line.length > PrintWidth ? [`  ${key}:`, `    '${value}',`] : [line];
};

const renderIds = ({ description, entries, name, typeDescription }: IdModule): string =>
  [
    '/**',
    ...description,
    ' */',
    `export const ${name} = Object.freeze({`,
    ...entries
      .toSorted((first, second) => first.key.localeCompare(second.key, 'en'))
      .flatMap(entryLinesOf),
    '} as const);',
    '',
    '/**',
    ` * ${typeDescription}`,
    ' */',
    `export type ${name} = (typeof ${name})[keyof typeof ${name}];`,
    '',
  ].join('\n');

const entriesOfNames = (names: readonly string[]): readonly IdEntry[] =>
  distinctKeys(names.map(name => ({ key: pascalOf([name]), value: name })));

/**
 * Lists the stem of every committed rule the library holds on disk, whether or not git tracks it
 * yet.
 *
 * A scaffolded rule needs its identifier before it is staged, because a gate entry for it cannot be
 * written until the identifier exists, and staging the rule with an intent-to-add entry breaks the
 * pre-commit hook's stash.
 */
export const committedRuleStems = (repository: Pick<IRepository, 'committedRules'>): string[] =>
  repository.committedRules.map(rule => rule.stem);

/**
 * Lists the name of every committed skill under `.claude/skills/` on disk, whether or not git
 * tracks it yet, and leaves out each skill that is one machine's own.
 *
 * A newly scaffolded skill needs its identifier before it is staged, and staging it with an
 * intent-to-add entry breaks the pre-commit hook's stash. A machine's own skill is left out so the
 * identifier module names committed skills alone.
 */
export const skillNames = (repository: Pick<IRepository, 'committedSkills'>): string[] =>
  repository.committedSkills.map(skill => skill.name);

/**
 * Lists every committed agent definition under `.claude/agents/` on disk by its file stem rather
 * than its frontmatter name, whether or not git tracks it yet, and leaves out each one that is a
 * machine's own.
 *
 * @see {@link skillNames} for why the listing is read from disk.
 */
export const agentNames = (repository: Pick<IRepository, 'committedAgents'>): string[] =>
  repository.committedAgents.map(agent => posix.basename(agent.path, '.md'));

/**
 * Maps each rule stem to the key its identifier takes.
 *
 * @param {readonly string[]} stems The stem of every committed rule, relative to the rule library.
 * @param {Partial<Record<string, string>>} overrides The key a stem takes in place of its suffix.
 *
 * @throws {DuplicateIdKeyError} If two stems end with the same key once the overrides apply.
 *
 * @returns {Map<string, string>} The key of each stem.
 */
export const ruleIdKeyOf = (
  stems: readonly string[],
  overrides: Partial<Record<string, string>>,
): Map<string, string> => {
  const deepest = Math.max(0, ...stems.map(stem => stem.split('/').length));

  const levels = Array.from({ length: deepest }, (_, index) => index + 1).map(count => ({
    count,
    tally: tallyOf(stems.map(stem => suffixKeyAt(stem, count))),
  }));

  const suffixOf = (stem: string): string =>
    levels
      .map(({ count, tally }) => ({ key: suffixKeyAt(stem, count), tally }))
      .find(({ key, tally }) => tally.get(key) === 1)?.key ?? suffixKeyAt(stem, deepest);
  return new Map(
    distinctKeys(stems.map(stem => ({ key: overrides[stem] ?? suffixOf(stem), value: stem }))).map(
      entry => [entry.value, entry.key],
    ),
  );
};

/**
 * Renders the module that declares `RuleId`, in the layout Prettier gives it, so the text a check
 * compares is the text a formatted checkout holds.
 */
export const renderRuleIds = (
  stems: readonly string[],
  overrides: Partial<Record<string, string>>,
): string =>
  renderIds({
    ...RuleIdModule,
    entries: Array.from(ruleIdKeyOf(stems, overrides), ([stem, key]) => ({ key, value: stem })),
  });

/**
 * Renders the module that declares `SkillId`, in the layout Prettier gives it.
 */
export const renderSkillIds = (names: readonly string[]): string =>
  renderIds({ ...SkillIdModule, entries: entriesOfNames(names) });

/**
 * Renders the module that declares `AgentId`, in the layout Prettier gives it.
 */
export const renderAgentIds = (names: readonly string[]): string =>
  renderIds({ ...AgentIdModule, entries: entriesOfNames(names) });

/**
 * Defines where each generated identifier module sits, relative to the monorepo workspace.
 */
export const IdModulePaths = Object.freeze({
  agent: 'src/config/generated/agent-ids.mts',
  rule: 'src/config/generated/rule-ids.mts',
  skill: 'src/config/generated/skill-ids.mts',
} as const);

/**
 * Defines one generated identifier module a check holds to the files on disk.
 */
export interface IdModuleCheck {
  /**
   * The name of the identifier the module declares.
   */
  readonly name: string;
  /**
   * The location of the module, one of {@link IdModulePaths}.
   */
  readonly path: string;
  /**
   * The renderer of the text the module holds where it matches the files on disk.
   */
  readonly render: () => string;
  /**
   * The kind of thing the identifiers name, in the plural.
   */
  readonly subject: string;
}

/**
 * Lists the ways a generated identifier module differs from the text its files on disk render: it
 * is absent, it holds other text, or two identifiers would take one key.
 */
export const idModuleErrors = (
  repository: Pick<IRepository, 'resolve'>,
  { name, path, render, subject }: IdModuleCheck,
): string[] => {
  const file = repository.resolve(Paths.workspaces[WorkspaceId.ToolingMonorepo].join(path));
  let rendered: string;
  try {
    rendered = render();
  } catch (error) {
    if (error instanceof DuplicateIdKeyError) {
      return [`${path}: ${error.message}`];
    }
    throw error;
  }
  return existsSync(file) && readFileSync(file, 'utf8') === rendered
    ? []
    : [
        `${path}: ${name} differs from the ${subject} on disk; regenerate it with \`yarn ` +
          'workspace @tooling/monorepo claude:ids`',
      ];
};
