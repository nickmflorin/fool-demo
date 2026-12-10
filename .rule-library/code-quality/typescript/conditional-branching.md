---
description:
  'Conditional logic tests each discriminating fact once, in one structure per decision, and has no
  branch that cannot happen'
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

# Conditional Branching

Conditional logic is minimal, non-redundant, and structured so that no branch exists only because of
how the conditional was written: a state the structure permits but the logic cannot produce. Branch
on the discriminating fact itself, test it once, and let the compiler's narrowing carry the result.
The shape of a whole function or method body that decides is
`.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md`, a value
standing in for a case is
`.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`, a boolean or
a local standing in for a narrowing check is
`.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md`, when a
branch's work becomes a function is
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`, and what that
function takes and returns is
`.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`.

## Mutually Exclusive Branches Form One Structure

- **When conditions exclude each other, write one chain (`if`/`else if`/`else`, or early returns),
  never a sequence of independent `if` statements accumulating into a mutable local, whose value
  widens to `| undefined`.**

When conditions exclude each other, write one chain (`if`/`else if`/`else`, or early returns), never
a sequence of independent `if` statements accumulating into a mutable local, whose value widens to
`| undefined`.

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

## A Branch That Exits Is an `if` Block, Never a Ternary

- **Never fold an early exit in front of further work into a ternary; write it as an `if` block with
  an early `return` (or `throw`).** A ternary that is the function's whole result, choosing between
  two values with no further work behind either arm, as `describeOwner` does, stays.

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

- **Each branch structure carries one decision.**
- **Never weave two decisions through one conditional, or split one across a precomputed boolean and
  a later test that partially restates it.**

Each branch structure carries one decision. Never weave two decisions through one conditional, or
split one across a precomputed boolean and a later test that partially restates it. Both forms below
are the same component over one props type, in which the tracking may be absent:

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

## Finite Types Have Their Own Rule

- **When the value branched on is a finite type (a literal union, an `enum`, a discriminated union's
  tag other than a boolean one), the dispatch must additionally be compiler-verified over every
  member.**
- **This rule still governs every conditional around the dispatch.**

When the value branched on is a **finite** type (a literal union, an `enum`, a discriminated union's
tag other than a boolean one), the dispatch must additionally be compiler-verified over every
member, with its own ordered preference of forms; both are set out in
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md` and are not repeated here. This rule
still governs every conditional around the dispatch.

## Applying the Convention

The reading-cost levers on conditionals (test length, operator mixing, nesting) are
`docs/wiki/practices/code-quality/readability.md`.
