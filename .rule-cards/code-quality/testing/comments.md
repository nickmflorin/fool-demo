<!-- Generated from .rule-library/code-quality/testing/comments.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7f3dbe121c5c -->

# Comments in a Spec File

A spec file takes no comment, and a doc only where a constraint is both non-obvious and unstated by
the code. A test's meaning is carried by the title (the behavior), a named declaration (what a value
is) and the `expect` (the outcome). A comment in a spec is a sentence one of those should have
carried, and the repair is the title, the name or the assertion, never the comment.

This narrows `docs/wiki/practices/code-quality/style/commenting/comments.md` inside a spec file. Its
third exemption admits a comment documenting a test case's context where nothing in the test can
carry it; in a spec file something always can, so the exemption's bar is never met and the comment
is not written.

## The Three Shapes That Are Out
- **Never write `// Arrange`, `// Act` or `// Assert`.**
- **Never write a comment above a mock, a `beforeEach` or a fixture.**
- **Never write a comment restating the expectation beneath it.**

## Where a Constraint Goes
- **A fixture value that carries a constraint the code does not state goes on a named constant as a doc, at the top of the spec, where every case that uses the value meets it.**
- **Put no block on a `describe`, an `it`, a test component, a fixture or a factory; a block on any of them is deleted, not improved.**
- **A doc that survives is held to every rule in `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`.**

## Applying the Convention
- **A case a change touches loses all of its comments, `// Arrange` labels and narrated fixtures included, not only those on the lines it edits.**

Full rule: .rule-library/code-quality/testing/comments.md
