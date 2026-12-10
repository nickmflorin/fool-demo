import type { RuleHeaderInput, RuleHeaderShape } from './schemas.mts';
import type {
  RuleEnforcement,
  RuleEnforcementEntryType,
  RuleFrontMatterKey,
  RuleGovernedSubject,
  RuleOperation,
} from '../../../config/rules.mts';

/**
 * Defines a rule header derived from a rule's frontmatter, whose enforcement list is always
 * present.
 */
export type DerivedRuleHeader = RuleHeaderInput & {
  readonly enforcement: NonNullable<RuleHeaderInput['enforcement']>;
};

type HeaderEntryOf<Type extends RuleEnforcementEntryType> = Extract<
  RuleHeaderShape['enforcement'][number],
  { readonly type: Type }
>;

type ToolEntry = HeaderEntryOf<typeof RuleEnforcementEntryType.Tool>;

type ReviewEntry = HeaderEntryOf<typeof RuleEnforcementEntryType.Review>;

/**
 * Defines a list-valued flat frontmatter key, whose list the nested form writes under `select`.
 */
export type FlatListKey =
  | typeof RuleFrontMatterKey.Anticipates
  | typeof RuleFrontMatterKey.Content
  | typeof RuleFrontMatterKey.ExcludePaths
  | typeof RuleFrontMatterKey.Scope;

/**
 * Defines the `review` mapping of the flat-key view, as a nested header's review entry fills it.
 */
export type FlatReview = Partial<
  Pick<
    ReviewEntry,
    | typeof RuleFrontMatterKey.GroundedIn
    | typeof RuleFrontMatterKey.On
    | typeof RuleFrontMatterKey.Severity
  >
> &
  Pick<
    ReviewEntry,
    typeof RuleFrontMatterKey.Classifications | typeof RuleFrontMatterKey.Reviewers
  >;

/**
 * Defines the flat frontmatter keys a nested rule header maps onto, as the flat form would declare
 * them.
 */
export type FlatRuleKeys = {
  readonly [RuleFrontMatterKey.Anticipates]?: readonly string[];
  readonly [RuleFrontMatterKey.AppliesWhen]?: string;
  readonly [RuleFrontMatterKey.Audience]?: NonNullable<RuleHeaderShape['binds']['contexts']>;
  readonly [RuleFrontMatterKey.Content]?: readonly string[];
  readonly [RuleFrontMatterKey.DesignUnits]?: NonNullable<
    RuleHeaderShape['select'][typeof RuleFrontMatterKey.DesignUnits]
  >;
  readonly [RuleFrontMatterKey.EnforcedBy]?: ToolEntry['by'];
  readonly [RuleFrontMatterKey.Enforcement]?: ToolEntry['covers'] | typeof RuleEnforcement.Diff;
  readonly [RuleFrontMatterKey.ExcludePaths]?: readonly string[];
  readonly [RuleFrontMatterKey.Governs]?: RuleGovernedSubject;
  readonly [RuleFrontMatterKey.Operations]: readonly RuleOperation[];
  readonly [RuleFrontMatterKey.Review]?: FlatReview;
  readonly [RuleFrontMatterKey.Scope]?: readonly string[];
  readonly [RuleFrontMatterKey.Triggers]?: NonNullable<
    RuleHeaderShape['select'][typeof RuleFrontMatterKey.Triggers]
  >;
};
