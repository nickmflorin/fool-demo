<!-- Generated from .rule-library/code-quality/error-handling/try-scope.md by `yarn rules:build` — edit the library file, never this one. Rule body: a1e1728daa6d -->

# Try Scope

Two kinds of failure reach a `catch`: an **expected** failure is one the code's contract admits (the
record is not there, the upstream refused, the input did not validate), and an **unexpected**
failure is a defect that should throw with the highest visibility available. A `catch` receives both
as `unknown`, and the shape of the handling decides whether the defect stays visible
(`docs/wiki/practices/code-quality/error-handling/index.md`).

A `try` block wraps the one statement expected to fail, and the handling of that failure lives apart
from the flow it protects.

Three neighboring subjects have pages of their own:

## One Expected Failure per `try`
- **Several statements share one `try` only when they are one operation with one failure mode (the writes of a transaction, a stream opened and read to its end), and even then the block holds the operation and nothing that merely follows it.**
- **The `let` a narrow inline `try` needs is the signal that the block wants to be a function of its own.**

## Several Expected Failures Are Several Blocks
- **Two calls that can each fail for their own reason are two `try` blocks, or two functions, never one block over both.**

## The Handler Lives Apart From the Flow
- **The main flow reads as the algorithm, and each expected failure is handled in a function whose name says what it does on failure.**
- **`return await` inside the `try` is required: a returned promise that is not awaited leaves the block before it settles, so the `catch` never sees the rejection.**
- **Where the caller needs the reason, the function returns a result (`docs/wiki/practices/code-quality/error-handling/result-pattern.md`), and the `catch` selects which expected error to return rather than collapsing them into one absence.**

## Write the `try` First
- **Write the `try` before the logic inside it, so "what has to be undone if this aborts?" is answered before there is anything to undo.**
- **Release a lock taken, a spinner shown or a temporary file created inside the block in `finally`, which runs on both paths.**

Full rule: .rule-library/code-quality/error-handling/try-scope.md
