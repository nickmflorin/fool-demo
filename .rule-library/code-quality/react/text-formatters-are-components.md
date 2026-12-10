---
description:
  'A function or constant map whose every consumer renders its result into JSX is a component that
  takes the domain value and formats it itself, never a util'
paths:
  - '**/app/lib/**/*.ts'
  - '**/app/features/**/util.ts'
  - '**/app/features/**/util/**/*.ts'
  - 'ui/base/src/lib/**/*.ts'
  - 'ui/base/src/features/**/util.ts'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['code-block']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/text-formatters-are-components.md -->

# Text Formatters Are Components

A function, or a constant map that feeds one, whose every consumer renders its result into JSX as
text is a component. The component takes the value in the form callers hold it, formats it itself,
and renders a `span`, or the child element under `asChild`.

- **The call sites decide: where every call puts the result inside JSX, the helper is a component.**
  A caller that needs a string (an `aria-label`, a `title`, a filename, a log line, a value another
  function takes) reads one from a hook, and that hook is not the formatter.
- **The name is the value, never the verb.** A `format[Value]` or `labelFor[Value]` util names an
  operation, so a second author cannot find it and writes another. A component is named for what it
  shows: `[Name]Time` for a duration or an instant, `[Name]Text` for a label.
- **The value arrives as callers hold it.** The component accepts the forms of the value its callers
  have, and the layout is a prop with a default. No caller converts the value first.
- **`asChild` places the text in the caller's element.** The root is a `span` by default. Under
  `asChild` the text renders inside the single child, which keeps its own props, role and test id.
- **A component that always renders phrasing content marks itself with `markPhrasingContent`.**
- **A label map for a set lives in the component that renders it.** The map from a set's members to
  content paths is module-local and unexported, in the file of the component that renders the label.
- **The set's type lives in `domain/<domain>/types.ts`.**
- **A domain-free component lives in `@ui/base/components/typography`, and a domain-bound one in
  `features/<domain>/components/typography/`.**
- **A helper with no JSX consumer stays a util: a filename builder, a serializer, a log line.**
- **An existing util converts in a change that already edits it, never in a sweep.**

```tsx
// Correct: the component takes the duration, formats it, and is named for what it shows.
<ElapsedTime value={{ seconds: sitting.elapsedSeconds }} />;

// Disallowed: a verb-named util whose only consumer renders it, so the next author writes another.
<span>{formatElapsed(sitting.elapsedSeconds)}</span>;
```

```tsx
// Correct: the map is local to the component, and the caller passes the member.
const StatusLabelPaths = {
  closed: 'orders.orderClosed',
  open: 'orders.orderOpen',
} as const satisfies Record<OrderStatus, StaticContentTextPath>;

export const OrderStatusText: FC<OrderStatusTextProps> = ({ status, ...props }) => (
  <ContentText {...props} path={StatusLabelPaths[status]} />
);

// Disallowed: the map is exported from a util, so every caller resolves the path itself.
export const labelPathForStatus = {
  closed: 'orders.orderClosed',
  open: 'orders.orderOpen',
} as const;
```
