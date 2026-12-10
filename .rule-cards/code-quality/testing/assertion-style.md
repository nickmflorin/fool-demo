<!-- Generated from .rule-library/code-quality/testing/assertion-style.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0ae09b2c7c2c -->

# Assertion Style

## toStrictEqual, Never toEqual
- **Assert deep equality with `toStrictEqual`, never `toEqual`.**
- **`toStrictEqual` stays the only deep-equality spelling when the expected value is a containment matcher.**
- **New and modified code in a workspace with a recorded `toEqual` backlog satisfies `vitest/prefer-strict-equal` as though it were an error.**

## Assert the Shape Once, Not Field by Field
- **When only part of a value is the subject, make one assertion carrying exactly the fields under test, never a run of per-field `expect` lines.**
- **Use `expect.objectContaining` for a partial object and `expect.arrayContaining` for membership without order.**
- **Use the same shapes inside call assertions, keeping a mock expectation to the arguments that matter.**

## When the Full Value Is the Subject
- **Where a field outside the assertion is legitimate, use containment.**
- **Where an extra field is a defect, assert the full literal with `toStrictEqual` and no containment wrapper.**
- **A projection's spec pairs the full literal with a key-set assertion against the projection's declared key list.**

## Bind a Nested Matcher to `unknown`
- **Bind the matcher to a binding annotated `unknown`, and put the binding in the object.**
- **Declare the binding in the test that uses it, or once at module scope where several tests in a file expect the same matcher, named per `docs/wiki/practices/code-quality/style/variable-naming.md`.**
- **A matcher that is itself the expected value or an argument, as in `toStrictEqual(expect.objectContaining({ ... }))`, assigns nothing and needs no binding.**
- **A matcher nested in an object literal needs the binding, including one inside another matcher's object.**
- **Never cast the matcher or disable the rule to avoid the binding, per `docs/wiki/practices/code-quality/testing/safety-standards.md`.**
- **Workspaces with a recorded `no-unsafe-assignment` backlog grandfather the rule, and new and modified code satisfies it as though it were an error.**

## An Async Test Declares That It Asserts, Not How Many Times
- **Every `async` test body opens by declaring that assertions will run**, because `vitest/prefer-expect-assertions` sits at `error` in the shared config with `onlyFunctionsWithAsyncKeyword: true`.
- **Write `expect.hasAssertions()` unless the count is itself what the test is driving.**
- **Write `expect.assertions(n)` only where the number is the claim: a handler that must run exactly once per rejection, a callback that must fire for every item and for nothing else.**
- **The rule governs new and modified `async` tests.**

Full rule: .rule-library/code-quality/testing/assertion-style.md
