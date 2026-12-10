---
description:
  'Query the DOM through Testing Library roles and test ids; never container.querySelector,
  .parentElement, .closest or any other direct node access'
paths:
  - 'apps/**/*.test.*'
  - 'ui/**/*.test.*'
  - 'packages/auth/**/*.test.*'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing.assertions']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/dom-queries.md -->

# DOM Queries

A test reaches an element through a Testing Library query. Walking the DOM by hand is disallowed:
`container.querySelector`, `.parentElement`, `.firstElementChild`, `.children`, `.closest` and
`document.querySelector`, and so is the `container` the render result hands back.

```tsx
// Disallowed: the walk names a position in the tree rather than the thing being asserted, so
// wrapping the label in one more element breaks a test about the label's own treatment.
expect(screen.getByText('Library').parentElement).toHaveClass('sr-only');

// Correct: the column is queried for what it is, and the assertion survives the tree moving.
expect(screen.getByTestId('sidebar-item-text')).toHaveClass('sr-only');
```

- **Never disable `testing-library/no-node-access` or `testing-library/no-container` at a call site;
  the fix is always to reshape the query.**
- **New and modified test code lands with zero reports from either rule.**

`testing-library/no-node-access` and `testing-library/no-container` report both forms at `error`.
Neither is in the disable catalog at `tooling/eslint/src/support/rules/disable-catalog.mjs`, so
neither may be disabled at a call site, and the fix is always to reshape the query. New and modified
test code lands with zero reports from either rule.

## Reach an Element in This Order

- **Take the first rung that reaches the element, never a lower one for convenience.**

1. **Use `getByRole` with its accessible name.** `getByRole('link', { name: 'Library' })`.
2. **Use a landmark or region role for a container.** The roles are `banner` for a `header`,
   `navigation` for a `nav`, `main`, `contentinfo` for a `footer`.
3. **Use `getByTestId` for an element with no role of its own.** Such an element is a decorative
   box, a text column, a styling wrapper.
4. **Render the leaf component directly when the assertion is about that leaf's own output rather
   than its place in a composite.**

```tsx
// Correct: the header is a landmark, so no test id and no walk is needed to reach it.
expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Save' })).toBeVisible();

// Disallowed: the same fact, asserted through the render result's container.
expect(container.querySelector('header button')).toBeInTheDocument();
```

## Scope With `within`, Never With a Walk

- **Scope containment, ordering and "this is inside that" with `within`, never with a walk.**
- **State containment with `toContainElement`, passing two queried elements rather than a walk
  between them.**

Containment, ordering and "this is inside that" are `within` questions: it takes an element a query
already returned and scopes further queries to that subtree. `toContainElement` states the
containment itself, and takes two queried elements rather than a walk between them.

```tsx
// Correct: the banner is scoped, and the query inside it still names a role.
const banner = screen.getByRole('banner');
expect(within(banner).getByRole('button', { name: 'Save' })).toBeInTheDocument();

// Disallowed: `.parentElement` asserts the button's depth in the tree, which is not the claim.
expect(screen.getByRole('button', { name: 'Save' }).parentElement).toHaveClass('ml-auto');
```

## A Test Id Is Passed In, Not Reached For

- **Supply `data-testid` at the render site where the component spreads its remaining props onto its
  root, rather than hunting for the element afterward.**

A component that spreads its remaining props onto its root already accepts `data-testid`, so the
test supplies one at the render site rather than hunting for the element afterward.

```tsx
// Correct: the frame forwards its props, so the test names the element it intends to assert on.
render(
  <RosterFrame data-testid='frame' isInset width={240}>
    <span />
  </RosterFrame>,
);
expect(screen.getByTestId('frame')).toHaveStyle({ width: '240px' });

// Disallowed: the same element, reached afterward through the render result's container.
const { container } = render(
  <RosterFrame isInset width={240}>
    <span />
  </RosterFrame>,
);
expect(container.firstElementChild).toHaveStyle({ width: '240px' });
```

- **Where no prop spread reaches the element, try the alternatives first: render the leaf directly,
  or assert the fact where the component that owns it is already under test.**
- **Adding a prop spread to the source is a source change, weighed on its own merits and made
  deliberately, never a reflex to satisfy a test.**

Where no prop spread reaches the element, adding one to the source is a **source change**, weighed
on its own merits and made deliberately, never a reflex to satisfy a test. The alternatives come
first: render the leaf directly, or assert the fact where the component that owns it is already
under test.

## Reshape the Assertion, Never Weaken It

- **Replace a removed walk with an assertion of the same fact or a stronger one.**
- **Where a fact is genuinely unreachable through any query, say so rather than deleting the case
  quietly.**

Removing a walk never means removing what it proved. The replacement asserts the same fact or a
stronger one.

```tsx
// Disallowed: the walk is gone and so is the assertion, so the test now passes with no wordmark.
render(<PublicHeader />);
expect(screen.getByRole('link', { name: 'Larder home' })).toBeInTheDocument();

// Correct: the same claim, made where the component that owns the wordmark is under test.
render(<BrandWordmark data-testid='wordmark' />);
expect(screen.getByTestId('wordmark')).not.toHaveClass('hidden');
```

Where a fact is genuinely unreachable through any query (an internal element no prop spread reaches,
in a composite whose own suite does not cover it), say so rather than deleting the case quietly.

## Applying the Convention

- **A case a change touches moves onto a query whole, not only the lines it edits.**
