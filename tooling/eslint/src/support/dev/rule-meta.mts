import { relative, resolve, sep } from 'node:path';

import { builtinRules } from 'eslint/use-at-your-own-risk';
import { z } from 'zod';

import type { Linter } from 'eslint';

/**
 * Defines the `parserOptions` keys that build a TypeScript program.
 *
 * Stripping them leaves a purely syntactic parse, which is what makes a derived pass fast and
 * low-memory; a derivation that retains type-aware rules leaves them in place instead, because
 * those rules throw without a program.
 */
export const TypeAwareParserOptionKeys = [
  'EXPERIMENTAL_useProjectService',
  'project',
  'projectService',
];

/**
 * Defines the trailing entry every derived configuration ends with, switching off
 * unused-disable-directive reporting.
 *
 * A derivation keeps a subset of the source's rules, so a directive suppressing an omitted rule
 * would be reported as unused and, under `--fix`, deleted. Disabling the report is what stops a
 * derived pass removing suppressions the full type-checked lint still relies on.
 */
export const DerivedLinterOptions: Linter.Config = {
  linterOptions: { reportUnusedDisableDirectives: 'off' },
};

/**
 * Defines the two facts a derivation reads off a rule's metadata: whether a fixer exists, and
 * whether the rule throws without a type program.
 *
 * A rule's metadata is whatever its plugin declared (ESLint's own shape, the typescript-eslint
 * extension that adds `requiresTypeChecking`, or nothing at all for a rule no plugin defines), so
 * it is read through a schema that keeps these two members and ignores the rest. That is what lets
 * one reader serve every plugin without a type assertion.
 */
const RuleMetaSchema = z.object({
  docs: z.object({ requiresTypeChecking: z.boolean().optional() }).optional(),
  fixable: z.enum(['code', 'whitespace']).optional(),
});

type RuleMeta = z.infer<typeof RuleMetaSchema>;

const readMeta = (meta: unknown): RuleMeta => RuleMetaSchema.safeParse(meta).data ?? {};

/**
 * Answers whether a fixer can resolve the rule.
 *
 * A rule with no fixer omits ESLint's `fixable` key rather than setting it to `false`, so presence
 * is the only test that means a fixer exists. The `code` and `whitespace` kinds are not told apart
 * here, because the catalog asks only whether a tool resolves the finding at all.
 *
 * @param {unknown} meta The rule's metadata, or undefined for a rule nothing defines.
 */
export const hasFixer = (meta: unknown): boolean => readMeta(meta).fixable !== undefined;

/**
 * Answers whether a rule needs a type program, which is the cost that keeps it out of the automatic
 * tiers.
 */
export const requiresProgram = (meta: unknown): boolean =>
  readMeta(meta).docs?.requiresTypeChecking === true;

/**
 * Builds a map of fully-qualified rule id to metadata for every rule reachable from a flat
 * configuration, combining ESLint's built-in rules with those each registered plugin contributes.
 *
 * The id is assembled from the namespace the plugin is registered under rather than its package
 * name, so a plugin aliased to a different namespace, such as `eslint-plugin-import-x` registered
 * as `import`, resolves to the same id its rules are configured with.
 */
export const collectRuleMeta = (config: readonly Linter.Config[]): Map<string, unknown> => {
  const metaById = new Map<string, unknown>();
  for (const [ruleId, rule] of builtinRules) {
    metaById.set(ruleId, rule.meta);
  }
  for (const entry of config) {
    for (const [pluginName, plugin] of Object.entries(entry.plugins ?? {})) {
      for (const [ruleName, rule] of Object.entries(plugin.rules ?? {})) {
        metaById.set(`${pluginName}/${ruleName}`, rule.meta);
      }
    }
  }
  return metaById;
};

const IsDisablingSeverity = {
  0: true,
  1: false,
  2: false,
  error: false,
  off: true,
  warn: false,
} as const satisfies Record<Linter.RuleSeverity, boolean>;

/**
 * Answers whether a rule entry explicitly disables its rule, in either the bare severity form
 * (`off` or 0) or the array form (`['off', ...options]`).
 *
 * A derivation retains every disabled entry whether or not its rule qualifies for the derived pass,
 * because an `off` entry commonly overrides a rule enabled by an earlier preset entry. Dropping it
 * while the enabling entry survived the filter would make the derived pass fix a rule the real
 * configuration turned off, and the full lint would then reject the output.
 *
 * @param {Linter.RuleEntry | undefined} entry
 *   The configured rule entry to evaluate, undefined where a rules record holds the key with no
 *   entry, which disables nothing.
 */
export const isDisabledEntry = (entry: Linter.RuleEntry | undefined): boolean => {
  const severity = Array.isArray(entry) ? entry[0] : entry;
  return severity !== undefined && IsDisablingSeverity[severity];
};

/**
 * Defines the pair of paths a containment test compares.
 */
interface ContainmentArgs {
  readonly ancestor: string;
  readonly path: string;
}

const isWithin = ({ ancestor, path }: ContainmentArgs): boolean =>
  relative(ancestor, path).split(sep)[0] !== '..';

const coversDirectory = ({ basePath }: Linter.Config, directory: string | undefined): boolean =>
  basePath === undefined ||
  directory === undefined ||
  isWithin({ ancestor: resolve(directory, basePath), path: directory });

const reachesDirectory = ({ basePath }: Linter.Config, directory: string | undefined): boolean =>
  basePath === undefined ||
  directory === undefined ||
  isWithin({ ancestor: resolve(directory, basePath), path: directory }) ||
  isWithin({ ancestor: directory, path: resolve(directory, basePath) });

/**
 * Collects the rules a configuration enables for at least one file in a directory, as a union over
 * its entries.
 *
 * Each entry acts on the result in one of two ways:
 *
 * 1. **Enabling**: the entry adds the rule, unless its `basePath` is wholly outside the directory.
 * 2. **Disabling**: the entry retires the rule only where it declares neither `files` nor `ignores`
 *    and any `basePath` it declares covers the whole directory.
 *
 * @param {readonly Linter.Config[]} config The flat configuration, read in entry order.
 * @param {string} [directory]
 *   The folder holding the configuration, which a relative `basePath` resolves against. Where it is
 *   omitted, every entry counts whatever its `basePath`.
 */
export const enabledRules = (config: readonly Linter.Config[], directory?: string): Set<string> => {
  const enabled = new Set<string>();
  for (const entry of config) {
    if (!reachesDirectory(entry, directory)) {
      continue;
    }
    for (const [ruleId, ruleEntry] of Object.entries(entry.rules ?? {})) {
      if (ruleEntry !== undefined && !isDisabledEntry(ruleEntry)) {
        enabled.add(ruleId);
      } else if (
        entry.files === undefined &&
        entry.ignores === undefined &&
        coversDirectory(entry, directory)
      ) {
        enabled.delete(ruleId);
      }
    }
  }
  return enabled;
};

/**
 * Removes the {@link TypeAwareParserOptionKeys} from a `parserOptions` object, leaving every other
 * option in place. The parser itself is untouched, so TypeScript syntax still parses, without a
 * type-checker program behind it.
 */
export const stripTypeAwareParserOptions = (
  parserOptions: Linter.ParserOptions,
): Linter.ParserOptions =>
  Object.fromEntries(
    Object.entries(parserOptions).filter(([key]) => !TypeAwareParserOptionKeys.includes(key)),
  );

/**
 * Strips the type-aware parser options from a configuration entry, leaving the entry itself where
 * it declares none or the derivation keeps the program.
 */
export const withoutTypeProgram = (
  entry: Linter.Config,
  includeTypeAware: boolean,
): Linter.Config => {
  if (
    entry.languageOptions?.parserOptions === undefined ||
    entry.languageOptions.parserOptions === null ||
    includeTypeAware
  ) {
    return entry;
  }
  return {
    ...entry,
    languageOptions: {
      ...entry.languageOptions,
      parserOptions: stripTypeAwareParserOptions(entry.languageOptions.parserOptions),
    },
  };
};
