import { RuleId } from './generated/rule-ids.mts';

/**
 * Defines the kinds a card bundle is computed for, each a kind of file or, where its pattern
 * selects no file, a kind of work.
 */
export const RuleBundleKind = Object.freeze({
  Prose: 'prose',
  Session: 'session',
  Spec: 'spec',
  Typescript: 'typescript',
} as const);

export type RuleBundleKind = (typeof RuleBundleKind)[keyof typeof RuleBundleKind];

/**
 * Defines the globs that select the files of one kind, the paths the kind leaves out, and the rules
 * it names.
 */
export interface RuleBundleKindPattern {
  readonly excludePaths: readonly string[];
  readonly paths: readonly string[];
  /**
   * The stems of the rules the bundle carries by name, beside those held on every file of the kind.
   */
  readonly stems: readonly RuleId[];
  /**
   * The clause that names the kind's stems in the bundle skill's description, completing "the
   * rules", or null where the kind names no rules.
   */
  readonly stemsClause: null | string;
}

const MeasuredStemsClause = 'its agents are most often held on';

/**
 * Defines the pattern of each bundle kind, matched against the tracked file list, so a kind needs
 * no representative path.
 *
 * The spec kind names the rules that held 40% or more of the measured test-writer runs, and the
 * prose kind names the rules measured prose-writer runs were held on.
 */
export const RuleBundleKindPatterns = Object.freeze({
  [RuleBundleKind.Prose]: {
    excludePaths: [],
    paths: [],
    stems: [
      RuleId.JsdocClasses,
      RuleId.JsdocFile,
      RuleId.JsdocFunctions,
      RuleId.JsdocRecordTypes,
      RuleId.JsdocScript,
      RuleId.JsdocTypes,
      RuleId.JsdocValues,
      RuleId.JsdocContent,
      RuleId.JsdocFormat,
      RuleId.CompleteSentences,
      RuleId.DurableStatements,
      RuleId.ProseStyle,
    ],
    stemsClause: MeasuredStemsClause,
  },
  [RuleBundleKind.Session]: {
    excludePaths: [],
    paths: [],
    stems: [
      RuleId.AgentBehavior,
      RuleId.RulePrecedence,
      RuleId.ToolSelection,
      RuleId.VerificationCommands,
      RuleId.WorktreeIsolation,
    ],
    stemsClause: 'a writer that starts without the session rules needs',
  },
  [RuleBundleKind.Spec]: {
    excludePaths: [],
    paths: ['**/*.test.<typescript>', '**/*.spec.<typescript>'],
    stems: [
      RuleId.AsyncConcurrency,
      RuleId.Collections,
      RuleId.Strings,
      RuleId.AssertionStyle,
      RuleId.SafetyStandards,
      RuleId.SpecPlacement,
      RuleId.SpecStructure,
      RuleId.IndexedAccess,
      RuleId.ObjectMapping,
      RuleId.TypesInterfaces,
      RuleId.UnitTestScope,
    ],
    stemsClause: MeasuredStemsClause,
  },
  [RuleBundleKind.Typescript]: {
    excludePaths: ['<spec-file>'],
    paths: ['**/*.<typescript>'],
    stems: [],
    stemsClause: null,
  },
} as const satisfies Readonly<Record<RuleBundleKind, RuleBundleKindPattern>>);

/**
 * Defines the prefix a card bundle's skill name takes before its kind, as in `rule-cards-spec`.
 */
export const RuleBundleSkillPrefix = 'rule-cards-';
