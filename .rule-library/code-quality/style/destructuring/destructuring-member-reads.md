---
description:
  'A member of a call result that is bound to a name is read by destructuring the call, nested where
  the member is nested; a member used once, directly, may be read off the call'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/no-bound-member-off-call']
    covers: 'partial'
  - type: 'model'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.consistency']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/destructuring/destructuring-member-reads.md -->

# Destructuring Member Reads

A member of a call's result that is bound to a name is read by destructuring the call. This holds
for destructuring in general and for a React hook's result in particular.

- **A member bound to a name is destructured from the call, and the pattern nests where the member
  is nested.**
- **A bound member is never chained off the call, whether the chain feeds a pattern or a plain
  binding**, apart from the `length` read in "A Bound `length` Read".
- **A member picked by a computed key stops at its parent.** The pattern binds the parent, and the
  key is read off that binding.
- **A member used once, directly, may be read off the call**: as the value a `return` hands back, as
  an argument, or as an operand of a larger expression, where no name is bound to the member and
  destructuring would add a binding `docs/wiki/practices/code-quality/variable-economy.md` refuses.

```typescript
// Correct: the pattern nests where the member is nested.
const {
  filters: { subscription },
} = useCatalogSearch();

// Disallowed: the pattern reads a member chained off the call.
const { subscription } = useCatalogSearch().filters;

// Disallowed: a plain binding reads the same chain, one member further along.
const subscription = useCatalogSearch().filters.subscription;
```

```typescript
// Correct: the key is computed, so the pattern stops at the parent and the key is read off it.
const { pagesInFlight } = useCatalogSearch();
const pendingPage = pagesInFlight[param];

// Disallowed: the computed key is chained off the call.
const pendingPage = useCatalogSearch().pagesInFlight[param];

// Disallowed: the pattern carries on past the parent, so the key sits where a name would.
const {
  pagesInFlight: { [param]: pendingPage },
} = useCatalogSearch();
```

## What Counts as a Call's Result

- **What `new`, a tagged template or a dynamic import hands back counts as a call's result.**
- **A member read off an awaited call, as in `await load().detail`, is destructured from the call
  without the await, and the member is awaited afterwards**, as in
  `const { detail } = load(); await detail`.

```typescript
// Correct: the pattern reads the member of the constructed value.
const { signal } = new AbortController();

// Disallowed: the member is chained off `new` and bound to a name.
const signal = new AbortController().signal;
```

## A Bound Member in a Class Field

- **A member chained off a call never initializes a class field, because a field takes no pattern**,
  apart from a synchronous `length` read.
- **The constructor assigns the field, either by destructuring the call or by assigning the member
  straight to the property, which binds no name.**
- **A static field is assigned in a `static {}` block, because it has no constructor.**

```typescript
// Correct: the constructor destructures the call and assigns the field.
class OrderReport {
  private readonly total: number;

  public constructor() {
    const { total } = summarizeOrders();
    this.total = total;
  }
}

// Correct: the constructor assigns the member straight to the property, which binds no name.
class OrderReport {
  private readonly total: number;

  public constructor() {
    this.total = summarizeOrders().total;
  }
}

// Disallowed: the field's value is a member chained off the call.
class OrderReport {
  private readonly total = summarizeOrders().total;
}
```

## A Bound `length` Read

- **A `length` read chained off a synchronous call is bound as it is written, in a declarator, an
  assignment or a class field.** It is the one member this rule leaves chained off a call.
- **A `length` read off an awaited call binds the awaited result to a name first, then reads
  `length` off that name.**

```typescript
// Correct: `length` is chained off a synchronous call.
const openCount = orders.filter(isOpen).length;

// Correct: the awaited result is bound, and `length` is read off its name.
const openOrders = await loadOpenOrders();
const openTotal = openOrders.length;

// Disallowed: `length` is chained off an awaited call and bound to a name.
const openTotal = (await loadOpenOrders()).length;
```

## Reads Outside the Destructuring Member Rule

The rule governs a call's result, and these reads stay as they are:

- **A member assigned to a property of an object, as in `this.total = load().total`, binds no name
  and stays as it is.**
- **A value already bound stays as it is**, and
  `docs/wiki/practices/code-quality/variable-economy.md` still bars destructuring it in a function
  body.
- **A pass-through prop stays as it is**, and
  `docs/wiki/practices/code-quality/react/prop-funneling.md` still has it read off `props`.
- **A member read inside an expression off a bound name stays allowed**, because the expression
  chains nothing off a call.
- **A chained call stays as it is.** A builder such as `rooms.query().orderBy('name')` calls a
  method on each result, which is not a member read.
- **A hook call is bound as a statement whatever is read from it**, per
  `docs/wiki/practices/code-quality/react/custom-hooks/hook-result-binding.md`, so a member is never
  read directly off a hook call.

```typescript
// Correct: the member is used once, as the value the return hands back, and no name is bound.
public classify(path: string): ConflictClass {
  return this.analysisOf(path).kind;
}

// Disallowed: the member is bound to a name and then only returned.
public classify(path: string): ConflictClass {
  const { kind } = this.analysisOf(path);
  return kind;
}
```

## What the Destructuring Member Lint Decides

`larder/no-bound-member-off-call` enforces the rule in part, and it decides these shapes:

- A declarator, an assignment with `=` to a name or a pattern, or a class field, whose value is a
  member chained off a call, an awaited call, `new`, a tagged template or a dynamic import,
  `await load().detail` included, and a `length` read only where the chain is awaited
- A computed link with a non-literal key in such a chain, as in `load().pages[param]`
- A computed key below the first level of a declarator's pattern over a call

The remaining requirements bound what the lint does:

- **The lint fixes no shape but a declarator rooted in a call or an awaited call.**
- **The writer and the model hold every shape the lint does not decide, and the next six lines name
  them.**
- **A read behind optional chaining is the writer's and the model's**, as in `load()?.total`.
- **A parameter default is the writer's and the model's**, as in
  `signal = new AbortController().signal`.
- **A member chain that a TypeScript type wrapper (`as`, `satisfies`, `!`, a type assertion or an
  instantiation expression) wraps on a link of the chain or on an awaited call is the writer's and
  the model's**, as in `load().at(-1)!.name` or `(await load() as T).items`. A wrapper behind a
  method call, as in `(load() as T).at(-1).name`, is decided by the lint.
- **A chain holding a computed link with a numeric or string literal key is the writer's and the
  model's**, as in `load().rows[0]` or `load()['a-b']`.
- **A declarator whose binding carries a type annotation is the writer's and the model's.**
- **A capitalized module-scope constant whose name differs from the member's is the writer's and the
  model's**, exported or not.
