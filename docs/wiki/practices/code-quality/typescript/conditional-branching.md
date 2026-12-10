<!-- Rule-sync: 608213d00c1d -->

# Conditional Branching

This page sets how conditional logic is structured so that neither the compiler nor the logic can
manufacture edge cases.

## Content

Conditional logic is minimal, non-redundant, and structured so that the states the code must handle
are exactly the states the program can produce. The smell this page removes is the **manufactured
branch**: a case that must be written, tested or suppressed only because of how the conditional was
written, even though it cannot actually happen. Branch on the discriminating fact itself, test it
once, and let the compiler's narrowing carry the result through the branch.

A manufactured branch is not free. It needs code that can never be exercised, so it either invites a
fallback value that masks real defects or sits as a branch no test can reach. Every one of them also
costs the reader: a structure that permits four combinations of which the logic produces two must be
re-derived by every person who edits it, and the deriving is exactly the work the compiler would
have done had the conditional been written on the facts directly.

### What Belongs Here

This page sets the structure of conditional logic, and argues one rule for each of its subjects:

1. **Narrowing Check Stand-Ins**: no boolean holds a narrowing check's result for a later branch,
   and no local copies a binding a guard has already narrowed
2. **Conditional Branching**: mutually exclusive branches form one structure, an early exit is an
   `if` block, and each decision is isolated rather than interleaved
3. **Exclusive Branch Paths**: a whole body that decides is a top-down tree of exclusive paths, so
   the combinations a reader holds at a line stay few and no operand is tested again by a sibling
4. **Case Stand-In Values**: a branch tests the original fact, and no case is stored as an empty
   value, in a local, a returned value, an argument or a field, for a later test to read back
5. **Branch Functions**: the three grounds that extract a branch's work into a function, and the
   shared step that may not be hoisted behind a joined test
6. **Branch Function Results**: a function a branch calls returns its branch's whole result, is
   handed only the members it has a result for, and returns a union where only it can learn the
   case, and its caller tests the outcome its next step claims

### What Does Not

Two neighboring subjects have pages of their own:

- **Compiler-verified dispatch over a finite type** (the record, annotated-return and `never`-guard
  ordering and validation at the boundary): [Exhaustiveness](./exhaustiveness.md)
- **The reading-cost levers on conditionals** (test length, operator mixing and nesting):
  [Readability](../readability.md)

## Narrowing Check Stand-Ins

<!-- Rule-sync: 3400be1b30e1 code-quality/typescript/conditional-branching/narrowing-check-stand-ins -->

A narrowing check is branched on where it is made, because the compiler narrows the value the check
tested and nothing else. A boolean that holds the check's result, or a local that copies what the
check proved, is a second name for one fact, and the two names can disagree in ways the logic never
produces. The rule
`.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md` states
both requirements.

### No Booleans Standing In for a Narrowing Check

Do not assign the result of a narrowing check to a boolean and branch on the boolean where the check
itself can be branched on.

The compiler is only half the argument. TypeScript does narrow through a `const`-assigned condition
in the scope that wrote it (control-flow analysis follows the alias), so the disallowed form often
compiles. The alias stops narrowing the moment it crosses any boundary: passed as an argument or a
prop, stored on an object, or bound with `let`. At that point the connection between the boolean and
the value it described is severed, and the code on the far side must re-test a fact its caller
already established.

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

The other half is redundancy, and it applies even where the alias narrows. The `(owner, hasOwner)`
pair manufactures a state: `hasOwner: true` with `owner: null` is representable, cannot happen, and
still must be accounted for at every call site. One fact now has two spellings, and every reader
must confirm they agree.

A named intermediate value is right where it groups a long computation, or where the name states a
fact the expression derives from one input. What is disallowed is the alias for a narrowing check
that something else re-tests or partially restates. The same limit bars a name that joins several
inputs for a later condition: such a name states no single fact, so each reader decodes which input
made it true, which is the defect argued in
[A Folded Condition Local Hides Its Causes](#a-folded-condition-local-hides-its-causes).

### No Local Standing In for a Narrowed Binding

A local can stand in for a narrowed binding the way a boolean stands in for a narrowing check: a
fresh local declared only to hold what a guard has already proved about a binding that is still in
scope. Reject the invalid case and let the compiler narrow the original in place; do not copy the
narrowed value into a second name.

The setup is an optional GraphQL argument that arrives as a `string` and has to be one of a finite
set before anything downstream may branch on it:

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

What makes the copy look necessary is a misreading of what a throwing guard leaves behind.
Control-flow analysis takes the **union of the paths that reach a statement**, so after an
`if (A && B) { throw }` the parameter is narrowed by the negation of the whole condition, not left
untouched: the `A`-false path contributes `null | undefined`, the `A`-true-`B`-false path
contributes the type predicate's _true_ branch (`ShippingSpeed`), and the join of the two is
`ShippingSpeed | null | undefined`. The second `if` narrows that to `ShippingSpeed`, so the literal
comparison inside it typechecks with no local at all.

The narrowing the compiler performs on the parameter is also strictly better than the one the copy
encodes. `speed: ShippingSpeed | undefined` erases the distinction between an argument that was
absent and one that was explicitly `null`, and it does so silently: the two collapse into the same
value at the point of assignment, so a later change that needs to tell them apart has to unpick the
whole shape. Narrowing in place keeps the input's own type, minus exactly what the guard ruled out.

## Mutually Exclusive Branches Form One Structure

When conditions exclude each other, write one chain (`if`/`else if`/`else`, or early returns), never
a sequence of independent `if` statements accumulating into a mutable local. The compiler cannot see
exclusivity across separate statements, so the accumulated value widens to `| undefined` and every
consumer must handle a case the logic already ruled out.

```typescript
// Disallowed: three independent ifs over conditions that exclude each other. The compiler cannot
// prove one always fires, so `label` is `string | undefined` at the return — an undefined
// manufactured by the structure — and each condition re-tests what the previous ones settled.
const getSessionLabel = (session: Session): string | undefined => {
  let label: string | undefined;
  if (session.endedAt !== null) {
    label = 'Ended';
  }
  if (session.endedAt === null && session.startedAt !== null) {
    label = 'In progress';
  }
  if (session.endedAt === null && session.startedAt === null) {
    label = 'Scheduled';
  }
  return label;
};
```

```typescript
// Correct: one structure, each fact tested once, and the annotated return type proves the result is
// always a `string`.
const getSessionLabel = (session: Session): string => {
  if (session.endedAt !== null) {
    return 'Ended';
  } else if (session.startedAt !== null) {
    return 'In progress';
  }
  return 'Scheduled';
};
```

The chained form also carries its exclusivity in its shape. Each `else if` states only the new fact,
because arriving there means every earlier test failed; the independent-`if` form has to restate
those failures by hand, and a later edit that changes one condition without its restatements
introduces the overlap the original author was avoiding.

## A Branch That Exits Is an `if` Block, Never a Ternary

A ternary chooses one value inline, and a branch that leaves the function in front of further work
is a different thing: it exits, and what follows it is the rest of the function. Folding that early
exit into a ternary makes it read as one value among two, hides that the further work runs only on
the other arm, and leaves no place to add a second early case without nesting. An `if` block with an
early `return` (or `throw`) names the exit where it happens, and the rest of the function reads
straight on.

A ternary that is the function's whole result, choosing between two values with no further work
behind either arm, stays. The `describeOwner` function in
[No Booleans Standing In for a Narrowing Check](#no-booleans-standing-in-for-a-narrowing-check) is
one, because neither of its arms exits in front of further work.

```typescript
// Disallowed: the early case is folded into a ternary, so the exit reads as one value among two.
const loadOf = (path: string): Load => {
  const entry = readEntry(path);
  return entry === undefined
    ? { availability: 'absent' }
    : { availability: 'present', entry: { ...entry, tags: entry.tags.map(normalizeTag) } };
};
```

```typescript
// Correct: the early case exits in its own block, and the rest of the function reads straight on.
const loadOf = (path: string): Load => {
  const entry = readEntry(path);
  if (entry === undefined) {
    return { availability: 'absent' };
  }
  const tags = entry.tags.map(normalizeTag);
  return { availability: 'present', entry: { ...entry, tags } };
};
```

## Decisions Are Isolated, Never Interleaved

Each branch structure carries one decision. Two decisions woven through one conditional (or one
decision split across a precomputed boolean and a later test that partially restates it) force the
reader to enumerate combinations the code never produces. Both forms below are the same page
component, over one props type in which the tracking may be absent:

```typescript
interface Tracking {
  readonly isDelayed: boolean;
  readonly events: readonly TrackingEvent[];
}

interface OrderPageProps {
  readonly locale: Locale;
  readonly order: Order;
  readonly tracking: Tracking | null;
}
```

```tsx
// Disallowed: `isTrackingOpen` restates half of the mount condition below it, so one decision
// (does the tracking render?) is spread across two overlapping conditionals. The structure permits
// states the logic cannot produce (`isTrackingOpen` true while unmounted), and the two paths are
// computed unconditionally for a branch that may never render.
const OrderPage: FC<OrderPageProps> = ({ locale, order, tracking }) => {
  const [isTrackingDismissed, setIsTrackingDismissed] = useState(false);
  const isTrackingOpen = tracking !== null && !isTrackingDismissed;
  const returnPath = orderReturnPath(locale, order.key);
  const supportPath = orderSupportPath(locale, order.key);

  return (
    <>
      {tracking !== null ? (
        <TrackingDialog
          isOpen={isTrackingOpen}
          onOpenChange={isOpen => {
            if (!isOpen) setIsTrackingDismissed(true);
          }}
          orderNumber={order.number}
          events={tracking.events}
          isDelayed={tracking.isDelayed}
          returnPath={returnPath}
          supportPath={supportPath}
        />
      ) : null}
      <OrderDetail order={order} />
    </>
  );
};
```

Reading the disallowed component means reconciling two conditionals that share a conjunct. The
reader has to decide whether a mounted dialog with `isTrackingOpen` false is meaningful or an
artifact, and whether `isTrackingOpen` can be true while the dialog is unmounted. Both questions
exist only because the decision was split; neither has a runtime answer worth knowing.

```tsx
// Correct: `tracking !== null` is tested once and narrows `tracking` for everything inside the
// branch; dismissal is the dialog's own open state, stated once; each path lives where it is used.
const OrderPage: FC<OrderPageProps> = ({ locale, order, tracking }) => {
  const [isTrackingDismissed, setIsTrackingDismissed] = useState(false);

  return (
    <>
      {tracking !== null ? (
        <TrackingDialog
          isOpen={!isTrackingDismissed}
          onOpenChange={isOpen => {
            if (!isOpen) setIsTrackingDismissed(true);
          }}
          orderNumber={order.number}
          events={tracking.events}
          isDelayed={tracking.isDelayed}
          returnPath={orderReturnPath(locale, order.key)}
          supportPath={orderSupportPath(locale, order.key)}
        />
      ) : null}
      <OrderDetail order={order} />
    </>
  );
};
```

The corrected form has one conditional per decision: mounting branches on `tracking !== null`, which
also narrows `tracking` for every prop read inside the branch, and openness is
`!isTrackingDismissed` alone: the `tracking !== null` conjunct in the original was the mount
condition restated, doing no work. Moving `returnPath` and `supportPath` into the branch is the
liveness half of the same cleanup: they were computed on every render for a branch that may never
render, and their declarations put two more lines between the reader and the structure of the
decision.

## Logic Shaped as a Tree of Exclusive Paths

<!-- Rule-sync: 2d85dd3ee77f code-quality/typescript/conditional-branching/exclusive-branch-paths -->

Write any function or method that decides something as a tree, whether it decides with an `if`, a
`switch`, a lookup, a ternary or an early return. The aim is that at every level a reader holds a
few simple paths, only one of which can run.

The cost this section minimizes is the scenario space: the number of combinations of cases a reader
must hold in mind at one line. Conditions tested side by side at one level multiply, because each
combines with every other, including combinations that can never happen. A condition tested inside a
branch only adds, because it applies to that branch alone, and the combinations the outer branch
ruled out never appear in the code.

### Nest Before Joining

Take three cases, A, B and C, where A involves sub-cases 1 and 2, B involves 1 and 3, and C involves
2 and 4. Handled separately, each case deals with its own two sub-cases inside its branch, which is
three branches of two. Handled flat at the top level, the same logic is six joined tests (A1, A2,
B1, B3, C2 and C4), each re-testing the outer fact, and the six combinations that never occur (A3,
A4, B2, B4, C1 and C3) are left for the reader to rule out by hand, because nothing in the code says
they cannot happen.

```text
Disallowed: six joined tests, and six combinations nobody wrote and nothing rules out.
  A and 1, A and 2, B and 1, B and 3, C and 2, C and 4

Correct: three forks, each testing only the sub-cases its case can have.
  A: 1, 2
  B: 1, 3
  C: 2, 4
```

Fork first on the fact that separates the work, handle each case wholly inside its branch, and test
a further fact only inside the branch where it matters. Nest any number of levels this way before
flattening anything into joined conditions. Indentation depth is not the cost, and the combinations
are, so a nested fork is never flattened into joined top-level tests to save an indentation level.
The rule `.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md`
states this as _Nest Before Joining_.

### Branches at Each Level

Settle the tree before writing the body: list the facts it decides on, and fork first on the one
that splits the work the most. Test each later fact only inside the branch that needs it, so each
level forks on one fact into mutually exclusive paths. The top level matters most, because all the
code below carries every combination left open there. Inside a nested branch the fact that selected
it is settled, so the code there reads only what is still open. A tree that stores a case in a value
and tests the value later has undone that settling, which
[Case Stand-In Values](#case-stand-in-values) argues.

### Sibling Branches Partition One Fact

The branching statements of one block are mutually exclusive and exhaustive, so every input takes
exactly one of them. The form that breaks this is a flat run of sibling `if` statements whose tests
overlap: one operand, such as a nullable value or a mode, appears in several of them, each time
joined with a different second fact. No single statement then says what an input does, and the
reader collects every test that names the operand, works out which combinations each admits, and
checks by hand that no input satisfies two of them or none.

The requirement is decidable from a diff, and the section _Sibling Branches Are Exclusive_ of
`.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md` states it.
An operand in the tests of two sibling statements, where either joins it with another operand, is
the violation. The function forks on that operand once and tests every other fact inside the branch
it applies to. A run of exits that each test one operand alone is one chain and is no violation,
because arriving at a later test already means every earlier one failed.

```typescript
// Disallowed: two siblings test `address`, one of them joined with another fact.
if (address === null && order.isRush) {
  return skipped(order);
}
if (address === null) {
  return held(order);
}
if (order.isRush) {
  return sendNow(order, address);
}
return queue(order, address);

// Correct: `address` forks once, and the rush fact is tested inside each branch.
if (address === null) {
  return order.isRush ? skipped(order) : held(order);
}
return order.isRush ? sendNow(order, address) : queue(order, address);
```

### The Listed Patterns Are Instances

Overlapping siblings and a record read as the pivot are instances of one defect: a structure that
makes cases multiply or overlap. A record keyed by a finite type is never the pivot, which
[Exhaustiveness](./exhaustiveness.md) argues. Folded locals and stand-in locals are instances of a
second defect, which [Case Stand-In Values](#case-stand-in-values) holds to its own question.

No list can name every shape the first defect takes, so code that fits none of the patterns is still
held to the question the section opens with. A writer asks how many combinations a reader holds at a
line, and whether another structure holds fewer. The rule
`.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md` states this
as _The Listed Patterns Are Instances_.

### What Is Not a Violation

Two shapes resemble a disguised branch and are not violations, as the section _What Is Not a
Violation_ of the rule
`.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md` states:

- **A guard clause that exits on an original condition**: it tests a parameter, a field or the
  result of a call that is the first to learn the condition, where that value first matters, and it
  leaves the function there, so several of them may open a function, since each removes a case from
  everything below it. A guard on an empty value that stands in for a case an earlier test knew is
  no such guard, and [Case Stand-In Values](#case-stand-in-values) argues it
- **A value computed before a pivot that is real on every path**: a loaded row or a parsed input is
  needed whichever branch runs, and it never stands for a condition that did not apply

## Case Stand-In Values

<!-- Rule-sync: 659e37ee5f07 code-quality/typescript/conditional-branching/case-stand-in-values -->

A case an earlier test already knew is never written into a value for a later test to read back,
wherever the value travels. The rule
`.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md` states the
requirements. This section argues why a branch tests the original fact, how far the ban reaches, why
the code is rewritten rather than patched, and which values are not stand-ins.

### A Branch Tests the Original Fact

A case stored as an empty value loses which test produced it. A `null`, a `false`, an empty
collection or a default carries no record of the test that wrote it, so the later test can ask only
whether the value is empty. Two causes that produce the same empty value then take the same path,
and the code that needs to tell them apart tests the original input a second time, or cannot tell
them apart at all.

```typescript
// Disallowed: `carrier` is `null` for two causes, an order with no address and an address no
// carrier serves, and it is tested and then used. The later test reads `order.address` again to
// tell the two causes apart.
const quote = async (order: Order): Promise<Quote> => {
  const carrier = order.address === null ? null : await carriers.serving(order.address);
  if (carrier === null) {
    return order.address === null ? pickupQuote(order) : unserviceable(order);
  }
  return shippingQuote(order, carrier);
};

// Correct: each fact is tested where the code first has it, and each case's work sits in its
// branch. The lookup's miss is a fact of the data, tested once.
const quote = async (order: Order): Promise<Quote> => {
  if (order.address === null) {
    return pickupQuote(order);
  }
  const carrier = await carriers.serving(order.address);
  if (carrier === null) {
    return unserviceable(order);
  }
  return shippingQuote(order, carrier);
};
```

The reader pays the same cost from the other side. To learn which cases reach a line behind the
later test, a reader traces the value back through every assignment that could have written it. A
case added later joins the same empty value and nothing fails to compile, so the code behind the
later test runs for a case its author never saw.

Testing the fact that tells the cases apart, where the code first has it, keeps each case in the
branch that learned it. Where a function holds both the input that decided a case and a value that
case produced, the test reads the input.

### The Ban Reaches Every Place a Value Travels

A stand-in does the same damage in a local, a returned value, an argument or a field, so the ban
reaches all four. A ban that stopped at locals, exempting a value that is rendered, passed on or
returned and every guard on a call's result, would leave the decision free to cross a call. A
function could return `null` for several cases, its caller could test the `null` and return a `null`
of its own, and the pattern could repeat several layers deep. Each function would be a legal tree
taken alone, while the decision made at the bottom is re-derived at every layer above it.

A value that is tested and then used on its real side is the same stand-in. Its real side is data,
but its empty side exists only to be tested, so the test still decodes a case an earlier test knew.
A guard tests an original condition only where it reads a parameter, a field or the result of a call
that is the first to learn the condition.

```typescript
// Disallowed: each function is a legal tree taken alone, and the `null` decided in `rateOf` is
// decided again in `quoteOf` and a third time in `checkout`.
const rateOf = (order: Order): Rate | null =>
  order.address === null ? null : rates.to(order.address);

const quoteOf = (order: Order): Quote | null => {
  const rate = rateOf(order);
  return rate === null ? null : quoted(order, rate);
};

const checkout = (order: Order): Receipt => {
  const quote = quoteOf(order);
  if (quote === null) {
    return pickup(order);
  }
  return shipped(order, quote);
};

// Correct: the address is tested once, where the code first has it, and no layer below returns a
// `null` for a layer above to read back.
const checkout = (order: Order): Receipt => {
  if (order.address === null) {
    return pickup(order);
  }
  return shipped(order, quoted(order, rates.to(order.address)));
};
```

### Each Cause Is a Named Member

One empty value that stands for two causes sends both down one path, as `carrier` does in `quote`
above. Two empty values written to tell two causes apart do no better. A `null` beside an
`undefined`, or a `null` beside a `true`, separates the causes, but neither value says which cause
it is, so every reader learns the code from the function that wrote them, and a third cause has no
value left to take. A union with one member per cause carries the name with the value, and a
`switch` over it fails to compile when a cause is added.

```typescript
// Disallowed: `null` says no code was entered and `undefined` says the code matched no coupon, and
// nothing in either value says so.
const couponOf = async (cart: Cart): Promise<Coupon | null | undefined> => {
  if (cart.code === null) {
    return null;
  }
  return coupons.find(cart.code);
};

// Correct: each cause is a named member, so a reader of the result sees what happened.
type CouponLookup =
  | { readonly kind: 'applied'; readonly coupon: Coupon }
  | { readonly kind: 'none' }
  | { readonly kind: 'unknown'; readonly code: string };

const couponOf = async (cart: Cart): Promise<CouponLookup> => {
  if (cart.code === null) {
    return { kind: 'none' };
  }
  const coupon = await coupons.find(cart.code);
  if (coupon === undefined) {
    return { kind: 'unknown', code: cart.code };
  }
  return { kind: 'applied', coupon };
};
```

The requirement reaches the values the code writes. An input whose own type tells an absent value
from an explicit `null`, as an optional parameter that also accepts `null` does, arrives that way,
so the two are data and the code tests them as it finds them.

### Code That Stores a Case Is Rewritten

Code that stores a case for a later test is rewritten rather than patched, because a patch adds one
more case to a value that already stands for several. The rewrite takes these steps, reordering and
re-nesting the statements wherever the branches need it:

1. Fork at the test that produced the empty value
2. Move the work that sat behind the later test into the branches
3. Test each further fact inside the branch it matters to
4. Delete the later test

The rewrite accepts more indentation and a call repeated in each branch that shares work. Both cost
less than what they replace: a reader at a line behind the later test holds every combination of the
facts above it, and a reader inside a branch holds only what that branch left open. Shared work
becomes a function each branch calls, per
[When a Branch's Work Becomes a Function](#when-a-branchs-work-becomes-a-function), and where the
empty value came from a function, the rewrite crosses the call into that function, per
[What a Branch Function Takes and Returns](#what-a-branch-function-takes-and-returns).

The `ship` function below stores the case twice, as a hold and then as a standing hold, and its
rewrite forks at the flag that produced the first:

```typescript
// Disallowed: the flag becomes a hold or `null`, the hold becomes a standing hold or `null`, and
// the one decision is made last, by a test of what two transforms left.
type Hold = 'fraud' | 'stock';

const HoldOfFlag: Record<'review' | 'short', Hold> = { review: 'fraud', short: 'stock' };

// Returns null for a 'stock' hold once the order is restocked.
declare const standingHoldOf: (hold: Hold, order: Order) => Hold | null;

const ship = (order: Order): Shipment => {
  const hold = order.flag === null ? null : HoldOfFlag[order.flag];
  const standingHold = hold === null ? null : standingHoldOf(hold, order);
  if (standingHold !== null) {
    return refused(standingHold);
  }
  return dispatched(order);
};

// Correct: each level forks on one fact, and each path returns its whole result.
const ship = (order: Order): Shipment => {
  if (order.flag === null) {
    return dispatched(order);
  }
  switch (order.flag) {
    case 'review':
      return refused('fraud');
    case 'short': {
      if (order.isRestocked) {
        return dispatched(order);
      }
      return refused('stock');
    }
  }
};
```

### A Folded Condition Local Hides Its Causes

A local whose initializer joins several inputs (with `&&`, `||`, `??` or a ternary), and whose every
reader is a condition, reaches the reader as one value standing for several causes. Each later
condition has to decode which input made it true or false, so the reader evaluates the conditions
against every combination of the inputs that the fold hid. The rule bans the local whatever the
number of conditions that read it: two readers are the same pivot taken twice. Testing the raw
inputs at the branch keeps each fact where its behavior happens.

```typescript
// Disallowed: `isHeld` folds two inputs, and two later conditions each decode it again.
const isHeld = carrier === null || order.isFlagged;
if (isHeld && order.isPrepaid) {
  return refundQueued(order);
}
if (isHeld) {
  return held(order);
}

// Correct: each input is tested at the branch, and the prepaid fact is tested inside the held case.
if (carrier === null || order.isFlagged) {
  if (order.isPrepaid) {
    return refundQueued(order);
  }
  return held(order);
}
```

A boolean derived from one input by a computation is not this local, because its name states one
fact. The stand-in local is the same defect in another form: a ternary, a `&&`, a `??` or a
conditional `await` gives a local a real value on one path and `null`, `undefined` or `false` on the
other, and a later test reads its empty side, so two different reasons for one exit reach the reader
as one value.

### The Listed Forms Are Instances

A ternary that passes `null` through to a call, a helper that returns an empty value only to be
tested and a folded condition local are instances of one defect: a case a test knew, written into a
value that no longer names it and read back by a later test. No list names every shape the defect
takes, so code that fits none of the listed forms is still held to that question, as the rule
`.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md` states.

### What Is Not a Stand-In

A value is a stand-in only where it carries a case an earlier test knew and no longer names it, so
four kinds of value that resemble one are not:

- **A value that still names every case**: a union with one member per case, which a later `switch`
  dispatches over. A function that decides and returns such a union has made the decision once, so a
  test of its result loses nothing the function knew
- **An absence that is a fact of the data**: a lookup that found nothing, a filter that matched
  nothing, an optional field or a nullable column. The absence is the first place the code learns
  the fact, so testing it is testing the original fact, once, and the code branches there, as the
  carrier lookup in `quote` does
- **An input whose own type tells an absent value from an explicit `null`**: an optional parameter
  that also accepts `null` arrives carrying both, so neither was written to stand for a case
- **A derived value that is data**: a label every reader renders, a total every reader computes
  with, a row every reader stores. No reader tests it to learn a case, so nothing decodes it,
  whatever it was derived from

### A Change That Adds a Case Converts the Stand-In

A change that would add a case, a cause or a test to a stand-in converts the stand-in instead,
together with every function the value passes through. Those functions are layers the change passes
through, which [Change Scope](../../workflow/change-scope.md) brings into conformance with the
change, so the conversion is part of the requested work rather than a sweep beside it. Left in
place, the stand-in takes on one more cause at each change, and each cause is one more case every
reader behind its test has to rule out.

## When a Branch's Work Becomes a Function

<!-- Rule-sync: b1f9c0564d10 code-quality/typescript/conditional-branching/branch-functions -->

Inline is the default for the work inside a branch, and a test that matters to one branch is nested
in it. A function is extracted only on one of three grounds, and each of them removes a combination
or a duplicate without joining the paths back into one test. The part rule
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md` states them.

### Three Grounds for a Function

Three grounds earn an extracted function:

1. **Shared by paths**: several paths, at any nesting level and not necessarily adjacent, repeat the
   same logic or the same pattern differing only in a value, a member or a narrowed type
2. **A clean seam**: the caller needs only the function's inputs and its result, and nothing about
   how the result is produced
3. **A value per path**: a function returning from each path replaces a local declared and
   reassigned along the paths

A nested test that meets none of the three may stay inline, and extracting it is allowed and never
required. A function name is a cost of its own, since the reader leaves the branch to learn what the
name hides, and that cost buys nothing where the nested test is short and clean. The sharing ground
is also how shared work is removed without merging the paths back into one top-level test, which is
the hoist the next subsections rule out. What the extracted function takes and returns is
[What a Branch Function Takes and Returns](#what-a-branch-function-takes-and-returns).

### A Shared Step Is Called, Never Hoisted

A step that several branches share is a small function, and each branch that needs it calls it. The
section _No Hoisted Shared Step_ of the branch-functions rule rules out the other way of removing
the repetition, which is to write the step once outside the branches, behind a test that joins their
conditions. The hoisted form looks shorter and costs the partition. Its test restates the conditions
of the branches it serves, so an edit to one branch's condition has to be repeated in the joined
test, and a branch added later misses the step unless its author finds the test and extends it.

The repeated call carries neither risk, because the step sits inside the branch that needs it and a
reader of that branch sees everything the branch does.

```typescript
// Disallowed: the audit entry is written once, behind a test that joins two branches' conditions.
if (refund.isPartial) {
  debit(refund);
} else if (refund.isDisputed) {
  openDispute(refund);
}
if (refund.isPartial || refund.isDisputed) {
  audit(refund);
}

// Correct: each branch that needs the entry calls the shared function itself.
if (refund.isPartial) {
  debit(refund);
  audit(refund);
} else if (refund.isDisputed) {
  openDispute(refund);
  audit(refund);
}
```

### A Clean Seam Is Worth a Function

A function earns its name where its caller cares only about what goes in and what comes out. The
caller then supplies the inputs and handles the result, and the stretch of work behind the seam
leaves the caller's scope. A body that is doing a great deal often holds such a stretch, and that
stretch is the one to extract, rather than every phase or every branch.

Take a function of several hundred lines whose top level carries many guards testing the same few
inputs, a pair of local aliases that only rename a value already in scope, and one early-exit block
written out in full four times. No reader can trace an input through it, because every condition can
read every local. The defect is the shared scope and the repeated tests, and the cure is a stretch
with a clean seam extracted, the repeated block called from each path, and the guards forked once.
Nothing in that cure requires every phase to become a function.

Nested forks stay readable inline. Testing a second fact inside the branch it applies to adds a
level of indentation, which [Readability](../readability.md) weighs, but it removes combinations,
and combinations cost the reader more than depth does. A branch that holds a fork of its own may
stay in place, and a function is called for once it meets one of the three grounds.

### A Value per Path Replaces a Reassigned Local

A local declared once and reassigned along each path makes the reader track which assignment ran
last, and it leaves a state that no path produces if a path forgets to assign. A function that
returns the value from each path removes the local, and each path states its own result.

```typescript
// Disallowed: `label` is declared once and reassigned along each path.
const labelOf = (session: Session): string => {
  let label = 'Scheduled';
  if (session.endedAt !== null) {
    label = 'Ended';
  } else if (session.startedAt !== null) {
    label = 'In progress';
  }
  return label;
};

// Correct: each path returns its value, so nothing is reassigned.
const labelOf = (session: Session): string => {
  if (session.endedAt !== null) {
    return 'Ended';
  }
  if (session.startedAt !== null) {
    return 'In progress';
  }
  return 'Scheduled';
};
```

## What a Branch Function Takes and Returns

<!-- Rule-sync: ecef56fed6d0 code-quality/typescript/conditional-branching/branch-function-results -->

A function a branch calls finishes that branch's work, so its caller has nothing left to decide
about the case. The rule
`.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md` states the
requirements, and whether the work becomes a function at all is argued in
[When a Branch's Work Becomes a Function](#when-a-branchs-work-becomes-a-function).

### What an Extracted Function Takes and Returns

An extracted function returns the whole result of its branch. One that returns a value or a flag for
its caller to test only moves the decision somewhere else. A shared function takes what differs
between its callers as a parameter, such as the value, the member or the narrowed type each branch
has already settled. It never takes a flag that makes it work out again which branch called it,
because that puts the combinations back inside the function.

```typescript
type Channel = 'email' | 'sms';

// Disallowed: the flag makes the shared function decide again which case called it.
const send = (notice: Notice, { isEmail }: SendOptions): Receipt =>
  recorded(notice, isEmail ? mailer.send(notice.email) : texter.send(notice.phone));

const notify = (channel: Channel, notice: Notice): Receipt => {
  switch (channel) {
    case 'email':
      return send(notice, { isEmail: true });
    case 'sms':
      return send(notice, { isEmail: false });
  }
};

// Correct: each case hands the shared step what its branch has already settled.
const notify = (channel: Channel, notice: Notice): Receipt => {
  switch (channel) {
    case 'email':
      return recorded(notice, mailer.send(notice.email));
    case 'sms':
      return recorded(notice, texter.send(notice.phone));
  }
};
```

### A Value for Every Case a Function Is Handed

A function that returns `null` for the members it does not serve makes its caller test the `null` to
learn what the function's own `switch` already knew. To tell those members apart, the caller then
tests the input again, so one decision is made three times: in the function, at the `null` and at
the second test. Typing the parameter to the members the function serves, per
[Exhaustiveness](./exhaustiveness.md), moves the fork to the caller, which makes it once and calls
the function only from the members it has a result for.

A member whose whole answer is nothing is a different thing, and it keeps the `null` that
[Exhaustiveness](./exhaustiveness.md) gives it: a tier that shows no notice returns `null` from its
own `case`. That `null` means the same thing for every member that returns it, and the caller uses
it as it stands. What separates the two is the work behind the test. Where a member's own work sits
behind a test of the `null`, the `null` is hiding that member, and the fork belongs in the caller.

```typescript
type Payment =
  | { readonly kind: 'card'; readonly card: Card }
  | { readonly kind: 'credit' }
  | { readonly kind: 'invoice' };

// Disallowed: `chargeOf` is handed every payment and returns `null` for the two it has no charge
// for, so `settle` tests the `null` and then the payment again, to learn what the `switch` inside
// `chargeOf` already knew.
const chargeOf = (payment: Payment, order: Order): Charge | null => {
  switch (payment.kind) {
    case 'card':
      return cardCharge(payment.card, order.total);
    case 'credit':
    case 'invoice':
      return null;
  }
};

const settle = (payment: Payment, order: Order): Receipt => {
  const charge = chargeOf(payment, order);
  if (charge === null) {
    return payment.kind === 'invoice' ? invoiced(order) : credited(order);
  }
  return charged(order, charge);
};

// Correct: the caller forks on the payment once, and the card case calls a function that is handed
// the card alone and returns a charge on every path.
const settle = (payment: Payment, order: Order): Receipt => {
  switch (payment.kind) {
    case 'card':
      return charged(order, cardCharge(payment.card, order.total));
    case 'credit':
      return credited(order);
    case 'invoice':
      return invoiced(order);
  }
};
```

### A Case Only the Function Can Learn

Where only the function can learn which case happened, the function returns a union with one member
per case, per [Discriminated Unions](./discriminated-unions.md), and the caller dispatches over it
with a `switch`. A `null` returned for several cases makes every caller above it merge them: the
caller that receives it cannot tell the cases apart, so it can only pass on a `null` of its own, and
the merge travels up every layer. A caller that cannot act on a case therefore returns the member
unchanged, so the case reaches the layer that acts on it with its name intact. The caller that acts
on the cases merges the ones it treats alike, never the function that learned them, so a case added
to the union fails to compile until that caller places it.

```typescript
// Disallowed: `null` merges an item that is out of stock with one that is discontinued, which only
// the stock lookup tells apart, so `order` cannot say which happened.
const reserve = async (item: Item): Promise<Hold | null> => {
  const stock = await warehouse.stockOf(item.id);
  if (stock.isDiscontinued || stock.count === 0) {
    return null;
  }
  return warehouse.hold(item.id);
};

const order = async (item: Item): Promise<Confirmation> => {
  const hold = await reserve(item);
  if (hold === null) {
    return unavailable(item);
  }
  return confirmed(item, hold);
};

// Correct: each case the lookup learned is a member, and the caller that acts on them dispatches.
type Reserved =
  | { readonly kind: 'discontinued' }
  | { readonly kind: 'held'; readonly hold: Hold }
  | { readonly kind: 'outOfStock' };

const reserve = async (item: Item): Promise<Reserved> => {
  const stock = await warehouse.stockOf(item.id);
  if (stock.isDiscontinued) {
    return { kind: 'discontinued' };
  }
  if (stock.count === 0) {
    return { kind: 'outOfStock' };
  }
  return { kind: 'held', hold: await warehouse.hold(item.id) };
};

const order = async (item: Item): Promise<Confirmation> => {
  const reserved = await reserve(item);
  switch (reserved.kind) {
    case 'discontinued':
      return withdrawn(item);
    case 'held':
      return confirmed(item, reserved.hold);
    case 'outOfStock':
      return backordered(item);
  }
};
```

`| null` stays where the absence has one meaning that the function is the first to learn, per
[The Result Pattern](../error-handling/result-pattern.md). Such a `null` merges nothing, and its
caller never has to test the input again to learn what it means.

### A Caller Tests the Outcome Its Next Step Claims

A caller that ignores a call's report is the reverse of a stand-in: the function carried the case
correctly, and the caller dropped it. A write that answers whether it recorded anything has told its
caller something, and a caller that never reads the answer goes on as though the write always
succeeded. Such a report is not the flag an extracted function may not return: that flag only says
which branch ran, which the caller already knew, and the report says what the function's own effect
did, which only the function can learn.

```typescript
// Disallowed: `appendNote` answers false where the draft closed before the write, and the reply
// says the note was saved.
await drafts.appendNote(draftId, note);
return saved(note);

// Correct: the reply claims the write, so the write's answer is tested before it.
if (!(await drafts.appendNote(draftId, note))) {
  return draftClosed(draftId);
}
return saved(note);
```

The harm sits in the next step. A step that claims an effect, such as a reply that an item was saved
or a mark that work was processed, tells the user or a later job something the code does not know to
be true when the call's report went unread. The caller then branches on the case it was handed, per
the rule `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`,
and each other case its next step is wrong for is a case it tests as well.

The test is what the next step claims, never the return type alone. A caller whose next step depends
on nothing the call reports reads nothing and writes no extra code to say so, which keeps a
best-effort cleanup, an idempotent write and a log line as they are. A promise that is deliberately
not awaited carries a `void`, one of the forms `@typescript-eslint/no-floating-promises` accepts:
the rule is enforced as an error in `tooling/eslint/src/configs/base/typescript.mjs`, so that `void`
answers the linter and is not a violation of this requirement.

## Finite Types Have Their Own Rule

When the value branched on is a **finite** type (a literal union, an `enum`, a discriminated union's
tag other than a boolean one), the dispatch must additionally be compiler-verified over every
member, with its own ordered preference of forms; both are set out in
[Exhaustiveness](./exhaustiveness.md) and are not repeated here. The two compose: exhaustiveness
picks the dispatch form over the finite type, and this page governs the shape of every conditional
around it, so the dispatch is reached with each fact tested once and no manufactured states. A
branch that exists only to satisfy a structure (rather than a member of the type) is this page's
concern; a member of the type left unhandled is exhaustiveness's.

## Applying the Convention

The rule governs new code and deliberate restructures. Parts of this repository predate it; do not
sweep existing conditionals as a side effect of unrelated work. When a conditional is already being
added, moved or rewritten, bring it into conformance as part of that change. The rule does not reach
a test file: a `*.test.*` or `*.spec.*` file is outside it.

## Further Reading

TypeScript's official documentation on
[narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html), including the
control-flow analysis of aliased conditions that decides where an assigned boolean still narrows.
