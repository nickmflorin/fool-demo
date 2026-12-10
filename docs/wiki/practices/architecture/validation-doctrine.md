<!-- Rule-sync: d65368dcc040 -->

# The Validation Doctrine

Both sides of a boundary validate every input that crosses it, and a failure reaches the user only
where the client could not have known of it before the call. The client prevents what it can know
of, the server checks everything regardless, and a rejection the client should have prevented is a
defect to fix rather than a message to show.

## Definitions

A client is any caller of the api. For a frontend app, the client is also the browser side in front
of the app's own server, since the browser calls that server the way any caller calls the api.

A server is the api, and equally a frontend app's own server, its route actions and resource routes,
in front of its browser. The doctrine holds at both boundaries: between the browser and the app's
server, and between the app's server and the api.

## Why Both Sides Validate

The two sides validate for different reasons, and neither reason covers the other's:

- **The client validates for speed of feedback**: a check in the browser answers as the user types
  or submits, with no round trip, and the message sits beside the field that caused it
- **The server validates for safety**: it is reachable from the open internet, so anything can send
  it anything, and a request that never passed through the client's form arrives as readily as one
  that did

A client check alone leaves the server open to any caller that skips it. A server check alone makes
every mistake a round trip, and leaves the user reading a message the server composed for a form it
never saw. Where both sides can import one schema, as a frontend's form and its own server can, both
validate with the same declaration, so the two checks cannot drift apart.
[Form Build](../ui/forms/form-build.md) sets how a form declares that schema. The form and the
action in this page's examples share one invented schema:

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

## What the Client Prevents

The line between a failure the client prevents and one the user is told of is drawn by one question:
could the client have known of the failure before the call, from the input itself or from data it
already holds or loads for the page? Where it could, the client prevents it. Where only the server
holds the fact at the moment of the call, the failure is a refusal the user is told of.

The question sorts failures this way:

| Failure                                              | Could the client know? | What happens                        |
| ---------------------------------------------------- | ---------------------- | ----------------------------------- |
| An empty or malformed field                          | Yes, from the input    | The client's check stops the submit |
| An action the loaded role does not permit            | Yes, from loaded data  | The control is absent or disabled   |
| An action the state the page shows rules out         | Yes, from loaded data  | The control is absent or disabled   |
| An email another account already holds               | No                     | A declared refusal, with copy       |
| A version another writer moved since the page loaded | No                     | A declared refusal, with copy       |
| A quota or a balance spent since the page loaded     | No                     | A declared refusal, with copy       |

A control the page knows will fail is worse than no control: the user acts, waits for a round trip,
and learns what the page already knew. Hiding or disabling it costs nothing the server's check does
not already cover, since the server still refuses a caller that reaches the action another way.

## Why a Server-Side Rejection Is a Client Defect

A validation failure on the server, or a forbidden or unauthenticated answer to an action the client
offered under the role and the session the page loaded, means the client let through what it should
have stopped; a role or a session that changed since the page loaded is a fact only the server held.
Treating that answer as copy to show the user has three costs:

1. **Two sources of truth for a message**: the client's check and the server's answer each say what
   is wrong with the field, and the two drift as either changes
2. **Slow feedback made permanent**: a check the user could have had at once is moved behind a round
   trip, and nothing marks the gap as one to close
3. **An api shaped around one interface**: per-field messages and display copy in the api's answer
   bind the api to the form one app draws, and every other caller inherits a shape it cannot use

The server therefore logs such a rejection as an error, which makes the defect visible to the people
who can fix it, and answers with no more than the log needs. The user sees the one generic failure
the app shows for any failed call, and the fix goes into the client's validation or into what the
client offers. An app's answer to its browser for an unreadable submission, `{ invalid: true }` from
`answerInvalidSubmission`, is such a rejection.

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

### The App-Wide Exception

One app-wide place may still act on a standard error code, such as sending an unauthenticated caller
to sign in. It treats every endpoint alike, so it encodes nothing about any one endpoint and is not
the endpoint-specific branching that
[What an App Never Branches On](./data-exchange/refusals-and-standard-errors.md#what-an-app-never-branches-on)
bars.

## What Reaches the User

Only a fact the server alone holds reaches the user, and it reaches them as a refusal the endpoint
declares in its result union. The UI handles each declared refusal exhaustively, with copy keyed by
the operation's refusal codes, as
[Refusals and Standard Errors](./data-exchange/refusals-and-standard-errors.md) sets out, so a
refusal the api adds fails to compile until the UI has copy for it.

The declared refusals stay the set of things the client could not have known. A failure the client
could have prevented, declared as a refusal so the UI has something to show, turns a client defect
into api surface: every caller now handles a case the form should have made impossible.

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

## What the Doctrine Costs

The doctrine asks for a check on each side where one would run, and for the client to load what it
needs to decide which actions to offer. The schema a frontend's form and its server share keeps the
first cost to one declaration. The second is data the page needs in any case to draw the right
controls. A rejection the client missed shows the user a generic failure rather than a precise one,
and that loss is deliberate: the logged error is what gets the client fixed, and a precise message
would let the gap stand.

## How It Relates to Other Rules

[Server First](./server-first.md) keeps every decision about a fact with the service that holds it.
The doctrine does not move a decision to the client: the client prevents only what it can already
see, and the server still checks and decides everything.
[Validation Timing](../ui/forms/validation-timing.md) sets when a form's own check runs and leaves
the server's check authoritative, which the doctrine requires.

Existing code converts when a change edits it, never in a sweep, per
[Change Scope](../workflow/change-scope.md).
