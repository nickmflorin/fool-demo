<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md by `yarn rules:build` — edit the library file, never this one. Rule body: a4fe8937dea2 -->

# Finite Dispatch Statements

This rule governs an `if` chain or a `switch` that dispatches over a finite type, under
`.rule-library/code-quality/typescript/exhaustiveness.md`.

A dispatch over a finite type never takes a catch-all form.

A `default` over a finite type exists only to prove exhaustiveness with a `never` assertion, and
never produces a real value.

An `if`/`else if` chain is admissible only where neither a lookup record nor a `switch` can express
the dispatch, and only when it ends in `return assertNever(value)` (the helper under Approach 3).
The assertion is required rather than preferred, because only a `switch` covering the union earns
the compiler's check from its own cases.

- **Never write an `if`/`else if` chain with no `else`, which falls off the end into an implicit `undefined`.**
- **Never write an `if`/`else if` chain ending in an unconditional `return`, or in an `else` producing a real value.**
- **Never write a `switch` whose `default` returns, renders or throws a real value.**
- **List the labels of cases that share one body together and write the body once**, as `case 'active': case 'pending': return 'open';`, never the same body under each case, and leave a body that reads the switched object under its own label, because each label narrows it differently.

## The Gate on the `never` Guard
- **Write a `default` only when the branch structure fails both questions below.**
- **Delete the `default` if every case can `return`, `throw` or `continue` and the function is annotated with a return type excluding `undefined`.**
- **Use a record where the dispatch can be one.**
- **Keep the `default` of a `switch` that pins an earlier guard clause, whatever the two questions answer**, because the guard is unpinned without it, per `.rule-library/code-quality/typescript/exhaustiveness/finite-member-comparisons.md`.

## Approach 2: Annotate a Return Type That Excludes `undefined`
- **Move the conditional into its own function, annotate a return type excluding `undefined`, and dispatch with a `switch` carrying no `default`.**
- **An annotation of `string | undefined` reintroduces the fallthrough.**
- **When a member produces nothing, annotate `| null` and `return null` from that member's own `case`.**
- **Never annotate `| undefined`, and never `return null` from a trailing branch.**
- **Return the assertion and take no `else`, because `no-else-return` is `error` in `tooling/eslint/src/configs/base/core.mjs`.**
- **An inline `const _exhaustive: never = value` belongs only to a `void` switch (Approach 3, form 2).**
- **In React, a choice of what to render by a member is a record of components keyed by the union, never a function that switches on the member and returns a node**, per `.rule-library/code-quality/react/render-functions-are-components.md`.
- **A dispatch in a component that produces a value, such as a class list or a label, takes this approach, and its annotation excludes `undefined` even where the prop it feeds accepts `undefined`.**

## Approach 3: `switch` With a `never` Guard
- **Use this approach only where the gate is met.**
- **Reach for `assertNever` only after extraction has been tried and failed.**
- **Use `assertNever` wherever the enclosing context can call it.**
- **Use an inline `never` binding where the switch produces nothing and there is nothing to throw.**
- **Brace the `default` that holds the inline `never` binding, and give the binding a leading underscore.**
- **Import `assertNever` from `@larder/lib/typeguards` (`packages/library/src/typeguards/assert-never.ts`) and never declare a copy.**
- **A `default` never absorbs future members and never throws a generic error.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/finite-dispatch-statements.md
