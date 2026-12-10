<!-- Generated from .rule-library/architecture/server-first.md by `yarn rules:build` — edit the library file, never this one. Rule body: 11b7f5e130fc -->

# Server First

The service that owns a fact owns every decision about it, and its callers stay thin. Design each
feature so a client sends one request for one intent and renders the answer, and so the server
computes, tracks, sequences and classifies everything it holds or could hold.

- **A client is any caller of the API, defined by its role and never by where it runs.**
- **The authority is the service whose database or event stream holds the fact.**
- **This is `docs/wiki/practices/code-quality/code-organization/module-depth.md` at the network boundary.**
- **Each test below is asked of a design, a plan or a diff before it is written**, because a client that already sequences calls has callers of its own to migrate.
- **How a client orders the requests it still makes** is `docs/wiki/practices/code-quality/async-concurrency.md`.

## Test 7: The Client Reads the Answer as Sent
- **A client computes no fact from the fields the server sends.**
- **A client decides no outcome from them**, such as what an unreadable check permits.
- **A client declares no type, enum or schema of its own for a concept the contract defines.**
- **A client never maps, renames, re-wraps or converts a value of that concept.**
- **Moving a derivation to another module of the client leaves it in the client**, so it is deleted.
- **A concept with more than one case is sent as one discriminated union**, in which each case carries only its own data, so a client checks for no `null` and combines no fields.
- **Choosing the label, the icon or the format that displays a value as sent is presentation**, which stays in the client.

## Exceptions
- **Presentational state**: open panels, hover, focus, the selected tab and the local draft of a field the user has not submitted.
- **Optimistic UI**: a client's prediction of the server's answer, shown until the answer arrives and replaced by it.
- **Streams and sockets**, where the connection is itself the contract, such as a media connection or an event stream.
- **Independent reads composed for display**: reads that do not depend on one another, which the client composes into one view, whichever service answers them.

Full rule: .rule-library/architecture/server-first.md
