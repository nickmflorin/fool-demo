/**
 * Derives a format-only ESLint configuration from a real one by keeping only the rules a fixer can
 * resolve and stripping the parser options that build a TypeScript program.
 *
 * A full type-aware lint is comprehensive but not instant, and building type programs is what
 * dominates its runtime: running the fixer across a large or generated changeset can take minutes
 * or exhaust the heap. Deriving the fast path rather than maintaining one beside it is what makes
 * it trustworthy, because it cannot drift from the configuration it projects.
 *
 * It is intended for rapid mechanical cleanup after an agent has just written many files. It never
 * substitutes for the full lint anywhere that verifies, whether in the hooks' final say or in CI.
 *
 * Usage
 * -----
 * 1. Add 'eslint.config.format.mjs' to the workspace, importing {@link toFormatOnlyConfig} and the
 *    workspace's own configuration, and default-export the derived result.
 * 2. Add a script running ESLint against it, routed through the package's `eslint-progress` bin
 *    so each file prints as it is formatted.
 *
 * @example
 * ```js
 * import { toFormatOnlyConfig } from '@tooling/eslint/dev';
 *
 * import config from './eslint.config.mjs';
 *
 * export default toFormatOnlyConfig(config, {
 *   includeTypeAware: process.env.ESLINT_FORMAT_TYPE_AWARE === '1',
 * });
 * ```
 */
import {
  collectRuleMeta,
  DerivedLinterOptions,
  hasFixer,
  isDisabledEntry,
  requiresProgram,
  withoutTypeProgram,
} from './rule-meta.mts';

/**
 * An auto-fixable type-aware rule is excluded by default because it throws when run without a
 * program, while a fixable syntactic one works off the AST alone.
 *
 * @param {unknown} meta The metadata to evaluate, as the plugin that defines the rule declares it.
 * @param {boolean} includeTypeAware
 *   Whether auto-fixable rules that require type information also qualify.
 *
 * @returns {boolean} Whether the rule is retained.
 */
const isFormattingRule = (meta, includeTypeAware) =>
  hasFixer(meta) && (includeTypeAware || !requiresProgram(meta));

/**
 * Derives a format-only configuration from a full one, keeping only the rules a fixer can resolve
 * and removing the parser options that would build a type program.
 *
 * A rule deliberately switched off in the source stays off: entries that disable their rule are
 * retained outright (see {@link isDisabledEntry}), so an override that turns off a preset-enabled
 * rule keeps doing so in the derived configuration rather than being filtered away with the
 * non-fixable rules.
 *
 * The derived configuration is fully type-free by default, which is what makes the pass fast and
 * low-memory. Setting `includeTypeAware` retains the auto-fixable type-aware rules and the
 * type-aware parser options they need, trading speed for a more complete fix pass; non-fixable
 * rules remain excluded either way.
 *
 * Never use it in CI or any other verifying surface.
 *
 * @param {import('eslint').Linter.Config[]} config The configuration to derive from.
 * @param {{ includeTypeAware?: boolean }} [options]
 *   Options controlling the derivation: `includeTypeAware` retains the auto-fixable type-aware
 *   rules and defaults to `false`.
 *
 * @returns {import('eslint').Linter.Config[]} The derived format-only configuration.
 */
export const toFormatOnlyConfig = (config, { includeTypeAware = false } = {}) => {
  const metaById = collectRuleMeta(config.filter(entry => entry && typeof entry === 'object'));
  const derived = config.map(entry => {
    if (!entry || typeof entry !== 'object') {
      return entry;
    }
    return {
      ...withoutTypeProgram(entry, includeTypeAware),
      ...(entry.rules
        ? {
            rules: Object.fromEntries(
              Object.entries(entry.rules).filter(
                ([ruleId, ruleEntry]) =>
                  isDisabledEntry(ruleEntry) ||
                  isFormattingRule(metaById.get(ruleId), includeTypeAware),
              ),
            ),
          }
        : {}),
    };
  });
  return [...derived, DerivedLinterOptions];
};
