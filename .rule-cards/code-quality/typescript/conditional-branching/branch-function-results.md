<!-- Generated from .rule-library/code-quality/typescript/conditional-branching/branch-function-results.md by `yarn rules:build` — edit the library file, never this one. Rule body: ecef56fed6d0 -->

# Branch Function Results

A function a branch calls finishes that branch's work. Whether the work becomes a function at all is
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`'s.

## What an Extracted Function Takes and Returns
- **An extracted function returns the whole result of its branch**, never a value or a flag its caller tests again to learn which branch ran.
- **Never pass a flag parameter that makes the function decide again which path called it.**

## A Value for Every Case a Function Is Handed
- **A function returns a value on every path for the cases it is handed.**
- **A member whose whole answer is nothing returns `null` from its own `case`**, per `.rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md`, as a tier that shows no notice does.

## A Case Only the Function Can Learn
- **Where only the function can learn which case happened, it returns a union with one member per case**, per `.rule-library/code-quality/typescript/discriminated-unions.md`, and the caller dispatches over it with a `switch`.
- **The caller that acts on the cases merges the ones it treats alike, never the function that learned them.**
- **A caller that cannot act on a case returns it unchanged, never as a `null` of its own.**
- **`| null` stays for an absence with one meaning that the function is the first to learn**, per `.rule-library/code-quality/error-handling/result-pattern.md`.

## A Caller Tests the Outcome Its Next Step Claims
- **A caller whose next step claims the effect a call reports on tests that report before the step.**
- **A caller that tests one case of an outcome tests each other case its next step is wrong for.**
- **A caller whose next step claims nothing tests nothing**: a best-effort cleanup, an idempotent write, a log line.

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/branch-function-results.md
