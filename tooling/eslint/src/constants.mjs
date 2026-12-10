/**
 * Defines the single sanctioned warn-level severity, for grandfathering a rule a workspace
 * measurably violates in ways no fixer can resolve, so the rule can be adopted now and the
 * violations burned down over time.
 *
 * The severity appears in **workspace configs only, never in the shared modules**. Everything in
 * '@tooling/eslint' is at error: a shared-level warning would make every workspace, every future
 * one included, inherit a softened rule to pay for violations that live in only some of them, and
 * the migration would grow with the repository instead of shrinking. A workspace earns the constant
 * for a rule only when, after the auto-fix pass, that workspace still violates it (measured, not
 * assumed) and only for rules no fixer resolves.
 *
 * The severity is a named constant rather than a bare 'warn' for two reasons: the intent is legible
 * where the rule sits, and the entire migration surface is greppable in one query. A bare 'warn'
 * anywhere in any config is a policy violation by definition. A rule either deserves 'error', or it
 * deserves this constant plus a comment recording what remains, or it deserves to be off.
 *
 * Every use is temporary. A rule that sits here indefinitely is a failed adoption rather than a
 * steady state, and each one returns to 'error' as its workspace's violation count reaches zero.
 */
export const GrandfatherRuleSeverity = 'warn';

/* The toolchain re-exports these from @tooling/monorepo so a product workspace's lint config, which
   takes only the toolchain, reads the one declaration. */
export { InternalScopes, RootConfigTypeSurfaces } from '@tooling/monorepo/config/scopes';

/**
 * Defines the contract enums of sets the api does not send, which the contract declares by hand.
 *
 * They classify what a client observes when a read fails and the codes Apollo Server attaches to
 * an error, so the api cannot be their home.
 *
 * @type {readonly string[]}
 */
export const ContractOwnedEnums = ['ApiErrorType', 'GqlErrorCode'];

/**
 * Defines the toolchain: the tooling packages a tool reads while developing, which any workspace
 * may take from its config files whether or not the toolchain package lists it as a dependent.
 *
 * @see docs/wiki/practices/monorepo/dependencies/tooling-layers.md
 *
 * @type {readonly string[]}
 */
export const ToolchainPackages = [
  '@tooling/cspell',
  '@tooling/eslint',
  '@tooling/prettier',
  '@tooling/testing',
  '@tooling/tsconfig',
];

/**
 * Defines the workspaces a config file outside every workspace may import, and the only ones the
 * root manifest may declare: the toolchain, the commit rules `commitlint.config.mjs` reads from
 * `@tooling/github`, and the taxonomy `yarn.config.cjs` reads from `@tooling/monorepo`.
 *
 * Each of those tools looks for its config at the repository root, which is why the two packages
 * beyond the toolchain are admitted there and nowhere else.
 *
 * @see docs/wiki/practices/monorepo/dependencies/tooling-layers.md
 *
 * @type {readonly string[]}
 */
export const RootConfigPackages = [...ToolchainPackages, '@tooling/github', '@tooling/monorepo'];

/**
 * Defines the tooling packages a product workspace's scripts and tests may import: the test
 * helpers, and nothing a product's own sources may reach.
 *
 * @see docs/wiki/practices/monorepo/dependencies/tooling-layers.md
 *
 * @type {readonly string[]}
 */
export const ProductScriptPackages = ['@tooling/testing'];

/**
 * Defines the product packages a tooling package may depend on: the Node library that product
 * scripts and tooling share.
 *
 * Node runs its sources directly, so depending on it puts no build ahead of a hook or a tooling
 * script, which a compiled product package would.
 *
 * @see docs/wiki/practices/monorepo/dependencies/tooling-layers.md
 *
 * @type {readonly string[]}
 */
export const ToolingProductPackages = ['@larder/node-lib'];

/**
 * Defines the paths that carry the local marker: a file or a directory above it whose name holds
 * the `.local.` segment or ends in `.local`, or a directory named `local`.
 *
 * These match the marker alone, and a tracked file carrying it matches too; whether git ignores the
 * file is asked where the match is acted on.
 *
 * @type {readonly string[]}
 */
export const LocalFilePatterns = [
  '**/*.local.*',
  '**/*.local',
  '**/*.local.*/**',
  '**/*.local/**',
  '**/local/**',
  '**/.local/**',
];

/**
 * Defines a regex pattern that should be used to determine whether or not a violation of ESLint's
 * "@stylistic/max-len" rule should be ignored.
 *
 * This pattern is defined to ignore certain cases where long lines are common and often
 * unavoidable, such as import statements. It is also used to try to catch situations where
 * "prettier" will automatically put the content on a single line, even though it exceeds both the
 * 'printWidth' defined in the Prettier configuration and the 'max-len' defined in this ESLint
 * rule - which would otherwise cause a collision between "prettier"'s formatting and ESLint's
 * stylistic rules.
 *
 * The pattern ignores six kinds of lines:
 *
 * 1. **Imports and exports** — a single-line import or export statement whose file or module path
 *    is long enough to push the line past the limit, including the closing
 *    '} from 'some-really-long-path';' line of a multi-line import or export whose named exports
 *    each sit on their own line. Any other line that includes the word 'from' (such as a long
 *    string) but is not actually an import or export statement is still flagged.
 * 2. **Dynamic imports** — lines using the 'import()' syntax.
 * 3. **Classes with 'implements' clauses** — which commonly appear on class definitions
 *    implementing interfaces with generic types.
 * 4. **Classes and interfaces with 'extends' clauses** — which commonly appear on class definitions
 *    extending base classes with generic types, and on interfaces extending other interfaces with
 *    generic types.
 * 5. **Paths** — anything that looks like a path to a package, file or module.
 * 6. **JSX text ending in the '{' '}' separator** — and only when everything before that separator
 *    is itself within the limit.
 *
 * The sixth is the one whose bound carries the reasoning. "prettier" emits the separator when it
 * breaks a line before an inline element, to preserve a space that JSX would otherwise trim - and
 * it does not count those five characters against its own 'printWidth'. The result is a line
 * "prettier" considers correctly wrapped, will re-wrap identically if it is hand-split, and which
 * 'max-len' reads as five characters too long. The length bound is what keeps this narrow: a line
 * that would still be over the limit without the separator is genuinely too long and is still
 * reported.
 *
 * @see https://eslint.style/rules/max-len
 */
export const IgnoreMaxLengthRegexPattern =
  '^\\s*(import|export|\\}).*\\sfrom\\s.+;\\s*$|import\\(.+' +
  '|class\\s.+implements\\s.+|class\\s.+extends\\s.+' +
  "|interface\\s.+extends\\s.+|\\s*[a-zA-Z0-9\\/\\-'@,]+\\/[a-zA-Z0-9\\/\\-'@,]+$" +
  "|^.{0,100}\\{' '\\}$";
