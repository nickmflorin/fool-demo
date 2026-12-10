---
description: 'Functions are const plus arrow, never the function keyword, with two named exceptions'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:prefer-arrow-callback']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.consistency']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/function-declarations.md -->

# Function Declarations

Declare every function as a `const` bound to an arrow function. Do not use the `function` keyword
for a normal declaration (exported or not, at module scope or inside a body).

```typescript
// Correct: each function is a `const` bound to an arrow.
const resolveAssetPath = (reference: string): string => path.join(PublicDir, reference);

export const formatCycleUsage = (usage: CycleUsage): string => `${usage.asked} of ${usage.allowed}`;

// Disallowed: each function is declared with the `function` keyword.
function resolveAssetPath(reference: string): string {
  return path.join(PublicDir, reference);
}

export function formatCycleUsage(usage: CycleUsage): string {
  /* ... */
}
```

React components take the same form, typed with `FC` imported by name (`import type { FC }`), never
`React.FC`, per `docs/wiki/practices/code-quality/react/named-imports.md`:

```typescript
// Correct: `FC` is imported by name.
import type { FC } from 'react';

export const PlanCardFooter: FC<PlanCardFooterProps> = ({ usage }) => <footer>{usage}</footer>;

// Disallowed: the component is typed through the `React` namespace.
export const PlanCardFooter: React.FC<PlanCardFooterProps> = ({ usage }) => <footer>{usage}</footer>;
```

A component whose body dispatches over a union keeps `FC` and adds a `ReactElement` return
annotation to the arrow. `FC`'s return type admits `undefined`, so under `FC` alone an unhandled
member compiles; the annotation excludes `undefined`, and it is what carries the exhaustiveness, per
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`:

```tsx
type ItemPanelState =
  | { readonly status: 'idle' }
  | { readonly status: 'failed'; readonly error: Error };

interface ItemPanelProps {
  readonly state: ItemPanelState;
}

// Correct: `FC` types the props, and the `ReactElement` return annotation excludes `undefined`, so a
// status added to the union is a compile error until the switch handles it.
export const ItemPanel: FC<ItemPanelProps> = ({ state }): ReactElement => {
  switch (state.status) {
    case 'idle':
      return <ItemPanelPicker />;
    case 'failed':
      return <ItemPanelError error={state.error} />;
  }
};

// Disallowed: without the return annotation, `FC` alone lets the body fall through to `undefined`,
// so a status added to the union compiles and renders nothing.
export const ItemPanel: FC<ItemPanelProps> = ({ state }) => {
  switch (state.status) {
    case 'idle':
      return <ItemPanelPicker />;
    case 'failed':
      return <ItemPanelError error={state.error} />;
  }
};
```

## The `FC` Generic Already Types the Parameters

- **`FC<Props>` types the component's parameter, so the destructure takes no second annotation.**
  Write the type argument only:

```tsx
// Correct: `FC<PlanCardFooterProps>` types the parameter; the destructure needs no annotation.
export const PlanCardFooter: FC<PlanCardFooterProps> = ({ usage, ...props }) => (
  <footer {...props}>{usage}</footer>
);

// Disallowed: the props type is named twice, and a change to one is not a compile error at the
// other.
export const PlanCardFooter: FC<PlanCardFooterProps> = ({
  usage,
  ...props
}: PlanCardFooterProps) => <footer {...props}>{usage}</footer>;
```

- **The ban on annotating the destructure governs a test component too.** A `TestThing` declared
  beside a spec (`docs/wiki/practices/code-quality/testing/spec-structure.md`) is typed by its `FC`
  generic alone.
- **A generic component is an arrow like any other.** `FC` cannot carry its type parameter, so the
  parameter annotation is the one place the props type appears, and it is required. The
  `ReactElement` return annotation in the correct example below is the one a dispatching component's
  arrow carries beside `FC`.
- **In a `.tsx` file a lone type parameter is written `<T,>`**; a parameter with a constraint, or a
  `.ts` file, needs no comma.

```tsx
// Correct: the type parameter lives on the arrow, and the annotation carries the props type.
export const RosterList = <T,>({ items, keyOf }: RosterListProps<T>): ReactElement => (
  <ul>
    {items.map(item => (
      <li key={keyOf(item)}>{/* ... */}</li>
    ))}
  </ul>
);

// Disallowed: a type parameter is not one of the two forms an arrow cannot express.
export function RosterList<T>({ items, keyOf }: RosterListProps<T>): ReactElement {
  /* ... */
}
```

## Destructure an Argument in the Signature

- **A parameter is destructured in the signature or not at all.** The body-level split, and the
  named local that earns its place, are `docs/wiki/practices/code-quality/variable-economy.md`.

## A Function-Bound `const` Is Named as a Function

- **A `const` bound to a function is a function, so it is camelCase, or PascalCase when it is a
  React component; `const` never makes it a PascalCase constant**, per
  `docs/wiki/practices/code-quality/style/variable-naming.md`.

## The Two Exceptions

- **Only an overload set and a generator justify `function`, because an arrow cannot express
  either.**

### Overload Sets

- **A function with more than one call signature is written with `function` for its signatures and
  its implementation alike.**
- **The exception is the overload set, not the file**: a helper beside it is still an arrow `const`.
- **The core JSDoc block goes on the implementation signature**;
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/functions.md`, under
  _Overloads_, governs what an individual signature may add.

```typescript
export function localizeCloseError(error: string, content: Record<string, unknown>): string;
export function localizeCloseError(
  error: string | undefined,
  content: Record<string, unknown>,
): string | undefined;
export function localizeCloseError(
  error: string | undefined,
  content: Record<string, unknown>,
): string | undefined {
  if (!error) return error;
  return isCloseErrorCode(error) ? intlayerText(content[CloseErrorCodes[error]]) : error;
}
```

- **An interface-typed `const` carrying multiple call signatures is a legitimate alternative when
  the signatures are already worth naming as a type.**
- **Do not contort a two-signature helper into one to avoid `function`.**

### Generators

- **`function*` has no arrow equivalent.**

## Not Governed

- **Class methods and object-literal methods are method definitions, not function declarations, and
  keep their own syntax.**
- **A class method needing a lexically bound `this` for a callback may still be a class property
  bound to an arrow.**

## Applying the Convention

- **Convert a `function` declaration when a change already edits it.**
- **A conversion is a same-file change with no call-site impact; check only that nothing calls the
  function above its new declaration.**
