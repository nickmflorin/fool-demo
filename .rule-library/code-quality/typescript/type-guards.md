---
description: 'Narrow with total type guards; derive every finite union from its runtime members'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-runtime-type-only-import']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.typing', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/type-guards.md -->

# Type Guards

<!-- illustrative-names: @larder/lib -->

<!-- illustrative-paths: docs/wiki/reference/workspaces/packages/library/type-only-module.md
     packages/library/src/typeguards packages/library/src/typeguards/enum-guard.ts
     packages/library/src/types packages/library/tests/typeguards/enum-guard.test.ts -->

Narrow a value whose type is not yet known with a **type guard** or an **assertion function**, never
with a type assertion (`as`) at the point of use. A non-null assertion (`value!`) is the same
mistake, and `docs/wiki/practices/code-quality/typescript/type-coercion.md` bans it.

```typescript
declare const payload: unknown;

// Disallowed: nothing verified that the payload has this shape.
const status = (payload as { readonly status: Status }).status;

// Correct: the guard checks at runtime, and the compiler narrows on the strength of that check.
if (isStatusPayload(payload)) {
  const status = payload.status;
}
```

## Guard Signature

A type guard returns a type predicate, `value is X`:

```typescript
export const isHttpError = (value: unknown): value is HttpError => /* ... */;
```

- **Name it `isX`, matching the type it narrows to.** A descriptive verb form is fine where an `is`
  phrase reads badly: `sidebarItemHasChildren`, `sidebarItemIsExternal`.
- **Type the parameter `unknown` when the value's type is genuinely unknown (an API response, parsed
  JSON, a caught error, a form field).** Never `any`.
- **Type the parameter as the wider known type when narrowing within a union, so the guard cannot be
  called with something unrelated:**

  ```typescript
  const ClearableSelectBehaviors = [
    'multi',
    'single-nullable',
  ] as const satisfies readonly SelectBehavior[];

  type ClearableSelectBehavior = (typeof ClearableSelectBehaviors)[number];

  export const isClearable = (behavior: SelectBehavior): behavior is ClearableSelectBehavior =>
    ClearableSelectBehaviors.includes(behavior as ClearableSelectBehavior);
  ```

- **A guard must be total: true for every member of `X`, false for everything else.**

## Derive Every Finite Union From Its Runtime Members

Which form declares a set is `docs/wiki/practices/code-quality/typescript/identifier-sets.md`: a
string `enum` by default, a frozen object in a file Node runs directly, and a `readonly` array only
where the order of the members matters or the set is a subset of a parent union. The guard is built
the same way from each.

- **Declare the members once at runtime and derive the type from them, so the check reads the
  members rather than restating them.**

The array form derives the union and the guard from one array:

```typescript
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'] as const;

export type PipelineStage = (typeof PipelineStages)[number];

export const isPipelineStage = (value: unknown): value is PipelineStage =>
  PipelineStages.includes(value as PipelineStage);
```

The enum form is a string-valued `enum`. Its hand-written guard derives the check from
`Object.values`, and is legacy rather than precedent, because the `enumGuard` factory below replaces
it:

```typescript
export enum BillingIntent {
  Portal = 'portal',
  Cancel = 'cancel',
}

export const isBillingIntent = (value: unknown): value is BillingIntent =>
  typeof value === 'string' && Object.values(BillingIntent).includes(value as BillingIntent);
```

A frozen `as const` object is the form for a set read by member in a file where an enum is not
allowed. Whether each form's name is plural or singular is
`docs/wiki/practices/code-quality/style/set-naming.md`.

- **Prefer `enumGuard` to writing either predicate out, wherever it is reachable.**
- **Never declare the type and its members separately.**

```typescript
// Disallowed: adding 'evaluate' to the type leaves the guard silently rejecting it, and adding it
// to the array leaves it absent from the type. Neither mistake is a compile error.
export type PipelineStage = 'bootstrap' | 'merge' | 'sample' | 'train';

export const isPipelineStage = (value: unknown): value is PipelineStage =>
  ['bootstrap', 'sample', 'merge', 'train'].includes(value as string);
```

- **Constrain a subset of a larger union with `as const satisfies readonly Parent[]`, so renaming a
  parent member fails to compile at the subset.**

```typescript
// Correct: a parent member renamed or removed fails at the array.
export const TabledBrands = ['company', 'course', 'skill'] as const satisfies readonly Brand[];

export type TabledBrand = (typeof TabledBrands)[number];

// Disallowed: the annotation checks membership only, and the type is a second declaration.
export const TabledBrands: readonly Brand[] = ['company', 'course', 'skill'];
```

## Cast the Value, Never the Reference

- **Put the assertion on the value being checked, never on the array being checked against.**

```typescript
// Correct: the cast is confined to the argument position and discharged when `includes` is true.
export const isPipelineStage = (value: unknown): value is PipelineStage =>
  PipelineStages.includes(value as PipelineStage);

// Disallowed: widening the source of truth severs the check from the type it claims to prove, and
// keeps compiling if the array's element type later changes.
export const isPipelineStage = (value: unknown): value is PipelineStage =>
  (PipelineStages as readonly string[]).includes(value as string);
```

- **Put any assertion `Object.keys`, `Set.prototype.has`, `indexOf` or a `switch` over the members
  requires on the value.**

## Build the Guard With `enumGuard`

`enumGuard`, published as `@larder/lib/typeguards` from
`packages/library/src/typeguards/enum-guard.ts`, takes a const array, a string enum or a frozen
`as const` object and returns the predicate, so a guard is a declaration with no body to put an
assertion in. It reads the members **once**, when the guard is built.

```typescript
// Disallowed: `Object.values` allocates a fresh array on every call, so a guard applied across a
// collection rebuilds the member list once per element.
export const isBillingIntent = (value: unknown): value is BillingIntent =>
  typeof value === 'string' && Object.values(BillingIntent).includes(value as BillingIntent);

// Justified where the helper is out of reach: the members resolve once, at module scope, and the
// type is left inferred, since `Object.values` over a string enum yields `BillingIntent[]`.
const BillingIntentValues = Object.values(BillingIntent);

export const isBillingIntent = (value: unknown): value is BillingIntent =>
  typeof value === 'string' && BillingIntentValues.includes(value as BillingIntent);

// Preferred: the factory resolves the members once and the returned predicate closes over them.
export const isBillingIntent = enumGuard(BillingIntent);
```

- **Never annotate the hoisted array.** `const BillingIntentValues: readonly string[] = ...` widens
  the members away. That is the defect of casting the reference, committed in a declaration:

```typescript
// Disallowed: the annotation widens the members to bare strings, severing the check from the type.
const BillingIntentValues: readonly string[] = Object.values(BillingIntent);

// Correct: the inferred type keeps the members as `BillingIntent[]`.
const BillingIntentValues = Object.values(BillingIntent);
```

The one assertion the check needs lives inside the helper, covered by
`packages/library/tests/typeguards/enum-guard.test.ts`, and its type parameters refuse two sources
at compile time:

- `R extends string` refuses a numeric enum, whose members are not assignable to `string`.
- `NoWidening<R, T>` refuses a source declared without `as const`, whose values widen to `string`.
  `NoWidening` is published from the type-only `@larder/lib/types`, for any other signature over a
  set of string literals.

- **Add `@larder/lib` to the manifest of a module that needs a guard and import
  `@larder/lib/typeguards`, rather than declaring a copy.**
- **Write the hand-written forms only where the import genuinely cannot be added.**

## Object Shapes and Format Validation

- **Check discriminants and property presence rather than asserting a whole shape.** The `in`
  operator narrows natively.
- **Delegate non-trivial validation to a schema instead of hand-rolling it.**

```typescript
const isShowProps = (props: ShowHideProps): props is ShowProps => 'show' in props;

export const isRecordType = (value: unknown): value is Record<string, unknown> =>
  z.record(z.unknown()).safeParse(value).success;
```

- **Narrow a guard that validates a value's format rather than its type to a branded subtype.**

```typescript
declare const uuidBrand: unique symbol;

export type Uuid = { readonly [uuidBrand]: true } & string;

// Correct: the branded subtype leaves the false branch as `string`.
export const isUuid = (value: unknown): value is Uuid => z.string().uuid().safeParse(value).success;

// Disallowed: the true branch narrows `string` to `string` and the false branch narrows it to
// `never`.
export const isUuid = (value: string): value is string =>
  z.string().uuid().safeParse(value).success;
```

### A Brand and Its Trio Survive With No Caller

- **Keep a brand and the trio that establishes it (the guard, the assertion and the normalizer) with
  zero production callers.**

```typescript
declare const itemSlugBrand: unique symbol;

export type ItemSlug = { readonly [itemSlugBrand]: true } & string;

const ItemSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const isItemSlug = (value: unknown): value is ItemSlug =>
  typeof value === 'string' && ItemSlugPattern.test(value);

// Correct: the assertion and the normalizer are kept beside the guard, called or not.
export function assertItemSlug(value: unknown): asserts value is ItemSlug {
  if (!isItemSlug(value)) {
    throw new TypeError('The value is not an item slug.');
  }
}

export const brandItemSlug = (value: unknown): ItemSlug => {
  assertItemSlug(value);
  return value;
};

// Disallowed: the file ends at the guard, the assertion and the normalizer having been deleted for
// having no caller.
```

- **Delete an uncalled plain guard over a union that already exists (`isFilterableStatus` over
  `FilterableStatuses`), together with its spec.** The scope of the preceding item is the brand, not
  any unused guard.

## Assertion Functions

- **Use an assertion function when the value must be of the type for execution to continue and the
  other branch is a bug.**
- **Use a guard when both branches are legitimate control flow.**

- **Give an arrow-form assertion function a named signature alias, or declare it as a `function`.**
  A `function` declaration needs no alias and is equally acceptable.

```typescript
type AssertDefined = <V>(value: undefined | V) => asserts value is V;

export const assertDefined: AssertDefined = <V>(value: undefined | V): asserts value is V => {
  if (value === undefined) {
    throw new TypeError('Unexpectedly encountered undefined value!');
  }
};

export function assertIsStatus(value: unknown): asserts value is Status {
  if (!isStatus(value)) {
    throw new TypeError(`Expected a status, but received '${String(value)}'.`);
  }
}
```

- **Name it `assertX`, matching the type it asserts.**
- **Implement it in terms of the corresponding guard where one exists, so the check has one
  definition.**
- **Throw a `TypeError` (or a domain error) naming what was expected and reporting what was
  received.**
- **Where the value is needed as an expression rather than a narrowed binding, write a
  return-the-value wrapper instead of an inline assertion.**

- **Add a new assertion helper in `@larder/lib/typeguards` (`packages/library/src/typeguards/`),
  beside `assertNever` and `enumGuard`, rather than beside its first caller**, per
  `docs/wiki/practices/code-quality/reuse-before-creating.md`.
- **Never declare the brand a helper establishes beside the helper.**
- **Put a generic type with no runtime existence (`NonEmptyString`, `Exact`, `NoWidening`) in
  `@larder/lib/types` (`packages/library/src/types/`), and import it from that subpath in the
  guard.**
- **Hold `@larder/lib/types` to type aliases, interfaces and the ambient `declare const` a brand
  needs, and nothing else.**
- **Reach `@larder/lib/types` only with `import type` or `export type`.**
  `larder/no-runtime-type-only-import` enforces this at `error` in every workspace.

The mechanics are `docs/wiki/reference/workspaces/packages/library/type-only-module.md`.

## Applying the Convention

What to do with the narrowed union is
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`; the broader coercion discipline is
`docs/wiki/practices/code-quality/typescript/type-coercion.md`.
