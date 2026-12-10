<!-- Generated from .rule-library/code-quality/check-tables.md by `yarn rules:build` — edit the library file, never this one. Rule body: dbe3eba96eaf -->

# Check Tables

Write a function that tests several conditions and collects what each one finds (validation errors,
advisories, a classification, a set of messages) as a table of checks and one pass over it:

- **Declare the context once as a named type**, holding everything any check reads, so every check is a function of the same input.
- **Declare each case as an element of a module-scope array typed with a `Check<Context>` interface.**
- **Run the table with one declarative pass**, a `flatMap` that returns `[message(context)]` for a case that applies and `[]` for one that does not, in a single helper.
- **Never write the cases as a `for` loop, a `forEach`, or a run of `if` statements that push to an array.**
- **A check that differs by a member of a closed set sits in a `Record<Member, readonly Check<…>[]>` keyed by the whole set**, or in an exhaustive `switch`, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`, never behind a ternary or a `===` comparison.
- **A plain `map`, `filter` or `reduce` over data that has no cases to name is not a table.**

Full rule: .rule-library/code-quality/check-tables.md
