<!-- Rule-sync: 242abc4b1ec7 -->

# Type Guards

<!-- illustrative-names: @larder/lib -->

<!-- illustrative-paths: packages/library/src/typeguards
     packages/library/src/typeguards/enum-guard.ts packages/library/src/types -->

This page sets how an untrusted value is narrowed before the compiler is allowed to trust it.

## Content

A value whose type is not yet known becomes usable in exactly one way: a runtime check the compiler
can see. A type guard or an assertion function performs that check and earns the narrowing; a type
assertion (`as`) at the point of use skips it and instructs the compiler to stop asking.

The distinction is worth stating precisely because both produce the same downstream types. `as Foo`
and `isFoo(value)` leave the value typed `Foo` afterwards, so nothing in the code that follows can
tell them apart. What differs is whether anything ever verified the claim. A wrong assertion
produces no exception and no `null`, only a value that quietly does not match its type, so the
failure surfaces arbitrarily far away.

A guard is a promise, and an unchecked one. A predicate `value is X` is not verified by the
compiler: it takes the function's word that the boolean it returns is true for every member of `X`
and false for everything else. So a guard that is wrong (one that returns `false` for a legitimate
member, or `true` for something merely shaped like one) is worse than no guard at all, because it
launders an assertion through a function that looks like a check. **Totality is the whole
obligation.**

Totality is also the argument for deriving a finite union from a `readonly` array rather than
declaring the two side by side, because one declaration cannot drift from itself.

### What Belongs Here

This page sets the signatures of guards and assertion functions, which operand a guard's cast goes
on, how a finite union is derived from its runtime members and its guard built from them, and where
a hand-written guard is proportionate rather than a schema. It does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Two neighboring subjects have pages of their own:

- **What to do with a value once it is narrowed to a finite union, and the order of validation and
  dispatch at a trust boundary**: [Exhaustiveness](./exhaustiveness.md)
- **The broader coercion discipline (`unknown` over `any`, `satisfies` over `as`, and validating
  HTTP payloads)**: [Type Coercion](./type-coercion.md)

## Narrow, Never Cast

```typescript
declare const payload: unknown;

// Disallowed: nothing verified that the payload has this shape.
const status = (payload as { readonly status: Status }).status;

// Correct: the guard checks at runtime, and the compiler narrows on the strength of that check.
if (isStatusPayload(payload)) {
  const status = payload.status;
}
```

A non-null assertion (`value!`) is the same mistake in miniature, and
[Type Coercion](./type-coercion.md) bans it.

## Type Guard Signature

A type guard is a function whose return type is a type predicate, `value is X`:

```typescript
export const isHttpError = (value: unknown): value is HttpError => {
  /* ... */
};
```

- Name it `isX`, matching the type it narrows to. When the subject is not the grammatical subject of
  an `is` phrase, a descriptive verb form is fine: `sidebarItemHasChildren`,
  `sidebarItemIsExternal`.
- Type the parameter `unknown` when the value's type is genuinely unknown: an API response, parsed
  JSON, a caught error, a form field. Never type it `any`, which lets the body read properties it
  never checked and lets callers pass anything at all.
- Type the parameter as the **wider known type** when narrowing within a union, so the guard cannot
  be called with something unrelated:

  ```typescript
  const ClearableSelectBehaviors = [
    'multi',
    'single-nullable',
  ] as const satisfies readonly SelectBehavior[];

  type ClearableSelectBehavior = (typeof ClearableSelectBehaviors)[number];

  export const isClearable = (behavior: SelectBehavior): behavior is ClearableSelectBehavior =>
    ClearableSelectBehaviors.includes(behavior as ClearableSelectBehavior);
  ```

- A guard must be **total**. The boolean is true for every member of `X` and false for everything
  else, because the predicate is a promise the compiler will not check.

## Finite Unions: Derive the Type From the Runtime Value

A finite union of string members is declared once, at runtime, and the type is derived from it. The
runtime artifact is then the single source of truth for both the type and every check over it.

Which form declares a set is [Identifier Sets and Their Models](./identifier-sets.md): a string
`enum` by default, a frozen object in a file Node runs directly, and a `readonly` array only where
the order of the members matters or the set is a subset of a parent union. A guard is built the same
way from each. The array form has the union derived from it:

```typescript
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'] as const;

export type PipelineStage = (typeof PipelineStages)[number];

export const isPipelineStage = (value: unknown): value is PipelineStage =>
  PipelineStages.includes(value as PipelineStage);
```

The enum form is a string-valued `enum`, whose hand-written guard derives its check from
`Object.values`. That guard is the shape the `enumGuard` factory replaces, so a hand-written guard
of this form is legacy, not precedent:

```typescript
export enum BillingIntent {
  Portal = 'portal',
  Cancel = 'cancel',
}

export const isBillingIntent = (value: unknown): value is BillingIntent =>
  typeof value === 'string' && Object.values(BillingIntent).includes(value as BillingIntent);
```

What the array guard and the enum guard have in common is the only part that matters: **the check
reads the members rather than restating them**. Each is also written out by hand, which the
`enumGuard` factory removes wherever it is reachable. Read _The Guard Is Built, Not Written Out_
before writing a predicate of either shape.

A frozen `as const` object is the form for a set read by member (`DocsPageId.Overview`) in a file
where an enum is not allowed. The array is named in the plural and the object and the enum in the
singular, for the reason [Naming Sets, Lists and Models](../style/set-naming.md) argues: the name
follows how a reader reaches a member.

Declaring the type and its members separately is disallowed, because nothing keeps them aligned:

```typescript
// Disallowed: adding 'evaluate' to the type leaves the guard silently rejecting it, and adding it
// to the array leaves it absent from the type. Neither mistake is a compile error.
export type PipelineStage = 'bootstrap' | 'merge' | 'sample' | 'train';

export const isPipelineStage = (value: unknown): value is PipelineStage =>
  ['bootstrap', 'sample', 'merge', 'train'].includes(value as string);
```

Deriving also makes the union enumerable at runtime, which is what lets it be mapped over for select
options, iterated in a test asserting every member is handled, or fed to a schema.

### Subset Arrays Checked Against a Parent Union

When the array is a subset of a larger union, constrain it with
`as const satisfies readonly Parent[]`. The `satisfies` clause verifies every entry is a real member
of the parent, while `as const` keeps the literal types so the derived subset stays exact:

```typescript
export const TabledBrands = [
  'company',
  'course',
  'education',
  'experience',
  'skill',
] as const satisfies readonly Brand[];

export type TabledBrand = (typeof TabledBrands)[number];

export const isTabledBrand = (value: unknown): value is TabledBrand =>
  TabledBrands.includes(value as TabledBrand);
```

Renaming a member of `Brand` upstream now fails to compile at the array, which is the point.

## Cast Direction: Cast the Value, Never the Reference

`Array.prototype.includes` on a `readonly` tuple of literals accepts only an argument assignable to
the element type, so a guard taking `unknown` cannot type-check without an assertion somewhere. It
goes on the **value being checked**, never on the array being checked against.

```typescript
// Correct: the cast is confined to the argument position.
export const isPipelineStage = (value: unknown): value is PipelineStage =>
  PipelineStages.includes(value as PipelineStage);

// Disallowed: the cast is applied to the source of truth.
export const isPipelineStage = (value: unknown): value is PipelineStage =>
  (PipelineStages as readonly string[]).includes(value as string);
```

Both forms compile, and they are not equivalent:

- Casting the array **discards the very type information the array exists to carry**.
  `PipelineStages` _is_ the definition of `PipelineStage`; widening it to `readonly string[]` at the
  call site severs the check from the type it claims to prove. If the array's element type later
  changes, the widening cast keeps compiling while the guard quietly stops meaning anything.
- Casting the argument is **discharged by the call itself**. `value as PipelineStage` is unsound for
  exactly the duration of the argument expression; the moment `includes` returns `true`, the
  assumption has been verified at runtime, and that verified fact is precisely what the predicate
  reports.
- The type error TypeScript raises here is a **signal, not an obstacle**. It asks "is this value
  plausibly a member?", a question about the value. Rewriting the array answers a different
  question.

The same holds for every comparison inside a guard. `Object.keys`, `Set.prototype.has`, `indexOf`
and a `switch` over the members all narrow the value, so any assertion they require belongs on the
value.

## The Guard Is Built, Not Written Out

Every guard in the finite-union and cast-direction sections is the same expression with a different
source substituted in, and that repetition is what the cast-direction section is really defending
against: the rule holds at each site because a person applied it there, and the next hand-written
predicate is one keystroke from putting the assertion on the array. `enumGuard`, published as
`@larder/lib/typeguards` from `packages/library/src/typeguards/enum-guard.ts`, removes that
repetition by making the guard a **declaration**: it takes a const array, a string enum or a frozen
`as const` object and returns the predicate, so no call site writes a body at all:

```typescript
import { enumGuard } from '@larder/lib/typeguards';

export enum GoalIntent {
  Archive = 'archive',
  Create = 'create',
}

// Correct: the guard is a declaration, so no call site writes a body or places an assertion.
export const isGoalIntent = enumGuard(GoalIntent);

// Disallowed: the body is written out, and the assertion it needs is one keystroke from the array.
export const isGoalIntent = (value: unknown): value is GoalIntent =>
  typeof value === 'string' && Object.values(GoalIntent).includes(value as GoalIntent);
```

The single assertion the check needs is inside the helper, covered by the helper's own spec, and no
consumer is in a position to place one incorrectly. That is the difference between a convention
every author has to apply and one the API makes unavailable to get wrong.

### The Members Are Read Once

The hand-written enum form re-derives its member list on every invocation, which the factory form
does not:

```typescript
// Disallowed: `Object.values` allocates a fresh array on every call, so a guard applied across a
// collection rebuilds the member list once per element.
export const isBillingIntent = (value: unknown): value is BillingIntent =>
  typeof value === 'string' && Object.values(BillingIntent).includes(value as BillingIntent);

// Preferred: the factory resolves the members to an array once, when the guard is built, and the
// returned predicate closes over it — so each call is a lookup and nothing more.
export const isBillingIntent = enumGuard(BillingIntent);
```

The const-array form never had this cost, since the array is already the declaration. The point is
that the factory makes both sources behave the same way, so choosing an enum over an array stops
being a performance decision as well.

Where the helper genuinely cannot be reached, the repetition is still avoidable: hoist the members
to a module-scope declaration and let the guard close over that, exactly as the factory does
internally.

```typescript
// Justified: the members resolve once, and the type is left inferred — `Object.values` over a
// string enum yields `BillingIntent[]`, which is what makes the `includes` check meaningful.
const BillingIntentValues = Object.values(BillingIntent);

export const isBillingIntent = (value: unknown): value is BillingIntent =>
  typeof value === 'string' && BillingIntentValues.includes(value as BillingIntent);

// Disallowed: the annotation widens the members to bare strings, so the array stops being the
// definition of `BillingIntent` and the guard's predicate is no longer proved by what it checks.
const BillingIntentValues: readonly string[] = Object.values(BillingIntent);
```

The annotated form is the defect _Cast Direction: Cast the Value, Never the Reference_ names,
relocated: widening the source of truth is the same mistake whether it happens at the call or in the
declaration the call reads. Hoisting is a performance change and must not become a typing change:
leave the inference alone.

### Two Sources `enumGuard` Refuses at Compile Time

`enumGuard`'s type parameters are not ceremony. Each one turns a guard that would compile and narrow
nothing into an error on the argument that caused it:

- **`R extends string` refuses a numeric enum.** Its members are not assignable to `string`, and
  `Object.values` over one yields the member names alongside their values, so a guard built from it
  would accept `'Active'` as a member of `enum Status { Active = 0 }`.
- **`NoWidening<R, T>` refuses a source declared without `as const`.** Its values widen to `string`,
  which infers `R` as `string` and produces a guard narrowing `unknown` to `string`. That guard
  compiles, runs correctly, and proves nothing, and nothing downstream would ever report it. That is
  precisely why the refusal belongs in the type rather than in a review. `NoWidening` itself is
  published from the type-only `@larder/lib/types`, for any other signature over a set of string
  literals that needs the same refusal.

The helper is published as `@larder/lib/typeguards`, and `@larder/lib` is the root of the workspace
dependency graph, so every workspace can reach it: a module needing a guard adds the dependency and
imports it rather than declaring a second copy. The hand-written forms of the array and enum guard
stay correct only where the import genuinely cannot be added: they are the same check, applied by
hand.

## Guards Over Object Shapes

Check discriminants and property presence rather than asserting the whole shape. The `in` operator
narrows natively:

```typescript
const isShowProps = (props: ShowHideProps): props is ShowProps => 'show' in props;
```

When validation is non-trivial, delegate to the schema library rather than hand-rolling the checks:

```typescript
export const isRecordType = (value: unknown): value is Record<string, unknown> =>
  z.record(z.unknown()).safeParse(value).success;
```

### Format Validation Needs a Branded Type

A guard that validates the **format** of a value rather than its type cannot narrow to the type it
accepts. `isUuid(value: string): value is string` is meaningless: the true branch narrows `string`
to `string`, and the false branch narrows it to `never`. The invalid values the branch exists to
report are then no longer usable as strings.

Brand the validated type so it is a strict subtype:

```typescript
declare const uuidBrand: unique symbol;

export type Uuid = { readonly [uuidBrand]: true } & string;

export const isUuid = (value: unknown): value is Uuid => z.string().uuid().safeParse(value).success;
```

### A Brand and Its Trio Survive With No Caller

A branded type is declared for the signatures that will carry it, and the three functions that
establish it (the guard that recognizes a value, the assertion that refuses one, and the normalizer
that produces one from a literal or from unknown input) exist for the same reason. None of that
value shows up as a call site until the first signature is written, which is why call-site count is
the wrong test for the set: a reviewer who finds `assertItemSlug` with no production caller and
deletes it as dead code has deleted the constraint the brand was declared to carry, and the first
real consumer rebuilds it from scratch.

```typescript
// Correct: the brand, and the three functions that produce it, kept whether or not anything calls
// them yet.
declare const itemSlugBrand: unique symbol;

export type ItemSlug = { readonly [itemSlugBrand]: true } & string;

const ItemSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isItemSlug = (value: unknown): value is ItemSlug =>
  typeof value === 'string' && ItemSlugPattern.test(value);

export function assertItemSlug(value: unknown): asserts value is ItemSlug {
  if (!isItemSlug(value)) {
    throw new TypeError('The value is not an item slug.');
  }
}

export const brandItemSlug = (value: unknown): ItemSlug => {
  assertItemSlug(value);
  return value;
};
```

```typescript
// Disallowed: the assertion and the normalizer were deleted for having no caller, so the first
// loader that has to refuse a bad slug, or produce one inline, rebuilds them from scratch.
declare const itemSlugBrand: unique symbol;

export type ItemSlug = { readonly [itemSlugBrand]: true } & string;

const ItemSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isItemSlug = (value: unknown): value is ItemSlug =>
  typeof value === 'string' && ItemSlugPattern.test(value);
```

Each of the three survives on the strength of the signatures `ItemSlug` makes expressible (a route
loader that accepts only a checked slug, a query builder that cannot be handed a raw param) rather
than on how many call it today.

The scope invites overstatement, so it is worth stating precisely: **the scope is a brand, not any
unused guard.** A brand is a type the compiler cannot produce on its own, so the trio is the only
route to a value of that type and its absence makes the type unusable. A plain guard over a union
that already exists (`isFilterableStatus` over `FilterableStatuses`) carries no proof a signature
could not state on its own, since the union is already the signature's type. An uncalled one of
those is dead code, and it is deleted with its spec.

## Assertion Functions

An assertion function narrows by throwing rather than by returning a boolean. Its return type is
`asserts value is X`, and the narrowing applies to every statement after the call.

Use an assertion function when the value **must** be of the type for execution to continue: the
alternative branch is a bug, not a case to handle. Use a type guard when both branches are
legitimate control flow.

```typescript
// Correct: control flow branches on the result, so a guard.
if (isClearable(behavior)) {
  renderClearButton();
}

// Disallowed: a behavior with nothing to clear is a case to handle, and the assertion throws on it.
assertClearable(behavior);
renderClearButton();
```

```typescript
// Correct: continuing without a defined value is a programming error, so an assertion.
assertDefined(record);
return record.id;

// Disallowed: the missing record is a bug, and the guard turns it into a silent early return.
if (!isDefined(record)) {
  return null;
}
return record.id;
```

### Declaration Form

TypeScript requires that the call target of an assertion be declared with an explicit type
annotation. An assertion written as an arrow function assigned to a `const` therefore needs a
declared type on the variable, or every call site fails with _"Assertions require every name in the
call target to be declared with an explicit type annotation."_ Declare the signature as a named type
alias and annotate the constant with it:

```typescript
type AssertDefined = <V>(value: undefined | V) => asserts value is V;

export const assertDefined: AssertDefined = <V>(value: undefined | V): asserts value is V => {
  if (value === undefined) {
    throw new TypeError('Unexpectedly encountered undefined value!');
  }
};
```

A `function` declaration needs no separate alias and is equally acceptable: this is one of the
places [Function Declarations](../style/function-declarations.md) leaves the choice open, because
the arrow form needs the alias only to satisfy the compiler:

```typescript
export function assertIsStatus(value: unknown): asserts value is Status {
  if (!isStatus(value)) {
    throw new TypeError(`Expected a status, but received '${String(value)}'.`);
  }
}
```

### Rules for Assertion Functions

- Name it `assertX`, matching the type it asserts.
- Implement it in terms of the corresponding type guard where one exists, so the runtime check has
  exactly one definition. Do not duplicate the predicate logic in both.
- Throw a `TypeError` (or a domain error) whose message names what was expected and reports the
  value received. An assertion throwing a bare `Error('Invalid')` gives up the only advantage it has
  over a silent cast.
- When the value is needed as an expression rather than as a narrowed binding, write a
  return-the-value wrapper instead of an inline assertion.

Assertion helpers live in `@larder/lib/typeguards` (`packages/library/src/typeguards/`), beside
`assertNever` and `enumGuard`, and a new one is added there rather than beside its first caller.
`@larder/lib` is the root of the workspace dependency graph, so every workspace can reach it, and a
helper declared inline is a primitive nobody else can find, as
[Reuse Before Creating](../reuse-before-creating.md) argues.

The brand a helper establishes is not declared beside it. A generic type with no runtime existence
(`NonEmptyString`, `Exact`, `NoWidening`) goes in `@larder/lib/types`
(`packages/library/src/types/`), the subpath published from TypeScript source with no JavaScript
beside it, so a workspace names the type without the package having been built. That subpath holds
type aliases, interfaces and the ambient `declare const` a brand needs, and nothing else; a consumer
reaches it only with `import type` or `export type`, and `larder/no-runtime-type-only-import`
rejects every other form at `error` in every workspace, because any form that survives compilation
fails to resolve at runtime. The guard imports its brand from there.

## Applying the Convention

The rule governs new guards, new assertions and new finite unions, along with deliberate
restructures. Parts of this repository declare unions separately from the arrays their guards check
against; do not sweep them as a side effect of unrelated work. When a guard or a union declaration
is already being added, moved or rewritten, bring it into conformance as part of that change.
