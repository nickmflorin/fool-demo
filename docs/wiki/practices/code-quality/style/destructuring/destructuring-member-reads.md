<!-- Rule-sync: e6b880253bf1 -->

# Destructuring Member Reads

This page sets that a member of a call's result that is bound to a name is read by destructuring the
call, with the pattern nested where the member is nested, and that a member used once, directly, may
be read off the call.

## Content

A chain off a call hides that the call returned more. `useCatalogSearch().filters` shows one branch
of the result, so a reader who wants to know what else the hook offers has to leave the line. The
chain also writes a second statement's worth of reading into one: the reader walks the member path
off the call, then matches the pattern or the comparison against where that path ended. A pattern
that follows the result's shape does both at once, and a second member joins the same pattern rather
than taking a second call.

### What Belongs Here

This page decides how a member of a call's result reaches the code that reads it. It holds for every
call, and for a React hook in particular, because a hook's result is the value a component reads
members from.

### What Does Not

Three neighboring subjects have pages of their own:

- **A value already bound, which a function body never destructures**:
  [Variable Economy](../../variable-economy.md)
- **A pass-through prop, which is read off `props`**:
  [Prop Funneling](../../react/prop-funneling.md)
- **The name a destructured property takes**: [Destructuring Renames](./destructuring-renames.md)

## A Pattern Nests Where the Member Is Nested

The pattern repeats the path the result holds the member at, so the shape of the result stays
visible at the call:

```typescript
// Correct: the pattern nests where the member is nested.
const {
  filters: { subscription },
} = useCatalogSearch();

// Disallowed: the pattern reads a member chained off the call, so `filters` looks like the result.
const { subscription } = useCatalogSearch().filters;

// Disallowed: a plain binding reads the same chain, and the next member takes a second call.
const subscription = useCatalogSearch().filters.subscription;
```

## A Computed Key Stops at the Member's Parent

A pattern names members whose keys are written out. A computed key inside one sits where a name
would and pushes the binding after it, so the pattern stops at the parent and the key is read off
that binding:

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

## A Member Used Once, Directly, Is Read Off the Call

The pattern earns its place where a name is bound: it keeps the result's shape visible and lets a
second member join the same call. Where nothing is bound, because the member is the value a `return`
hands back, an argument or an operand, destructuring would add a name used once, which
[Variable Economy](../../variable-economy.md) refuses. The member is then read off the call:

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

A hook call is the exception, because
[Hook Result Binding](../../react/custom-hooks/hook-result-binding.md) binds every hook call as a
statement, so a member is never read directly off one.

## What Counts as a Call's Result

A `new` expression, a tagged template and a dynamic import each run code and hand back a value, so a
chain off any of them hides what else came back, as a chain off a call does:

```typescript
// Correct: the pattern reads the member of the constructed value.
const { signal } = new AbortController();

// Disallowed: the member is chained off `new` and bound to a name.
const signal = new AbortController().signal;
```

A member read off an awaited call, as in `await load().detail`, is destructured from the call
without the await, and the member is awaited afterwards, as in
`const { detail } = load(); await detail`.

## A Class Field Takes No Pattern

A field declaration names one member of the class and has no place for a pattern, so a member
chained off a call never initializes a field, apart from a synchronous `length` read, which needs no
pattern. The constructor assigns any other such field instead, either by destructuring the call or
by assigning the member straight to the property, which binds no name. A static field has no
constructor, so a `static {}` block assigns it:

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

## A Synchronous `length` Read Stays on the Chain

A pattern could bind a result's `length` only as `length`, which says nothing about what was
counted, or under an alias that nothing collides with, which
[Destructuring Renames](./destructuring-renames.md) forbids. Binding the result first adds a name
that is read once, only to be counted. A count chained off a synchronous call already says what was
counted, so it is bound as it is written, in a declarator, an assignment or a class field.

An awaited call is the case this page still sends through a name. Chaining off an `await` takes
parentheses that bury the one step that waits inside the expression, so the awaited result is bound
first:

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

The rule reaches a call's result and stops there. Beside the synchronous `length` read, three reads
stay allowed:

- **A member read inside an expression off a bound name**: the expression chains nothing off a call
- **A chained call**: a builder such as `rooms.query().orderBy('name')` calls a method on each
  result, and no pattern could say what that chain says
- **A member assigned to a property of an object**: `this.total = load().total` binds no name, so no
  pattern has a binding to introduce

## Applying the Convention

The rule governs a read written now and one a change already edits, per
[Change Scope](../../../workflow/change-scope.md).

The `larder/no-bound-member-off-call` lint rule enforces the page in part: it reports the bound
chains and the non-literal computed keys that syntax alone identifies, a `length` read only where
its chain is awaited, and it fixes no shape but a declarator rooted in a call or an awaited call. A
read directly off a hook call is reported by `larder/hook-result-binding`. The model and the Claude
review hold what the member-read lint does not decide:

- **A read behind optional chaining**, as in `load()?.total`: a pattern throws where the value it
  reads is nullish, so the rewrite takes a decision about the missing case
- **A parameter default**, as in `signal = new AbortController().signal`
- **A type wrapper on a link of the member chain or on an awaited call**, as in
  `load().at(-1)!.name` or `(await load() as T).items`: the wrapper is `as`, `satisfies`, `!`, a
  type assertion or an instantiation expression, and the lint decides a wrapper that sits behind a
  method call, as in `(load() as T).at(-1).name`
- **A computed link with a numeric or string literal key**, as in `load().rows[0]` or
  `load()['a-b']`, anywhere in the chain
- **A type annotation on a declarator's binding**, as in `const total: number = load().total`
- **A capitalized module-scope constant whose name differs from the member's**, as in
  `const Exchanges = load().items`, exported or not
