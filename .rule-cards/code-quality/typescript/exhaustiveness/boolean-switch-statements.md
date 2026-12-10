<!-- Generated from .rule-library/code-quality/typescript/exhaustiveness/boolean-switch-statements.md by `yarn rules:build` — edit the library file, never this one. Rule body: ebcf8f40aa7a -->

# Boolean Switch Statements

A `boolean` is branched on with an `if` or a ternary. It is not one of the finite types that
`.rule-library/code-quality/typescript/exhaustiveness.md` dispatches over, and no form it allows
puts a boolean in a `switch`.

- **Never write a `switch` over a boolean value, with no exception.**
- **Never write `switch (true)` or `switch (false)` with a condition under each `case`.**
- **Never write a `switch` over a nullable boolean, such as `boolean | null`, either: test `null` or `undefined` in a guard of its own, then branch on the boolean that is left.**

Full rule: .rule-library/code-quality/typescript/exhaustiveness/boolean-switch-statements.md
