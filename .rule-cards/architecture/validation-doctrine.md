<!-- Generated from .rule-library/architecture/validation-doctrine.md by `yarn rules:build` — edit the library file, never this one. Rule body: d65368dcc040 -->

# The Validation Doctrine

Both sides of a boundary validate every input that crosses it, and a failure reaches the user only
where the client could not have known of it before the call.

- **A client is any caller of the api.**
- **A server is the api, and equally a frontend app's own server (its route actions and resource routes) in front of its browser.**

## Validation on Both Sides of a Boundary
- **The client and the server each validate every input, and neither stands in for the other.**
- **The client validates before it calls**, for fast interactive feedback, and makes sure as far as it can that what it sends is correct, cleaned and will not fail on the server.
- **The server validates and authorizes every request it receives, whatever sent it**, because it is reachable from the open internet.
- **Where both sides can import one schema, as a frontend's form and that app's own server can, both validate with that one declaration.**

## Failures the Client Prevents
- **The test is whether the client could have known of the failure before the call**, from the input itself or from data it already holds or loads for the page.
- **A client never offers an action it knows the user may not perform or that cannot succeed.**
- **A field the client can check is checked by the client, and the message the user reads comes from the client's own check.**
- **Being unable to prevent a failure is never a reason to drop the server's check, and the server's check is never a reason to drop the client's.**

## Server-Side Rejections the Client Should Have Prevented
- **A validation failure on the server, and a forbidden or unauthenticated answer to an action the client offered under the role and the session the page loaded, each mean the client let through what it should have stopped.**
- **The server logs such a rejection as an error, and the fix is made in the client's validation or in what the client offers.**
- **The user is shown the one generic failure the app shows for any failed call.**
- **The server owes the client no answer shaped for display for such a rejection**: no per-field messages and no user-facing copy.
- **An app's answer to its browser for an unreadable submission is such a rejection.**
- **One app-wide place may act on a standard error code that it treats alike for every endpoint**, such as sending an unauthenticated caller to sign in.

## Facts Only the Server Holds
- **Only a fact the server alone holds reaches the user, and it reaches them as a declared refusal.**
- **Such an outcome is a refusal the endpoint declares in its result union, and the UI handles each one exhaustively, with copy keyed by the operation's refusal codes**, per `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
- **A failure the client could have prevented is never declared as a refusal to give the UI something to show.**

## Applying the Convention
- **Existing code converts when a change edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.

Full rule: .rule-library/architecture/validation-doctrine.md
