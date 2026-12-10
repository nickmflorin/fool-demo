<!-- Generated from .rule-library/code-quality/testing/dom-queries.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2f8509fe8636 -->

# DOM Queries

A test reaches an element through a Testing Library query. Walking the DOM by hand is disallowed:
`container.querySelector`, `.parentElement`, `.firstElementChild`, `.children`, `.closest` and
`document.querySelector`, and so is the `container` the render result hands back.

`testing-library/no-node-access` and `testing-library/no-container` report both forms at `error`.
Neither is in the disable catalog at `tooling/eslint/src/support/rules/disable-catalog.mjs`, so
neither may be disabled at a call site, and the fix is always to reshape the query. New and modified
test code lands with zero reports from either rule.

- **Never disable `testing-library/no-node-access` or `testing-library/no-container` at a call site; the fix is always to reshape the query.**
- **New and modified test code lands with zero reports from either rule.**

## Reach an Element in This Order
- **Take the first rung that reaches the element, never a lower one for convenience.**
- **Use `getByRole` with its accessible name.**
- **Use a landmark or region role for a container.**
- **Use `getByTestId` for an element with no role of its own.**
- **Render the leaf component directly when the assertion is about that leaf's own output rather than its place in a composite.**

## Scope With `within`, Never With a Walk
- **Scope containment, ordering and "this is inside that" with `within`, never with a walk.**
- **State containment with `toContainElement`, passing two queried elements rather than a walk between them.**

## A Test Id Is Passed In, Not Reached For
- **Supply `data-testid` at the render site where the component spreads its remaining props onto its root, rather than hunting for the element afterward.**
- **Where no prop spread reaches the element, try the alternatives first: render the leaf directly, or assert the fact where the component that owns it is already under test.**
- **Adding a prop spread to the source is a source change, weighed on its own merits and made deliberately, never a reflex to satisfy a test.**

## Reshape the Assertion, Never Weaken It
- **Replace a removed walk with an assertion of the same fact or a stronger one.**
- **Where a fact is genuinely unreachable through any query, say so rather than deleting the case quietly.**

## Applying the Convention
- **A case a change touches moves onto a query whole, not only the lines it edits.**

Full rule: .rule-library/code-quality/testing/dom-queries.md
