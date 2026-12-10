<!-- Rule-sync: b17c355ff662 -->

# Spec Structure

This page argues why a spec file covers one unit, why repeated cases become a table, and why a test
harness is a component rather than a helper function.

## Content

A test suite is read in two situations, and both are bad ones: a failure just occurred, or a change
is about to land and someone needs to know what the existing behavior is. Every convention on this
page optimizes for those two readers. A parameterized table shows the covered input space at a
glance; a spec file named for its unit is findable from the failure output alone; a test component
keeps every case's setup readable as plain JSX.

### What Belongs Here

This page sets how spec files are divided and named, when cases are parameterized, how rendering
harnesses are expressed, and where a test body's first `expect` sits.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which assertions to prefer inside a test body**: [Assertion Style](./assertion-style.md)
- **Where spec files sit relative to their source**: [Spec Placement](./spec-placement.md)
- **When the suites may be run**: [Verification Commands](../../workflow/verification-commands.md)

## Parameterized Tests

A run of near-identical `it` blocks hides its own coverage. Five explicit cases exercising the same
behavior over different inputs read as five paragraphs, and the reviewer reconstructs the input
space by diffing them in their head, which is exactly how the missing sixth case goes unnoticed. A
table makes the input space a column:

```typescript
// Correct: the input space is one column, so a missing case shows as a missing row.
it.each<[string, unknown]>([
  ['NaN', NaN],
  ['Infinity', Infinity],
  ['a fractional bound', 1.5],
  ['a negative bound', -1],
])('degrades %s to a null bound', (_, value) => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: value });
  expect(bounds.startsAt).toBeNull();
});
```

```typescript
// Disallowed: the same cases as four explicit blocks, so the input space is read out of bodies.
it('degrades NaN to a null bound', () => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: NaN });
  expect(bounds.startsAt).toBeNull();
});

it('degrades Infinity to a null bound', () => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: Infinity });
  expect(bounds.startsAt).toBeNull();
});

it('degrades a fractional bound to a null bound', () => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: 1.5 });
  expect(bounds.startsAt).toBeNull();
});

it('degrades a negative bound to a null bound', () => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: -1 });
  expect(bounds.startsAt).toBeNull();
});
```

A row is one line, while an explicit case runs five lines or more. Adding a case to a table is a
diff of one line, so coverage grows in exactly the situations where writing a whole new block would
have been skipped. The preference is therefore unconditional: whenever a set of cases exercises the
same behavior over varying inputs, parameterization wins: `it.each` or `test.each`, or
`describe.each` when the variation spans setup.

A row's label is part of the test's contract. Each row's first tuple element is a human-readable
name interpolated into the title, so a failure names the case rather than an index; typing the rows
(`it.each<[string, unknown]>`) keeps the table honest as it grows.

The boundary is structural difference. A case earns its own `it` block only when it asserts
something structurally different (a different set of expectations, not just different values).
Forcing such a case into the table means branching on the row inside the body, and a table whose
body branches is two tests wearing one title: the label claims one behavior, the conditionals admit
there are several.

## One Spec File Per Tested Thing

A spec file named after a module rather than a unit accumulates unrelated describes the way a `util`
module accumulates unrelated functions, and for the same reason: the name imposes no boundary. When
a module exports several independent functions, each function gets its own hyphen-case spec file
named after it:

```text
Correct: findable from the failure output alone.
  subscriptions-differ.spec.ts
  require-stripe-client.spec.ts
  is-unique-constraint-error.spec.ts

Disallowed: three unrelated describes stacked behind one module name.
  util.spec.ts
```

Classes and components keep one file per class, named after it (`stripe-checkout.service.spec.ts`).
Shared fixtures duplicate into the files that need them or move to a fixture module; a split spec
file never imports from another spec file, because a spec that is also a fixture library couples
every suite that borrows from it to that suite's own churn.

## Test Components Over Render Helpers

When a component under test needs a wrapper (a provider, a required structural parent like the `ul`
an `li` needs) or several cases hold the same props constant, the harness is a test component
declared beside the tests, and every case calls `render(...)` directly with JSX:

```tsx
// Correct: the harness is a real component, so each case reads as plain JSX.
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

A custom render helper (`renderRow(invoice)`, `renderWithProviders(ui, opts)`) starts as a
convenience and grows an option per variation, until reading a test means first reading the helper's
signature. The test component avoids that trajectory structurally: it stays in the type system as a
component, so prop errors surface at the JSX call site; it composes at each call site, so a case
adds a prop or child inline instead of widening a shared signature; and it keeps `render` calls
uniform across the suite. Mock-setup helpers that do not render (`withInvoices(...)` pointing a
mocked hook at data) are outside the rule, which governs rendering only.

## No Blank Line Before the First Expect

Inside a test body, the arrange/act lines and the first `expect` run together:

```typescript
// Correct: the act and its assertion run together, as the one motion the test is.
it('degrades NaN to a null bound', () => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: NaN });
  expect(bounds.startsAt).toBeNull();
});

// Disallowed: the blank line splits the act from its assertion at a seam the test does not have.
it('degrades NaN to a null bound', () => {
  const bounds = PeriodBoundsSchema.parse({ current_period_start: NaN });

  expect(bounds.startsAt).toBeNull();
});
```

The blank line implies a seam that is not there: a test this short is one motion, and separating the
act from its assertion invites the body to grow until it needs the separator.

## The Whole Page in One Spec File

A spec file for one schema carries the whole page in miniature. It is named for the schema it
covers, it holds an `it.each` table over every bound the schema degrades, and it gives a standalone
`it` block only to a case whose assertions differ in structure, such as which of two sources takes
precedence:

```typescript
// period-bounds-schema.spec.ts
describe('PeriodBoundsSchema', () => {
  it.each<[string, unknown]>([
    ['NaN', NaN],
    ['a negative bound', -1],
    ['a string bound', '1700000000'],
  ])('degrades %s to a null bound', (_, value) => {
    const bounds = PeriodBoundsSchema.parse({ current_period_start: value });
    expect(bounds.startsAt).toBeNull();
  });

  it('prefers the subscription bound over the first item bound', () => {
    const bounds = PeriodBoundsSchema.parse({
      current_period_start: 1700000000,
      items: { data: [{ current_period_start: 1800000000 }] },
    });
    expect(bounds.startsAt).toStrictEqual(new Date(1700000000 * 1000));
  });
});
```
