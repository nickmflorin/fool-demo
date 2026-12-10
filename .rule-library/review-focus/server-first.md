---
description:
  'A pass over each client-to-API interaction the diff or the plan adds, weighing it by whether the
  client sequences, tracks, identifies, cleans up, chooses a contract or classifies failure for
  something the server holds, or derives or converts what the API sends'
paths:
  - 'docs/engineering-journal/plans/**/*.md'
  - 'docs/engineering-journal/specs/**/*.md'
select:
  anticipates:
    - 'services/api/src/**/*.controller.ts'
    - 'services/api/src/**/*.resolver.ts'
    - '<react-workspace>/**/*.<typescript>'
    - 'packages/agents/scanner/**/*.ts'
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.server-first']
    severity:
      - when: ['**/*']
        min: 'fix'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/architecture/server-first.md'
      - 'docs/wiki/practices/code-quality/code-organization/module-depth.md'
      - 'docs/wiki/practices/code-quality/async-concurrency.md'
---

# Every Client-to-API Interaction Is Weighed for Server Authority

`docs/wiki/practices/architecture/server-first.md` has an author apply seven tests to a design
before it is written. This lens is the review's sweep of the same tests over what the diff or the
plan adds, so a thick client is caught while it has no callers to migrate. A client is any caller of
the API, defined by its role: the web loaders and components, the Scanner agent and the CLIs.

## What the Lens Covers

- Every endpoint, resolver or operation the diff or the plan adds or changes
- Every client call site the diff adds or changes
- Every step in a sequence of API calls that a plan or a specification describes, including a
  sequence the document implies by naming the calls without ordering them

Out of scope:

- Test files, in each language's convention
- Vendored and generated code, such as a generated client
- A call site or an endpoint the diff does not add or change
- How the requests a client still makes are ordered, which is
  `docs/wiki/practices/code-quality/async-concurrency.md`'s

## The Table Is Built Before Any Interaction Is Ruled On

One row per covered interaction, one column per question below, filled before a finding is written.
A cell holds `✓`, `-` where the question does not apply, or the finding in a few words:

```text
| Interaction          | One request | State       | Identity       | Observer | Contract | Failure | As sent      |
| -------------------- | ----------- | ----------- | -------------- | -------- | -------- | ------- | ------------ |
| checkout step        | 5 calls     | ✓           | ✓              | -        | ✓        | ✓       | ✓            |
| renew download link  | ✓           | Decodes exp | orderId passed | -        | ✓        | ✓       | ✓            |
| cancel order         | ✓           | ✓           | customerId     | Client   | ✓        | ✓       | Derives flag |
| plan: guest purchase | ✓           | ✓           | ✓              | -        | Two keys | Retries | ✓            |
```

The cells holding a finding reach the review. Where every cell is `✓` or `-`, the body's closing
table carries one row, `Server authority ✅`. A sweep whose table was never built is recorded as not
run.

## The Seven Questions

Each question is read against the code or the plan, never against a file's name or an operation's
title:

1. **One request per intent**: how many API calls does the user-visible intent make? A client that
   chains, fans out or merges two or more calls to do one thing fails, and so does a plan that names
   the calls as steps of the client's flow. Independent reads that the client composes into one view
   pass.
2. **State stays with the authority**: does the client compute or track what the server holds or
   could hold? Decoding an expiry, counting a lifetime, deciding that something ended, and a plan
   that says the server stores nothing the schema shows it does store, fail.
3. **Identity from the credential**: does a request carry an identifier that the credential already
   names? An identifier sent as an argument and then checked against the credential fails.
4. **The observer acts**: when the server can see a transition (a webhook, a disconnect, a timeout),
   who performs its consequences? Cleanup that the client sequences and the server could run on the
   event fails.
5. **One contract per client**: does a call site choose between credentials or transports? Each site
   carrying a policy decision fails.
6. **The server classifies failure**: does the client decide whether a failure is final or worth
   retrying? Retrying a refusal, or keeping a refresh loop on the call path, fails.
7. **The client reads the answer as sent**: does a client compute a fact or decide an outcome from
   the fields the server sends, or declare, map or convert its own form of a concept the contract
   defines? A second type with a converter for one concept fails, in the server too. Choosing the
   label, the icon or the format that displays a value as sent passes.

```text
Correct: the finding names the calls the client orders and the operation that would hold them.
  "[🔴 blocking] `startCheckout` calls `createCart`, `applyCoupon`, `reserveStock` and `chargeCard`
   in that order, and the order is repeated in the CLI. A failure after `reserveStock` leaves the
   stock held with no order, and only the client can release it. The sequence belongs behind one
   `placeOrder` operation on the server, so a step added to it reaches every client at once
   (docs/wiki/practices/architecture/server-first.md, One Request per Intent)."

Disallowed: the finding is a preference, names no calls, and offers no operation.
  "[🔴 blocking] This client feels heavy; consider moving some logic to the API."
```

## What Not to Raise

- **An interaction the diff or the plan did not add or change.** A thick client already on `main` is
  inventory for its own change.
- **Presentational state.** An open panel, focus, a selected tab and a draft not yet submitted are
  held by no service.
- **Optimistic UI.** A prediction of the server's answer, replaced by the answer, passes.
- **Streams and sockets.** A connection that is itself the contract has no request to count.
- **Independent reads composed for display.** Reads that do not depend on one another, which the
  client composes into one view, pass whichever service answers them.
- **What a checker reports.** A failing check is never a review comment, per
  `docs/wiki/practices/workflow/code-review.md`.

## Rating

Rated by consequence, from `fix` to `blocking`, as `docs/wiki/practices/workflow/code-review.md`
sets for every finding. A thick client costs every client that repeats it and every change that must
reach each repetition, which is a compounding cost, so every finding is at least `fix`, and it is
cheapest to remove while it is still a plan. A finding reaches `blocking` only where the review
states the harm that a reachable input produces.

| Finding                                                          | Rung  | Blocking when                                                            |
| ---------------------------------------------------------------- | ----- | ------------------------------------------------------------------------ |
| A client that sequences, fans out or merges calls for one intent | `fix` | A stop between two calls leaves state that only the client can repair    |
| A client that computes or tracks state the server holds          | `fix` | The client's copy decides a refusal or a grant the server would not      |
| An identifier sent that the credential already names             | `fix` | The server trusts the argument, so a caller can name another's resource  |
| Cleanup the client sequences that the server could run           | `fix` | A client that never runs it leaves state behind                          |
| A call site that chooses a credential or a transport             | `fix` | A choice sends a request under rights its case does not hold             |
| A client that classifies a failure as final or retryable         | `fix` | The guess retries a non-idempotent request or abandons a recoverable one |
| A client that derives from or converts what the API sends        | `fix` | The client's version shows or permits what the server's answer does not  |
