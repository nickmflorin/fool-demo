---
description:
  'A function a branch calls returns the whole result of its branch: a value on every path for the
  members it is handed, a union where only it can learn the case, and never a value or a flag its
  caller tests again; a caller tests the outcome its next step claims'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.complexity', 'simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/conditional-branching.md -->

# Branch Function Results

A function a branch calls finishes that branch's work. Whether the work becomes a function at all is
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`'s.

## What an Extracted Function Takes and Returns

- **An extracted function returns the whole result of its branch**, never a value or a flag its
  caller tests again to learn which branch ran. A function's report on what its own effect did, such
  as whether a write recorded anything, is no such flag, and "A Caller Tests the Outcome Its Next
  Step Claims" below governs it.
- **Never pass a flag parameter that makes the function decide again which path called it.**
  Parameterize it by what differs: the value, the member or the narrowed type its branch has already
  settled.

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

## A Value for Every Case a Function Is Handed

- **A function returns a value on every path for the cases it is handed.** Where it would return
  `null` for members it has no result for, leaving its caller to do those members' work behind a
  test of the `null`, its parameter is typed to the members it serves, per "A Function Is Typed
  Against the Members It Handles" in `.rule-library/code-quality/typescript/exhaustiveness.md`, and
  the caller's branch calls it only from those members.
- **A member whose whole answer is nothing returns `null` from its own `case`**, per
  `.rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md`, as a tier
  that shows no notice does. That `null` means one thing for every member that returns it, and no
  member's own work sits behind a test of it.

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

## A Case Only the Function Can Learn

- **Where only the function can learn which case happened, it returns a union with one member per
  case**, per `.rule-library/code-quality/typescript/discriminated-unions.md`, and the caller
  dispatches over it with a `switch`.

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

- **The caller that acts on the cases merges the ones it treats alike, never the function that
  learned them.**
- **A caller that cannot act on a case returns it unchanged, never as a `null` of its own.**
- **`| null` stays for an absence with one meaning that the function is the first to learn**, per
  `.rule-library/code-quality/error-handling/result-pattern.md`. A function that returns such a
  `null`, whose caller never tests the input again, is not a violation.

## A Caller Tests the Outcome Its Next Step Claims

- **A caller whose next step claims the effect a call reports on tests that report before the
  step.** A reply that says an item was recorded, and a mark that says work was processed, are such
  steps, and a write's answer on whether it recorded anything is the report.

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

- **A caller that tests one case of an outcome tests each other case its next step is wrong for.**

```typescript
type Stored = 'duplicate' | 'stored' | 'tooLarge';

declare const store: (file: Upload) => Promise<Stored>;

// Disallowed: only the duplicate is tested, so a file that was too large is reported as attached.
const attach = async (file: Upload): Promise<Reply> => {
  const stored = await store(file);
  if (stored === 'duplicate') {
    return alreadyAttached(file);
  }
  return attached(file);
};

// Correct: every case the reply would be wrong for is tested before it.
const attach = async (file: Upload): Promise<Reply> => {
  switch (await store(file)) {
    case 'duplicate':
      return alreadyAttached(file);
    case 'stored':
      return attached(file);
    case 'tooLarge':
      return rejected(file);
  }
};
```

- **A caller whose next step claims nothing tests nothing**: a best-effort cleanup, an idempotent
  write, a log line. A `void` that marks a promise as deliberately not awaited stays.

```typescript
// Disallowed: the cleanup's answer changes nothing the caller does next, and it is tested anyway.
if (!(await uploads.discardTemp(uploadId))) {
  return cancelled();
}
return cancelled();

// Correct: nothing the caller does next depends on the cleanup's answer, so it is not read.
await uploads.discardTemp(uploadId);
return cancelled();
```

## Applying the Convention

- **New code conforms, and an existing function converts in a change that already edits it, never in
  a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**
