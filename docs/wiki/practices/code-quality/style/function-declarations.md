<!-- Rule-sync: 630d9b0cfd40 -->

# Function Declarations

This page argues which form a function declaration takes, and names the two forms an arrow cannot
express.

## Content

Every function is a `const` bound to an arrow function. The `function` keyword is reserved for the
two forms an arrow genuinely cannot express, and is not used for a normal declaration (exported or
not, at module scope or inside a body).

The first reason is uniformity, and it is the one a reader feels. A module whose every declaration
opens with `const` puts the name in the same column on every line, so scanning the left margin
answers "what does this module export" without parsing each line's shape. Values, helpers and
components read alike, and the thing that distinguishes them is their name rather than their
keyword.

The second reason is that `function` carries two behaviors that a module-scope helper never wants.
Declarations **hoist**: a `function` can be called above the line that defines it, which means a
reorder that would have been a compile error against a `const` compiles silently and the dependency
order of the module stops being visible in the module. And a `function` binds its own `this`, which
for a free-standing helper is at best noise and at worst the source of a `this`-is-undefined bug
when the helper is passed as a callback.

The cost is real and small. An arrow `const` is initialized in source order, so a module-scope
statement that _calls_ a helper has to appear below it. Module-scope calls are rare, and mutual
recursion between two functions still works: by the time either one runs, both bindings are
initialized.

### What Belongs Here

This page sets the declaration form for a function at every scope, names the two exceptions, and
lists the declarations it leaves to their own syntax.

### What Does Not

What a function is **named** is set by [Variable Naming](./variable-naming.md): declaring a function
with `const` never makes it a PascalCase constant.

## The Form

```typescript
// Correct: each function is a `const` bound to an arrow, so its name sits where every other
// declaration's does.
const resolveAssetPath = (reference: string): string => path.join(PublicDir, reference);

export const formatCycleUsage = (usage: CycleUsage): string => `${usage.asked} of ${usage.allowed}`;

// Disallowed: the `function` keyword hoists and binds its own `this`, and a module-scope helper
// wants neither.
function resolveAssetPath(reference: string): string {
  return path.join(PublicDir, reference);
}

export function formatCycleUsage(usage: CycleUsage): string {
  /* ... */
}
```

React components take the same form, typed with `FC`, imported by name rather than reached through
the `React` namespace ([Named Imports](../react/named-imports.md)):

```tsx
import type { FC } from 'react';

export const PlanCardFooter: FC<PlanCardFooterProps> = ({ usage }) => <footer>{usage}</footer>;
```

### A Component That Dispatches Over a Union Annotates Its Return

`FC` alone is not enough for a component whose body dispatches over a union. In React 19's types,
`FC`'s call signature returns `ReactNode | Promise<ReactNode>`, and `ReactNode` admits `undefined`.
A `switch` over a status that misses a member therefore falls off the end of the body, returns
`undefined`, and compiles: the panel renders nothing for the status added later, and no build fails
to say so. [Exhaustiveness](../typescript/exhaustiveness.md) refuses `ReactNode` on anything that
dispatches over a union for exactly this reason.

Such a component keeps `FC` for its props and adds a `ReactElement` return annotation to the arrow:
`FC<Props> = (props): ReactElement => …`. `ReactElement` excludes `undefined`, so a member the
`switch` does not handle leaves the body without a return, and the compiler reports it. The
annotation, not the absence of `FC`, is what carries the exhaustiveness: `FC` still types the
parameter, so the props type is named once, and the return annotation checks the body against a type
narrower than the one `FC` promises callers. The annotation goes only where the check needs it;
every other component is an `FC` with no return annotation.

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

`FC<Props>` is a generic over the props type, and applying it types the component's parameter. A
second annotation on the destructure therefore states a fact the line already carries, and the two
copies are free to disagree: nothing makes changing one a compile error at the other.

```tsx
// Correct: the type argument is the single declaration of the props type.
export const PlanCardFooter: FC<PlanCardFooterProps> = ({ usage, ...props }) => (
  <footer {...props}>{usage}</footer>
);

// Disallowed: the same type named twice on one declaration.
export const PlanCardFooter: FC<PlanCardFooterProps> = ({
  usage,
  ...props
}: PlanCardFooterProps) => <footer {...props}>{usage}</footer>;
```

The redundant form is common enough in the repository to look intentional, yet it is more than
verbose. The annotation is not a second opinion the compiler reconciles: it wins locally. A
destructure annotated with a stale or hand-narrowed type typechecks against that type while the
component still claims `FC<PlanCardFooterProps>` to every caller, so the divergence is invisible at
both ends until a prop is added and the body cannot see it.

Test components are components, so the ban on annotating the destructure governs a `TestThing`
declared beside a spec exactly as it governs a production one (see
[Spec Structure](../testing/spec-structure.md)).

### A Generic Component Is Still an Arrow

A generic component is the one place the parameter annotation carries the props type on its own,
because `FC` cannot carry a type parameter and there is no generic to read it from. Its
`ReactElement` return annotation is the one a dispatching component's arrow carries beside `FC`. The
component is still an arrow: a type parameter is not one of the forms an arrow cannot express, and
the only thing a `.tsx` file asks for is the trailing comma in `<T,>`, which tells the parser a lone
parameter is not a JSX tag. A parameter with a constraint, or a `.ts` file, needs no comma.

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

Destructuring a parameter is a signature construct, so a parameter is destructured in the signature
or not at all. Splitting one apart again in the body (a `const { room } = event` where `event` is
the argument) is the alias [Variable Economy](../variable-economy.md) refuses, and that page sets
the body-level split, with its allowed and disallowed forms, and the named local that earns its
place.

## The Two Exceptions to the Arrow Form

Two forms cannot be written as an arrow, and only those two justify `function`:

1. **Overload Sets**: a function with more than one call signature
2. **Generators**: a `function*`, which has no arrow equivalent

### Overload Sets

TypeScript overload signatures attach only to a `function` declaration or to a method; an arrow
function cannot carry them. A function with more than one call signature is therefore written with
`function`, for both its signatures and its implementation.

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

The exception is the overload set, not the file. A helper sitting beside an overloaded function is
still an arrow `const`:

```typescript
// Correct: the guard beside the overload set is an ordinary helper, so it stays an arrow.
const isCloseErrorCode = (error: string): error is CloseErrorCode => error in CloseErrorCodes;

// Disallowed: the overload set's `function` keyword does not extend to the helpers around it.
function isCloseErrorCode(error: string): error is CloseErrorCode {
  return error in CloseErrorCodes;
}
```

The JSDoc block describing the whole set goes on the implementation signature, because that is the
block an editor shows on hover. [Functions](./commenting/jsdoc/applications/functions.md), under
_Overloads_, governs what an individual signature may add to it.

An interface-typed `const` with multiple call signatures is a legitimate alternative that keeps the
arrow form. Reach for it when the signatures are already worth naming as a type; do not contort a
two-signature helper into one to avoid `function`.

### Generators

`function*` has no arrow equivalent, so a generator is declared with `function`.

## What the Rule Does Not Govern

Class methods and object-literal methods are method definitions rather than function declarations,
and keep their own syntax. A class method that needs a lexically bound `this` for a callback is
still free to be a class property bound to an arrow.

```typescript
@Injectable()
export class SubscriptionUsageService {
  public async countQuestionsThisCycle(subscriptionId: string): Promise<number> {
    /* ... */
  }
}
```

## Applying the Convention

The rule governs new declarations and deliberate rewrites. Much of this repository predates it, and
none of that is precedent: the surrounding style is legacy rather than a pattern to mine. Do not
mass-convert as a side effect of unrelated work; when a function is already being added, moved or
rewritten, bring it into the arrow form as part of that change.

Converting an exported function is a same-file change with no call-site impact (the import and every
call read identically), so the only thing to check is that nothing calls it above its new
declaration.
