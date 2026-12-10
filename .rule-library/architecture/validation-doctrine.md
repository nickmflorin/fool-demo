---
description:
  'The client and the server each validate every input; the client prevents every failure it could
  know of, a server-side rejection of one is a client defect shown as the generic failure, and only
  a fact the server alone holds reaches the user, as a declared refusal'
paths:
  - 'services/api/src/**/*.<typescript>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
  anticipates: ['<react-router-app>/**/*.<typescript>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries', 'security.input', 'ux.feedback']
  - type: 'hold'
    severity: 'warn'
    when:
      'adding or changing a form, input validation, a call that mutates, or what the UI shows when a
      request is refused or fails'
---

<!-- Parity: keep in sync with docs/wiki/practices/architecture/validation-doctrine.md -->

# The Validation Doctrine

Both sides of a boundary validate every input that crosses it, and a failure reaches the user only
where the client could not have known of it before the call.

- **A client is any caller of the api.** For a frontend app, the client is also the browser side in
  front of the app's own server.
- **A server is the api, and equally a frontend app's own server (its route actions and resource
  routes) in front of its browser.**

## Validation on Both Sides of a Boundary

- **The client and the server each validate every input, and neither stands in for the other.**
- **The client validates before it calls**, for fast interactive feedback, and makes sure as far as
  it can that what it sends is correct, cleaned and will not fail on the server.
- **The server validates and authorizes every request it receives, whatever sent it**, because it is
  reachable from the open internet.
- **Where both sides can import one schema, as a frontend's form and that app's own server can, both
  validate with that one declaration.** How a form declares it is
  `.rule-library/ui/forms/form-build.md`.

The form and the action in this page's examples share one invented schema:

```typescript
// app/domain/orders/schemas.ts
export const OrderNoteSchema = z.object({ body: z.string().trim().min(1).max(2000) });
```

```typescript
// app/routes/resources/resources.orders.notes.ts
// Disallowed: the action passes the submission on unread, so the api is the first to validate it.
export const action = async ({ params, request }: Route.ActionArgs) =>
  addOrderNote({
    note: Object.fromEntries(await request.formData()),
    orderId: params.orderId,
    request,
  });

// Correct: the action validates with the form's own schema before it calls the api.
export const action = async ({ params, request }: Route.ActionArgs) => {
  const parsed = OrderNoteSchema.safeParse(Object.fromEntries(await request.formData()));
  return parsed.success
    ? addOrderNote({ note: parsed.data, orderId: params.orderId, request })
    : operationResponse(answerInvalidSubmission(parsed.error));
};
```

## Failures the Client Prevents

- **The test is whether the client could have known of the failure before the call**, from the input
  itself or from data it already holds or loads for the page. Where it could, the client prevents
  the failure. Where only the server holds the fact at the moment of the call, the failure is a
  refusal, per _Facts Only the Server Holds_ below.
- **A client never offers an action it knows the user may not perform or that cannot succeed.**
  Where a role the page loaded, or a state the page shows, rules the action out, the control is
  absent or disabled, and no call is made.
- **A field the client can check is checked by the client, and the message the user reads comes from
  the client's own check.**
- **Being unable to prevent a failure is never a reason to drop the server's check, and the server's
  check is never a reason to drop the client's.**

```tsx
// Disallowed: a viewer is offered the cancel control, and the server's forbidden answer is shown as
// copy written for it.
const OrderActions: FC<OrderActionsProps> = ({ answer, order }) => (
  <>
    <CancelOrderButton orderId={order.id} />
    {answer?.error?.codes.includes(StandardErrorCode.Forbidden) && (
      <Alert>Only the order's owner can cancel it.</Alert>
    )}
  </>
);

// Correct: the server sends whether the user may cancel the order, so a viewer sees no control,
// and any failed call shows the one generic failure.
const OrderActions: FC<OrderActionsProps> = ({ answer, order }) => (
  <>
    {order.canCancel ? <CancelOrderButton orderId={order.id} /> : null}
    {answer?.error === undefined ? null : <GenericFailure />}
  </>
);
```

## Server-Side Rejections the Client Should Have Prevented

- **A validation failure on the server, and a forbidden or unauthenticated answer to an action the
  client offered under the role and the session the page loaded, each mean the client let through
  what it should have stopped.** A role or a session that changed since the page loaded is a fact
  only the server held.
- **The server logs such a rejection as an error, and the fix is made in the client's validation or
  in what the client offers.**
- **The user is shown the one generic failure the app shows for any failed call.** The UI renders no
  field message, no specific copy and no specific state from the rejection, and never branches on
  it.
- **The server owes the client no answer shaped for display for such a rejection**: no per-field
  messages and no user-facing copy. It reports enough for the log.
- **An app's answer to its browser for an unreadable submission is such a rejection.** That answer
  is `{ invalid: true }`, which `answerInvalidSubmission` builds per
  `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`. The browser side
  treats it as it treats `error`.
- **One app-wide place may act on a standard error code that it treats alike for every endpoint**,
  such as sending an unauthenticated caller to sign in. That place is not the endpoint-specific
  branching that _What an App Never Branches On_ in
  `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md` bars.

```tsx
// Disallowed: the form posts what the user typed, and renders a field message from the action's
// invalid answer.
const OrderNoteForm: FC<OrderNoteFormProps> = ({ orderId }) => {
  const fetcher = useFetcher<AddOrderNoteAnswer>();
  return (
    <fetcher.Form action={`/resources/orders/${orderId}/notes`} method='post'>
      <textarea name='body' />
      {fetcher.data?.invalid === undefined ? null : <p>Enter a note.</p>}
      <button type='submit'>Add Note</button>
    </fetcher.Form>
  );
};

// Correct: the form validates with the schema the action validates with, and shows the generic
// failure for an invalid answer as for an error.
const OrderNoteForm: FC<OrderNoteFormProps> = ({ orderId }) => {
  const fetcher = useFetcher<AddOrderNoteAnswer>();
  const form = useForm({ defaultValues: { body: '' }, resolver: zodResolver(OrderNoteSchema) });
  const submit = form.handleSubmit(note =>
    fetcher.submit(note, { action: `/resources/orders/${orderId}/notes`, method: 'post' }),
  );
  return (
    <form onSubmit={submit}>
      {/* ... */}
      {fetcher.data?.invalid === undefined && fetcher.data?.error === undefined ? null : (
        <GenericFailure />
      )}
      <button type='submit'>Add Note</button>
    </form>
  );
};
```

## Facts Only the Server Holds

- **Only a fact the server alone holds reaches the user, and it reaches them as a declared
  refusal.** Such facts include a value that must be unique (an email already taken), a version
  another writer moved (a stale generation), a state another user changed since the page loaded, and
  a quota or a balance.
- **Such an outcome is a refusal the endpoint declares in its result union, and the UI handles each
  one exhaustively, with copy keyed by the operation's refusal codes**, per
  `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
- **A failure the client could have prevented is never declared as a refusal to give the UI
  something to show.**

```typescript
// app/domain/customers/update-copy.ts
// Disallowed: a malformed email is checkable in the form, so declaring it a refusal only gives the
// UI copy for a failure the client should have prevented.
export const UpdateCustomerRefusalCopy = {
  [RefusalCode.CustomerEmailMalformed]: 'customers.emailMalformed',
  [RefusalCode.CustomerEmailTaken]: 'customers.emailTaken',
} as const satisfies Record<RefusalCodeOf<UpdateCustomerAnswer>, string>;

// Correct: whether the email is taken is known only to the server at the moment of the call, so it
// is the one declared refusal, with copy of its own.
export const UpdateCustomerRefusalCopy = {
  [RefusalCode.CustomerEmailTaken]: 'customers.emailTaken',
} as const satisfies Record<RefusalCodeOf<UpdateCustomerAnswer>, string>;
```

## Applying the Convention

- **Existing code converts when a change edits it, never in a sweep**, per
  `docs/wiki/practices/workflow/change-scope.md`.
