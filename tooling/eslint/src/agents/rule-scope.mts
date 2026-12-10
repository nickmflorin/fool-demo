import { z } from 'zod';

import { hasFixer, requiresProgram } from '../support/dev/rule-meta.mts';

/**
 * Defines the three tiers a rule can belong to, in the order they first run. Each value names what
 * qualifies a rule for the tier, and each item says the earliest moment its finding can reach the
 * agent:
 *
 * 1. **edit-safe**: the rule runs on the one file the Edit or Write tool just produced, in the
 *    check runner's PostToolUse pass, and only when the schedule's `after-edit` `eslint` cell is
 *    not `off` (it is `off` by default). Its finding comes back to the agent as feedback on that
 *    tool call while the file is still open, before the next edit into it. Only a guardrail rule
 *    belongs here (one that judges what was written, never what has not been written yet) because a
 *    rule such as `no-unused-vars` would flag the import added now and used in the next edit.
 * 2. **program-free**: the rule first runs when the turn is about to end, over the session's
 *    changed set, in the runner's Stop pass (the `at-stop` `eslint` cell, `fix` by default), and
 *    again over the staged files at a commit. A finding the tier does not rewrite holds the turn:
 *    the agent is handed the list and resolves it before the turn ends. This is the default for
 *    every rule that runs without a type program.
 * 3. **type-aware**: no hook runs the rule. The agent meets its finding only when someone asks for
 *    the lint (`eslint:changed`, `mcp__eslint__lint-files`) or CI does. This is the default for
 *    every rule that needs a type program, because building one is the cost the hooks exist to
 *    avoid.
 *
 * A tier is cumulative: it holds every rule whose own tier is that one or an earlier one, so a rule
 * promoted to `edit-safe` is still in the `program-free` net when the after-edit cell is off.
 */
export const RuleTiers = ['edit-safe', 'program-free', 'type-aware'] as const;

export type RuleTier = (typeof RuleTiers)[number];

/**
 * Defines what a tier does with one rule's finding in the tier that first runs it:
 *
 * 1. **fix**: the finding is rewritten. When the checker's schedule cell is `fix`, the tier
 *    rewrites the file and the agent sees only a line in the hook's output naming the file it
 *    rewrote; the agent never reasons about the rule while writing, and no rule file documents it.
 *    Where the cell is `report` or `warn` the rewrite is withheld and the finding is handed over
 *    like any other.
 * 2. **report**: the finding is left to the agent in this tier. The tier never rewrites it, even
 *    under a `fix` cell, and hands the finding's text to the agent, with the turn held under `fix`
 *    or `report`, as injected context under `warn`. A rule takes this either because it has no
 *    fixer, so the agent is the only thing that can resolve it (`@stylistic/max-len`), or because
 *    its fix is unsafe in this tier: a sorter after an edit moves lines the next edit into the same
 *    file was written against, so it is reported in `edit-safe` and rewritten in `program-free`.
 *
 * A rule posture is a different word from the schedule's posture, which says what a checker does
 * with every finding at a trigger; a rule posture says whether one rule's finding is rewritten or
 * handed over when the checker's posture allows rewriting at all.
 */
export const RulePostures = ['fix', 'report'] as const;

export type RulePosture = (typeof RulePostures)[number];

const RuleIdPattern = /^(?:@?[a-z0-9-]+(?:\/[a-z0-9-]+)*\/)?[a-z0-9-]+$/;

export const RuleScopeEntrySchema = z.object({
  posture: z.enum(RulePostures),
  tier: z.enum(RuleTiers),
});

export type RuleScopeEntry = z.infer<typeof RuleScopeEntrySchema>;

export const RuleScopeSchema = z.record(z.string().regex(RuleIdPattern), RuleScopeEntrySchema);

export type RuleScope = Partial<Record<string, RuleScopeEntry>>;

/**
 * Defines the rules whose tier or posture differs from what their metadata implies.
 *
 * Every rule absent from this map takes {@link derivedScope}. What the map names is the `edit-safe`
 * tier (the guardrail rules that judge what was written rather than what has not been written yet)
 * and the posture each takes there: a sorter reports after an edit and is fixed at `Stop`, because
 * its fix moves lines the next edit into the same file was written against.
 */
export const RuleScopeOverrides: RuleScope = RuleScopeSchema.parse({
  '@stylistic/max-len': { posture: 'report', tier: 'edit-safe' },
  'import-x/order': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-array-includes': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-classes': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-decorators': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-enums': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-export-attributes': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-exports': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-heritage-clauses': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-import-attributes': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-interfaces': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-intersection-types': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-jsx-props': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-named-exports': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-named-imports': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-object-types': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-objects': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-switch-case': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-union-types': { posture: 'report', tier: 'edit-safe' },
  'perfectionist/sort-variable-declarations': { posture: 'report', tier: 'edit-safe' },
  'prettier/prettier': { posture: 'fix', tier: 'edit-safe' },
});

const TierOrder: Record<RuleTier, number> = {
  'edit-safe': 0,
  'program-free': 1,
  'type-aware': 2,
};

/**
 * Derives the scope a rule's metadata implies, which is what every rule the override map does not
 * name takes.
 *
 * @param {unknown} meta The rule's metadata, or undefined for a rule nothing defines.
 *
 * @returns {RuleScopeEntry} The tier the rule belongs to and its posture there.
 */
export const derivedScope = (meta: unknown): RuleScopeEntry => ({
  posture: hasFixer(meta) ? 'fix' : 'report',
  tier: requiresProgram(meta) ? 'type-aware' : 'program-free',
});

/**
 * Resolves a rule's scope: the override where one is named, and the derived scope otherwise.
 *
 * @param {string} ruleId The fully-qualified rule id.
 * @param {unknown} meta The rule's metadata, or undefined for a rule nothing defines.
 *
 * @returns {RuleScopeEntry} The tier the rule belongs to and its posture there.
 */
export const scopeOf = (ruleId: string, meta: unknown): RuleScopeEntry =>
  RuleScopeOverrides[ruleId] ?? derivedScope(meta);

/**
 * Answers whether a rule belongs to a tier.
 *
 * @param {RuleTier} tier The tier being assembled.
 * @param {RuleScopeEntry} scope The rule's scope, as {@link scopeOf} resolves it.
 *
 * @returns {boolean} Whether the rule's own tier is this one or an earlier one.
 */
export const runsAt = (tier: RuleTier, scope: RuleScopeEntry): boolean =>
  TierOrder[scope.tier] <= TierOrder[tier];

/**
 * Resolves the posture a tier takes toward one rule: the override's posture in the tier it names,
 * and the metadata's in every later one.
 *
 * An override that reports a sorter after an edit is saying its fix is unsafe while the file is
 * still being edited, not that it is unwanted; at `Stop` the same rule is fixed as its fixer
 * allows.
 *
 * @param {RuleTier} tier The tier that is running.
 * @param {string} ruleId The fully-qualified rule id.
 * @param {unknown} meta The rule's metadata, or undefined for a rule nothing defines.
 *
 * @returns {RulePosture} Whether the tier rewrites the rule's finding or hands it over.
 */
export const postureAt = (tier: RuleTier, ruleId: string, meta: unknown): RulePosture => {
  const scope = scopeOf(ruleId, meta);
  return scope.tier === tier ? scope.posture : derivedScope(meta).posture;
};
