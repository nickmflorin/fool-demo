---
description:
  'One spec file per tested unit, it.each tables over repeated cases, test components over render
  helpers'
paths:
  - '<spec-file>'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    'on': ['tests']
    reviewers: ['claude']
    classifications: ['testing.structure']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/testing/spec-structure.md -->

# Spec Structure

## Parameterized Tests

- **Cases exercising the same behavior over varying inputs are ONE parameterized test: `it.each` or
  `test.each`, and `describe.each` when the variation spans setup.**
- **Never write a run of near-identical explicit `it` blocks.** The preference is unconditional:
  where parameterization is possible, it wins.
- **Each row's first tuple element is a human-readable label, interpolated into the title
  (`'degrades %s to a null bound'`), so a failure names the case, not an index.**
- **Type the rows (`it.each<[string, unknown]>([...])`).**
- **A case earns its own `it` block only when it asserts something structurally different (a
  different set of expectations, not just different values) and would otherwise force the table body
  into conditionals.**
- **A table whose body branches on the row is two tests wearing one title.**

## One Spec File Per Tested Thing

- **A spec file covers ONE unit under test.**
- **A module exporting several independent functions (a `util.ts`) gets one hyphen-case spec file
  per function, named after the function and not the module: `subscriptions-differ.spec.ts`,
  `require-stripe-client.spec.ts`, `is-unique-constraint-error.spec.ts`.**
- **Never write a `util.spec.ts` stacking unrelated describes.**
- **A class or component keeps one file named after it: `stripe-checkout.service.spec.ts`,
  `period-bounds-schema.spec.ts`.**
- **Shared fixtures duplicate into the files that need them or move to a fixture module.**
- **A split spec file never imports from another spec file.**

## Test Components Over Render Helpers

- **Where a component under test needs a wrapper (a provider, a required structural parent such as
  the `ul` an `li` needs) or several cases hold the same props constant, declare a TEST COMPONENT
  beside the tests and call `render(...)` directly with JSX in every case.**
- **Never write a custom render-helper function (`renderRow(invoice)`,
  `renderWithProviders(ui, opts)`).**
- **Mock-setup helpers that do not render (`withInvoices(...)` pointing a mocked hook at data) are
  fine: the rule governs rendering only.**

```tsx
// Correct: where a wrapper is needed, the harness is a real component, so each case reads as plain
// JSX.
const TestInvoiceListItem: FC<InvoiceListItemProps> = props => (
  <ul>
    <InvoiceListItem {...props} />
  </ul>
);
render(<TestInvoiceListItem invoice={makeInvoice()} />);

// Disallowed: the harness is a render function, so each case reads through its signature instead.
const renderInvoiceListItem = (props: InvoiceListItemProps): RenderResult =>
  render(
    <ul>
      <InvoiceListItem {...props} />
    </ul>,
  );
renderInvoiceListItem({ invoice: makeInvoice() });
```

```tsx
// Correct: where the props are constant and no wrapper is needed, the test component carries them.
const TestThing: FC = () => <Thing variant='outline' items={FixtureItems} />;
render(<TestThing />);

// Disallowed: the constant props sit behind a helper that grows an option per variation.
const renderThing = (overrides?: Partial<ThingProps>): RenderResult =>
  render(<Thing variant='outline' items={FixtureItems} {...overrides} />);
renderThing();
```

## No Blank Line Before the First Expect

- **Inside a test body, the arrange and act lines and the first `expect` run together, with no blank
  line before the first `expect` block.**

Inside a test body, the arrange and act lines and the first `expect` run together, with no blank
line before the first `expect` block:

```ts
// Correct: the act and its assertion run together.
const bounds = PeriodBoundsSchema.parse({ current_period_start: value });
expect(bounds.startsAt).toBeNull();

// Disallowed: the blank line splits the act from its assertion.
const bounds = PeriodBoundsSchema.parse({ current_period_start: value });

expect(bounds.startsAt).toBeNull();
```
