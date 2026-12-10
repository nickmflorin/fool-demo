<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness/validated-finite-dispatch.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3e3fcc10c647 -->

# Validated Finite Dispatch

This rule governs a dispatch on a value that can fall outside the members handled, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

## Untrusted Input: Validate First, Then Dispatch
- **An untrusted value that is supposed to be a member of a finite set (a form field, a query parameter, a route param, an environment value, a webhook event name) is handled in two stages, in this order, never merged.**
- **Validate first, exit early.**
- **Dispatch exhaustively on the narrowed union**, where every branch is compiler-verified.
- **The guard takes the raw value.**
- **The failure exit is the boundary's, before the dispatch and in its own statement.**
- **A route loader throws or returns a response under 400 for a value outside the set.**
- **A route action parses its submission with its form's schema, the field a `z.enum` of the set, and a failed parse answers through `answerInvalidSubmission(parsed.error)` from `@larder/api-contract/client`, as `{ invalid: true }` under 400**, per `.rule-library/architecture/data-exchange/refusals-and-standard-errors.md`.
- **A controller throws the framework's HTTP exception.**
- **An internal seam reached with a value from outside throws a `TypeError` naming what was expected and what arrived.**
- **Configuration read at boot throws.**
- **Write no `default` and no `assertNever`.**
- **The enum and the guard live in a hyphen-case `lib` module** rather than the route file.
- **A control that sets the value references a member** as `value={OrdersView.Summary}`, never the wire string.

## A Few Members Handled, and One Answer for the Rest
- **A function whose contract is "these members, and one answer for every other member" of a finite union, and whose caller cannot narrow before calling, runs in the two stages of _Untrusted Input: Validate First, Then Dispatch_.**
- **Declare the handled members once, and derive the guard from that declaration.**
- **Exit early for every other member.**
- **Dispatch exhaustively over the handled set**, through a lookup record typed `Record<Handled, T>` (never `Partial`), or a `switch` over the narrowed value with no `default`.
- **A `default` that returns a real value, and a `Partial` record read with `??`, stay disallowed in this form.**
- **The form applies only where any member can arrive and the caller cannot narrow first.**
- **The size of the union is not the test.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/validated-finite-dispatch.md
