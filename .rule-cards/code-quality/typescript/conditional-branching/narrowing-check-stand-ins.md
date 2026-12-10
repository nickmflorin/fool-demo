<!-- Generated from .rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md by `yarn rules:build` — edit the library file, never this one. Rule body: 3400be1b30e1 -->

# Narrowing Check Stand-Ins

A narrowing check is branched on where it is made. Its result is never held in a boolean for a later
branch, and what it proved is never copied into a second local.

## No Booleans Standing In for a Narrowing Check
- **Do not assign the result of a narrowing check to a boolean and branch on the boolean where the check itself can be branched on.**
- **Take the discriminating fact itself as the parameter and test it once.**
- **A named intermediate value is right where it groups a long computation, or where the name states a fact the expression derives from one input, and never where it joins several inputs for a later condition.**

## No Local Standing In for a Narrowed Binding
- **Do not declare a local only to hold what a guard has already proved about a binding that is still in scope.**
- **Reject the invalid case and let the compiler narrow the original in place.**

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md
