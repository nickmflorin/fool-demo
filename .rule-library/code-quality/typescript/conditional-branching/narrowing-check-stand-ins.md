---
description:
  'A narrowing check is branched on directly: no boolean holds its result for a later branch, and no
  local copies a binding a guard has already narrowed'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.redundancy', 'simplicity.complexity', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/conditional-branching.md -->

# Narrowing Check Stand-Ins

A narrowing check is branched on where it is made. Its result is never held in a boolean for a later
branch, and what it proved is never copied into a second local.

## No Booleans Standing In for a Narrowing Check

- **Do not assign the result of a narrowing check to a boolean and branch on the boolean where the
  check itself can be branched on.**
- **Take the discriminating fact itself as the parameter and test it once.**
- **A named intermediate value is right where it groups a long computation, or where the name states
  a fact the expression derives from one input, and never where it joins several inputs for a later
  condition.**

Do not assign the result of a narrowing check to a boolean and branch on the boolean where the check
itself can be branched on. The alias stops narrowing once it crosses a boundary (passed as an
argument or a prop, stored, or bound with `let`), and where it narrows it still splits one fact into
two spellings.

```typescript
// Disallowed: the boolean crosses a function boundary, so the compiler cannot connect it back to
// the value it was computed from.
const describeOwner = (owner: Owner | null, hasOwner: boolean): string =>
  hasOwner ? owner.name : 'No owner selected';

/* Error: "'owner' is possibly 'null'." The caller knows `hasOwner` means `owner !== null`; the
   signature cannot say so, so the body must handle a combination the caller already excluded. */
```

```typescript
// Correct: the function takes the discriminating fact itself and tests it once.
const describeOwner = (owner: Owner | null): string =>
  owner !== null ? owner.name : 'No owner selected';
```

A named intermediate value is right where it groups a long computation, or where the name states a
fact the expression derives from one input. What is disallowed is the alias for a narrowing check
that something else re-tests or partially restates, and a local that joins several inputs for a
later condition, which
`.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md` rules out.

## No Local Standing In for a Narrowed Binding

- **Do not declare a local only to hold what a guard has already proved about a binding that is
  still in scope.**
- **Reject the invalid case and let the compiler narrow the original in place.**

The same applies to a value rather than a boolean: do not declare a local only to hold what a guard
has already proved about a binding that is still in scope. Reject the invalid case and let the
compiler narrow the original in place.

```typescript
const ShippingSpeeds = ['standard', 'express'] as const;

type ShippingSpeed = (typeof ShippingSpeeds)[number];

const isShippingSpeed = enumGuard(ShippingSpeeds);
```

```typescript
// Disallowed: `speed` carries nothing `shippingSpeed` does not already carry after the guard. The
// `let` splits one fact into two names, and the pair permits a state the logic cannot produce
// (`speed` undefined while `shippingSpeed` holds a valid speed), which every later reader has to
// rule out by hand.
const listRates = async (warehouseId?: string, shippingSpeed?: null | string): Promise<Rate[]> => {
  let speed: ShippingSpeed | undefined;
  if (shippingSpeed !== undefined && shippingSpeed !== null) {
    if (!isShippingSpeed(shippingSpeed)) {
      throw new BadRequestException('Unsupported shipping speed');
    }
    speed = shippingSpeed;
  }
  const rates = await carriers.listRates(warehouseId);
  if (warehouseId !== undefined && speed !== undefined) {
    trackQuotes(rates, warehouseId, speed === 'express');
  }
  return rates;
};
```

```typescript
// Correct: one guard rejects the invalid case, and every statement below it reads the parameter
// that guard narrowed. One binding, one name, nothing to keep in step.
const listRates = async (warehouseId?: string, shippingSpeed?: null | string): Promise<Rate[]> => {
  if (typeof shippingSpeed === 'string' && !isShippingSpeed(shippingSpeed)) {
    throw new BadRequestException('Unsupported shipping speed');
  }
  const rates = await carriers.listRates(warehouseId);
  if (warehouseId !== undefined && shippingSpeed !== undefined && shippingSpeed !== null) {
    trackQuotes(rates, warehouseId, shippingSpeed === 'express');
  }
  return rates;
};
```

A throwing guard narrows what follows it: after `if (A && B) { throw }` the parameter is narrowed by
the negation of the whole condition, here to `ShippingSpeed | null | undefined`. Narrowing in place
also keeps an absent argument and an explicit `null` distinct, which the copy collapses.

## Applying the Convention

- **New code conforms, and an existing function converts in a change that already edits it, never in
  a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**
