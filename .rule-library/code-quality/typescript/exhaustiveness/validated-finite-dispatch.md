---
description:
  'An untrusted value is validated into its finite set before any dispatch, and a few handled
  members share one early answer for the rest'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing.exhaustiveness', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/exhaustiveness.md -->

# Validated Finite Dispatch

<!-- illustrative-names: @larder/api-contract @larder/lib -->

This rule governs a dispatch on a value that can fall outside the members handled, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

## Untrusted Input: Validate First, Then Dispatch

- **An untrusted value that is supposed to be a member of a finite set (a form field, a query
  parameter, a route param, an environment value, a webhook event name) is handled in two stages, in
  this order, never merged.**

1. **Validate first, exit early.** Narrow the raw value with the type guard derived from its
   members; the failure branch exits at once with the boundary's failure shape, before any dispatch
   logic.
2. **Dispatch exhaustively on the narrowed union**, where every branch is compiler-verified.

```typescript
// Disallowed: the trailing 400 absorbs BOTH garbage input AND any member later added to the set, so
// adding 'archived' to the union compiles and silently 400s real requests.
const view = String(new URL(request.url).searchParams.get('view'));
if (view === 'summary') return loadSummary(request);
if (view === 'detailed') return loadDetailed(request);
throw data('Unknown view.', { status: 400 });
```

```typescript
// Correct: the guard owns the failure exit, the switch owns the members, and the annotated return
// type excluding `undefined` makes an unhandled member a compile error. The guard is built by the
// `enumGuard` factory from `@larder/lib/typeguards`, never written out.
export enum OrdersView {
  Summary = 'summary',
  Detailed = 'detailed',
}

export const isOrdersView = enumGuard(OrdersView);

export const loader = async ({ request }: Route.LoaderArgs): Promise<OrdersViewData> => {
  const view = new URL(request.url).searchParams.get('view');
  if (!isOrdersView(view)) {
    throw data('Unknown view.', { status: 400 });
  }

  switch (view) {
    case OrdersView.Summary:
      return loadSummary(request);
    case OrdersView.Detailed:
      return loadDetailed(request);
  }
};
```

- **The guard takes the raw value.** Never coerce before validating, as
  `String(searchParams.get('view'))` does: the raw `string | null` of a query parameter, or
  `FormDataEntryValue | null` of a form field, goes straight into the guard as `unknown`.
- **The failure exit is the boundary's, before the dispatch and in its own statement.**
  - **A route loader throws or returns a response under 400 for a value outside the set.**
  - **A route action parses its submission with its form's schema, the field a `z.enum` of the set,
    and a failed parse answers through `answerInvalidSubmission(parsed.error)` from
    `@larder/api-contract/client`, as `{ invalid: true }` under 400**, per
    `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
  - **A controller throws the framework's HTTP exception.**
  - **An internal seam reached with a value from outside throws a `TypeError` naming what was
    expected and what arrived.**
  - **Configuration read at boot throws.**
- **Write no `default` and no `assertNever`.** Every case returns and the annotated return type
  excludes `undefined`, so an added member already fails to compile, and a runtime throw after the
  guard guards against nothing the boundary has not refused. An `assertNever` observed doing real
  runtime work is evidence the upstream validation is missing.
- **The enum and the guard live in a hyphen-case `lib` module** rather than the route file.
- **A control that sets the value references a member** as `value={OrdersView.Summary}`, never the
  wire string.

```tsx
// app/domain/orders/views.ts
// Correct: the enum and its guard sit in a module of their own, away from the route.
export enum OrdersView {
  Summary = 'summary',
  Detailed = 'detailed',
}

export const isOrdersView = enumGuard(OrdersView);

// app/components/OrdersViewSelect.tsx
import { OrdersView } from '~/domain/orders/views';

// Correct: the control imports the member, so a rename reaches it and nothing repeats the string.
const SummaryOption: FC = () => <option value={OrdersView.Summary}>Summary</option>;

// Disallowed: the wire string is repeated, so a renamed member leaves this control setting a view
// the guard now refuses.
const SummaryOption: FC = () => <option value='summary'>Summary</option>;
```

## A Few Members Handled, and One Answer for the Rest

- **A function whose contract is "these members, and one answer for every other member" of a finite
  union, and whose caller cannot narrow before calling, runs in the two stages of _Untrusted Input:
  Validate First, Then Dispatch_.**
- **Declare the handled members once, and derive the guard from that declaration.** The declaration
  is an `as const` array constrained with `satisfies readonly Parent[]`, with the type derived from
  it, or the keys of the lookup record. Adding a handled member is then one edit, and the compiler
  carries it to the dispatch.

1. **Exit early for every other member.** The guard tests whether the value is a handled member, and
   the function returns the one answer the rest take, in its own statement, before the dispatch. The
   early exit is the only place the other members are answered.
2. **Dispatch exhaustively over the handled set**, through a lookup record typed
   `Record<Handled, T>` (never `Partial`), or a `switch` over the narrowed value with no `default`.

- **A `default` that returns a real value, and a `Partial` record read with `??`, stay disallowed in
  this form.**

```typescript
import type { Node } from 'estree';

import { enumGuard } from '@larder/lib/typeguards';

// Disallowed: the `default` answers every other node type with a real value, so a type that needed
// a case of its own compiles and silently reads as `null`.
export const rootNameOf = (node: Node): null | string => {
  switch (node.type) {
    case 'Identifier':
      return node.name;
    case 'MemberExpression':
      return rootNameOf(node.object);
    default:
      return null;
  }
};

// Correct: the handled types are declared once and the guard is built from them, the early exit is
// the one place the rest are answered, and the `switch` has no `default`, so a type added to
// `RootBearingTypes` fails to compile until it has a case.
const RootBearingTypes = [
  'Identifier',
  'MemberExpression',
] as const satisfies readonly Node['type'][];

const isRootBearingType = enumGuard(RootBearingTypes);

export const rootNameOf = (node: Node): null | string => {
  if (!isRootBearingType(node.type)) {
    return null;
  }
  switch (node.type) {
    case 'Identifier':
      return node.name;
    case 'MemberExpression':
      return rootNameOf(node.object);
  }
};
```

- **The form applies only where any member can arrive and the caller cannot narrow first.** Where
  the caller can narrow, type the parameter as the handled members, per _A Function Is Typed Against
  the Members It Handles_ in `.rule-library/code-quality/typescript/exhaustiveness.md`.
- **The size of the union is not the test.** The test is that every member outside the handled set
  takes one answer by contract; where the rest need different answers, each is dispatched on its
  own.
