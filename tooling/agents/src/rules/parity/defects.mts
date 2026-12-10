import { Paths } from '@tooling/monorepo/config/paths';
import type { RuleToolEnforcer } from '@tooling/monorepo/config/rules';
import {
  DeclaredKind,
  LintEnforcerPrefix,
  ReadAttachedPathSets,
  ReviewFocusStem,
  RuleEnforcement,
  RuleEnforcements,
  RuleFrontMatterKey,
  RuleGovernedSubjects,
  RuleToolEnforcers,
} from '@tooling/monorepo/config/rules';
import { WorkspaceId } from '@tooling/monorepo/config/workspaces';
import type {
  DeclaredList,
  DeclaredScalar,
  GlobListKey,
  ILibraryRule,
} from '@tooling/monorepo/model';
import { RuleFrontMatter } from '@tooling/monorepo/model';

import type { Enforcers } from './enforcers.mts';

const ToolEnforcerChoice = `one of ${RuleToolEnforcers.join(', ')}`;

const AppliesWhenLimit = 160;

const SecondSentence = /[.!?]\s+\S/;

const LatinAbbreviation = /\b(?:e\.g|i\.e)\./gi;

const ActionOpening = /^[a-z]+ing\b/i;

export const EnforcerForms = `eslint:<rule-id>, a manifest's script, or ${ToolEnforcerChoice}`;

const scalarDefects = (
  key: string,
  declared: DeclaredScalar,
  allowed: readonly string[],
): string[] => {
  const values = allowed.join(', ');
  switch (declared.kind) {
    case DeclaredKind.Absent:
      return [];
    case DeclaredKind.Scalar:
      return allowed.includes(declared.value)
        ? []
        : [
            `names "${declared.value}" under "${key}", which is not one — the values are ` +
              `${values}`,
          ];
    case DeclaredKind.Unreadable:
      return [
        `declares "${key}" but no value could be read from it — the reader understands one ` +
          `string value drawn from ${values}`,
      ];
  }
};

const pairingDefects = (enforcedBy: DeclaredList, enforcement: DeclaredScalar): string[] => {
  if (
    enforcedBy.kind === DeclaredKind.List &&
    enforcedBy.values.length > 0 &&
    enforcement.kind === DeclaredKind.Absent
  ) {
    return [
      `names its checkers under "enforced-by" but not how much of the rule they decide — declare ` +
        `enforcement as one of ${RuleEnforcements.join(', ')}`,
    ];
  }
  return [];
};

/**
 * Reports whether an enforcer entry names a checker the repository has: an ESLint rule its
 * configuration enables, a script a manifest declares, or one of the tool enforcers.
 */
export const isKnownEnforcer = (entry: string, enforcers: Enforcers): boolean =>
  entry.startsWith(LintEnforcerPrefix)
    ? enforcers.lintRules.has(entry.slice(LintEnforcerPrefix.length))
    : RuleToolEnforcers.includes(entry as RuleToolEnforcer) || enforcers.scripts.has(entry);

interface EnforcerEntry {
  readonly entry: string;
  readonly key: string;
}

const unknownEnforcerDefects = ({ entry, key }: EnforcerEntry, enforcers: Enforcers): string[] => {
  if (isKnownEnforcer(entry, enforcers)) {
    return [];
  }
  if (entry.startsWith(LintEnforcerPrefix)) {
    return [
      `names "${entry}" under "${key}", but no ESLint configuration in the repository ` +
        `enables ${entry.slice(LintEnforcerPrefix.length)} — re-judge the rule's reviewers, ` +
        `then remove the entry`,
    ];
  }
  return [
    `names "${entry}" under "${key}", which no manifest declares as a script — name ` +
      `${EnforcerForms}`,
  ];
};

const enforcedByDefects = (rule: ILibraryRule, enforcers: Enforcers | undefined): string[] => {
  const key = rule.keyNameOf(RuleFrontMatterKey.EnforcedBy);
  switch (rule.frontMatter.declaredEnforcedBy.kind) {
    case DeclaredKind.Absent:
      return [];
    case DeclaredKind.List:
      return enforcers === undefined
        ? []
        : rule.frontMatter.declaredEnforcedBy.values.flatMap(entry =>
            unknownEnforcerDefects({ entry, key }, enforcers),
          );
    case DeclaredKind.Unreadable:
      return [
        `declares "${key}" but no checker could be read from it — the reader needs a ` +
          `list of strings, each ${EnforcerForms}`,
      ];
  }
};

const ReadAttachedPathSetsByStem: ReadonlyMap<string, readonly string[]> = new Map(
  Object.entries(ReadAttachedPathSets),
);

/**
 * Defines which glob lists Claude Code reads on a rule that attaches on read: only `paths`, whose
 * tokens it does not expand, while `anticipates` and `excludePaths` it never reads.
 */
const ReadAttachedGlobLists = {
  [RuleFrontMatterKey.Anticipates]: false,
  [RuleFrontMatterKey.ExcludePaths]: false,
  [RuleFrontMatterKey.Paths]: true,
} as const satisfies Record<GlobListKey, boolean>;

const PathTokensFile = Paths.workspaces[WorkspaceId.ToolingMonorepo]['path-tokens'].path;

const readAttachedPathSetDefects = (rule: ILibraryRule): string[] => {
  const declaredSet = ReadAttachedPathSetsByStem.get(rule.stem);
  if (declaredSet === undefined) {
    return [];
  }
  if (!rule.loadsOnRead) {
    return [
      `${rule.path}: has an entry in ReadAttachedPathSets in ${PathTokensFile} and does not ` +
        'attach on read — remove the entry',
    ];
  }
  const paths = rule.frontMatter.declaredPaths ?? [];
  const held = new Set(paths);
  const expected = new Set(declaredSet.flatMap(RuleFrontMatter.expandGlob));
  return [
    ...[...expected].flatMap(glob =>
      held.has(glob)
        ? []
        : [
            `${rule.path}: attaches on read and its "paths" omit "${glob}", which ` +
              `ReadAttachedPathSets in ${PathTokensFile} holds it to — add the glob`,
          ],
    ),
    ...paths.flatMap(glob =>
      expected.has(glob)
        ? []
        : [
            `${rule.path}: attaches on read and its "paths" list "${glob}", which ` +
              `ReadAttachedPathSets in ${PathTokensFile} does not hold it to — remove the glob`,
          ],
    ),
  ];
};

/**
 * Reports what a rule's glob lists get wrong about path tokens:
 *
 * 1. A token in `paths`, `anticipates` or `excludePaths` that no set declares
 * 2. A token in the `paths` of a rule that attaches on read
 * 3. A list a token declares that the rule spells out, short of what attaching on read excuses
 * 4. A {@link ReadAttachedPathSets} entry on a rule that does not attach on read, or one its
 *    `paths` differ from
 *
 * Claude Code expands nothing in a read-attached rule's `paths`, so such a rule keeps literal
 * globs there. Claude Code reads neither `excludePaths` nor `anticipates`, so a token can stand in
 * either key on any rule, including a read-attached one.
 */
export const pathTokenDefects = (rule: ILibraryRule): string[] => [
  ...rule.frontMatter.pathTokens.unknownTokens.map(
    ({ key, token }) =>
      `${rule.path}: names "<${token}>" in "${rule.keyNameOf(key)}", which ${PathTokensFile} ` +
      'does not ' +
      'declare — name a declared token, or spell the globs out',
  ),
  ...(rule.loadsOnRead
    ? rule.frontMatter.pathTokens.tokenedPaths.map(
        glob =>
          `${rule.path}: attaches on read and names a token in "${glob}", but Claude Code reads ` +
          'the "paths" of a read-attached rule as written and expands nothing — spell the globs ' +
          `out, or drop "read" from "${rule.keyNameOf(RuleFrontMatterKey.Operations)}"`,
      )
    : []),
  ...rule.frontMatter.pathTokens.spelledOutTokens.flatMap(({ glob, key, replaces }) => {
    const listed = replaces.map(replaced => `"${replaced}"`).join(', ');
    if (!rule.loadsOnRead || !ReadAttachedGlobLists[key]) {
      return [
        `${rule.path}: spells out in "${rule.keyNameOf(key)}" a list a token declares — ` +
          `write "${glob}" in ` +
          `place of ${listed}`,
      ];
    }
    return ReadAttachedPathSetsByStem.has(rule.stem)
      ? []
      : [
          `${rule.path}: attaches on read and spells out ${listed} in "paths", which "${glob}" ` +
            `declares — add the rule to ReadAttachedPathSets in ${PathTokensFile}`,
        ];
  }),
  ...readAttachedPathSetDefects(rule),
];

/**
 * Reports every defect in a rule's `content` key: the key on a rule that is not a review lens, a
 * value the reader cannot take patterns out of, an empty list, and each pattern that does not
 * compile as a regular expression.
 *
 * @param {ILibraryRule} rule The rule, whose path opens every defect reported.
 *
 * @returns {string[]} One line per defect, empty where the key is absent or well formed.
 */
export const contentDefects = (rule: ILibraryRule): string[] => {
  const declared = rule.frontMatter.declaredContent;
  const key = rule.keyNameOf(RuleFrontMatterKey.Content);
  if (declared.kind === DeclaredKind.Absent) {
    return [];
  }
  if (!rule.isReviewLens) {
    return [
      `${rule.path}: declares "${key}", which only a review lens under ` +
        `${ReviewFocusStem}/ reads — remove the key, or move the file into the lens directory`,
    ];
  }
  if (declared.kind === DeclaredKind.Unreadable) {
    return [
      `${rule.path}: declares "${key}" but no pattern could be read from ` +
        'it — the reader needs a list of strings, each a regular ' +
        'expression source',
    ];
  }
  if (declared.values.length === 0) {
    return [
      `${rule.path}: declares an empty "${key}", which names no pattern ` +
        'to gate the lens on — name a pattern, or omit the key',
    ];
  }
  return rule.frontMatter.invalidContentPatterns.map(
    ({ reason, source }) =>
      `${rule.path}: names "${source}" under "${key}", which does not ` +
      `compile as a regular expression (${reason}) — fix the pattern, or remove it`,
  );
};

/**
 * Defines what {@link appliesWhenDefects} is told beside the rule.
 */
export interface AppliesWhenDefectsOptions {
  /**
   * Whether the write gate holds a gate on the rule, which a rule with an `applies-when` never
   * reaches.
   */
  readonly hasGate?: boolean;
}

/**
 * Reports every defect in the applies-when a rule declares, flat or nested: a gate it would keep
 * from ever running, and text that is not the one action-led sentence it is for.
 *
 * @param {ILibraryRule} rule The rule, whose path opens every defect reported.
 * @param {AppliesWhenDefectsOptions} [options] Whether a gate stands for the rule.
 *
 * @returns {string[]} One line per defect, empty where the key is absent or well formed.
 */
export const appliesWhenDefects = (
  rule: ILibraryRule,
  { hasGate = false }: AppliesWhenDefectsOptions = {},
): string[] => {
  if (rule.declaredAppliesWhen.kind === DeclaredKind.Absent) {
    return [];
  }
  const key = rule.keyNameOf(RuleFrontMatterKey.AppliesWhen);
  return [
    ...(hasGate
      ? [
          `declares "${key}" and has a gate in gates.mts, which already decides from the ` +
            `text when it holds a write: a rule declaring "${key}" holds nothing, so the gate ` +
            'would never run',
        ]
      : []),
    ...(rule.hasAppliesWhen
      ? []
      : [`declares an empty "${key}", which says nothing about when it applies`]),
    ...(rule.appliesWhen.length > AppliesWhenLimit
      ? [
          `declares "${key}" of ${String(rule.appliesWhen.length)} characters, past the ` +
            `${String(AppliesWhenLimit)} that keep it a line`,
        ]
      : []),
    ...(SecondSentence.test(rule.appliesWhen.replaceAll(LatinAbbreviation, ''))
      ? [`declares "${key}" of more than one sentence, which a line cannot carry`]
      : []),
    ...(rule.hasAppliesWhen && !ActionOpening.test(rule.appliesWhen)
      ? [
          `declares "${key}" that does not open with what the writer is doing, such as ` +
            '"writing", "adding or changing" or "naming", so the gate reads "Applies when: ' +
            '<action>"',
        ]
      : []),
  ].map(defect => `${rule.path}: ${defect}`);
};

/**
 * Defines the checkers {@link reviewJudgmentDefects} holds a rule to.
 */
export interface ReviewJudgmentDefectsOptions {
  /**
   * The checkers an `enforced-by` entry may name, or undefined to leave every entry unverified.
   */
  readonly enforcers?: Enforcers;
}

/**
 * Reports every way a rule's `review` list contradicts the judgment its frontmatter records beside
 * it, and every way that record is malformed.
 *
 * @param {ILibraryRule} rule The rule, whose path opens every defect reported.
 * @param {ReviewJudgmentDefectsOptions} [options] The checkers its entries are verified against.
 *
 * @returns {string[]} One line per defect, each opening with the rule's path.
 */
export const reviewJudgmentDefects = (
  rule: ILibraryRule,
  { enforcers }: ReviewJudgmentDefectsOptions = {},
): string[] =>
  [
    ...scalarDefects(
      rule.keyNameOf(RuleFrontMatterKey.Enforcement),
      rule.enforcement,
      RuleEnforcements,
    ),
    ...scalarDefects(
      rule.keyNameOf(RuleFrontMatterKey.Governs),
      rule.governs,
      RuleGovernedSubjects,
    ),
    ...pairingDefects(rule.frontMatter.declaredEnforcedBy, rule.enforcement),
    ...enforcedByDefects(rule, enforcers),
    ...(!rule.isReviewed && rule.enforcement.value === RuleEnforcement.Diff
      ? [
          'is applied by a model pass over the diff (a "model" entry, or "enforcement: diff" on ' +
            'a local rule), but names no reviewer under ' +
            `"${rule.keyNameOf(RuleFrontMatterKey.Review)}" — name the reviewers that judge it, ` +
            'or enforce it another way',
        ]
      : []),
  ].map(defect => `${rule.path}: ${defect}`);
