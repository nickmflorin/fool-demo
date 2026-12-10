/**
 * Publishes the closed disable catalog under its own `./disable-catalog` subpath rather than
 * through the `./rules` barrel.
 *
 * The barrel is the surface a workspace's ESLint config consumes, and no config reads the catalog.
 */

/**
 * Defines the three categories a catalogued rule may carry.
 *
 * The `Never` category is the implicit one of every rule not in the map, and it appears here so
 * consumers can name it without inventing a fourth string.
 */
export const DisableCategory = Object.freeze({
  Limited: 'limited',
  LimitedTestOnly: 'limited-test-only',
  Never: 'never',
});

/**
 * Defines every rule that may ever be disabled by an inline directive, and the category governing
 * where.
 *
 * The page `docs/wiki/practices/code-quality/guardrails/eslint.md` argues the bar a disable must
 * clear and the treatment of each entry, and restates this list.
 *
 * A `bar` of `lenient` marks the one rule whose disable bar sits below the strict no-other-way
 * standard.
 *
 * The entries `camelcase`, `max-lines` and `no-await-in-loop` are catalogued ahead of their
 * enablement. They are not turned on in the shared configuration, so a directive against any of
 * them is dead code that fails as an unused directive. They are here as the sanctioned candidates
 * for when the rules are enabled, not as permission to write a directive now.
 *
 * Each of these rules is catalogued for the narrow case its item names and no other:
 *
 * 1. **`import-x/order`**: the single auto-fixable formatting rule in the catalog, with exactly two
 *    sanctioned justifications. One is an import that must genuinely hold a position the rule
 *    would rewrite. The other is the disable-comment cascade: an `eslint-disable-next-line` on an
 *    import (typically for `no-restricted-imports`) introduces whitespace around the comment
 *    through other ESLint and Prettier rules, which breaks the ordering, so `import-x/order` must
 *    itself be disabled on a subsequent line.
 * 2. **`no-restricted-imports`**: a restriction that ROUTES an import rather than forbidding it. A
 *    workspace bans a shared package's export so that its own wrapper (the module applying the
 *    defaults every surface there is meant to get) becomes the only way in, which is what makes
 *    that wrapper load-bearing instead of optional. The wrapper then has to import the thing the
 *    ban names, so the arrangement produces exactly one directive by construction, in the module
 *    the ban exists to point at. A directive anywhere else is the restriction being defeated
 *    rather than served.
 * 3. **`import-x/no-useless-path-segments`**: a module run by Node directly, importing a
 *    directory's `index` barrel. Node's ESM resolver performs no directory-index resolution, so
 *    `./thing` does not resolve at runtime and `./thing/index.mts` is the only specifier that
 *    does. The rule reports that specifier as a useless segment, and its auto-fix would break the
 *    import, which makes it a genuine false positive about the resolver rather than about the
 *    code. A bundled or transpiled module resolves `./thing` perfectly well and has no claim on
 *    this entry.
 * 4. **`larder/no-process-env`**: the one read of the process environment in a workspace's entry
 *    point, which initializes the workspace's environment with it. A directive anywhere else is a
 *    second read of the environment around its declaration.
 * 5. **`react/hook-use-state`**: a value pinned on a component's first render, held in `useState`
 *    with no setter because the value must never change. The rule reports the missing setter,
 *    which is the point of the pattern, and its own suggestions fall short: a setter would sit
 *    unused, and `useMemo` is a performance hint React may recompute rather than a guarantee that
 *    the value stays pinned.
 * 6. **`larder/no-unknown-downcasting`**: a boundary cast, where one library's export is presented
 *    as another library's type for the same runtime value. The two type packages declare
 *    incompatible types for it, so no schema or guard can verify the difference. The cause is one
 *    site rather than a property of a file class, so the directive sits inline at the cast and is
 *    never a files override, and a second cast added to the same file still reports.
 * 7. **`larder/no-wholesale-module-mocks`**: a spec's `vi.mock` of a module only the unit under
 *    test imports, whose real code must never load, such as an SDK that opens connections on
 *    import. Spreading `importOriginal()` would run that code, so the factory returns the
 *    replacement whole, as `docs/wiki/practices/code-quality/testing/partial-module-mocks.md`
 *    prescribes.
 * 8. **`larder/no-unsafe-api-client-call`**: a spec's blocks that test the deprecated client
 *    methods themselves, which can only be tested by calling them.
 * 9. **`@eslint-react/no-use-context`**: a `useContext` read in a module the sign-in theme compiles
 *    under React 18, which exports no `use`. The directive sits inline at each read and is never a
 *    files override.
 */
export const DisableCatalog = Object.freeze({
  '@eslint-react/no-use-context': Object.freeze({ category: DisableCategory.Limited }),
  '@typescript-eslint/no-require-imports': Object.freeze({ category: DisableCategory.Limited }),
  '@typescript-eslint/no-unnecessary-condition': Object.freeze({
    category: DisableCategory.Limited,
  }),
  '@typescript-eslint/no-unsafe-member-access': Object.freeze({
    category: DisableCategory.LimitedTestOnly,
  }),
  '@typescript-eslint/require-await': Object.freeze({
    category: DisableCategory.LimitedTestOnly,
  }),
  camelcase: Object.freeze({ category: DisableCategory.Limited }),
  'import-x/no-useless-path-segments': Object.freeze({ category: DisableCategory.Limited }),
  'import-x/order': Object.freeze({ category: DisableCategory.Limited }),
  'max-lines': Object.freeze({ category: DisableCategory.Limited }),
  'larder/finite-set-switch-default': Object.freeze({ category: DisableCategory.Limited }),
  'larder/no-finite-set-branching': Object.freeze({ category: DisableCategory.Limited }),
  'larder/no-process-env': Object.freeze({ category: DisableCategory.Limited }),
  'larder/no-unknown-downcasting': Object.freeze({ category: DisableCategory.Limited }),
  'larder/no-unsafe-api-client-call': Object.freeze({
    category: DisableCategory.LimitedTestOnly,
  }),
  'larder/no-wholesale-module-mocks': Object.freeze({
    category: DisableCategory.LimitedTestOnly,
  }),
  'no-await-in-loop': Object.freeze({ category: DisableCategory.Limited }),
  'no-console': Object.freeze({ bar: 'lenient', category: DisableCategory.Limited }),
  'no-restricted-imports': Object.freeze({ category: DisableCategory.Limited }),
  'react-hooks/refs': Object.freeze({ category: DisableCategory.Limited }),
  'react/hook-use-state': Object.freeze({ category: DisableCategory.Limited }),
});

/**
 * Resolves the category governing a rule id.
 *
 * A rule absent from the catalog is `Never` by construction, which is the closed-catalog guarantee.
 *
 * @param {string} ruleId
 *   The fully-qualified ESLint rule id, such as `@typescript-eslint/require-await`.
 *
 * @returns {string} A {@link DisableCategory} value.
 */
export const disableCategoryOf = ruleId =>
  DisableCatalog[ruleId]?.category ?? DisableCategory.Never;
