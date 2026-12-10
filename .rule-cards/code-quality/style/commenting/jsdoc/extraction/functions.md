<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/extraction/functions.md by `yarn rules:build` — edit the library file, never this one. Rule body: d83e5a58e1b5 -->

# Functions

This rule applies extraction to a named function, the target for an explanation that introduces a
piece of logic, whether three lines inside a body or one statement inside a handler. The gate is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`.

## The Explanation Names the Function
- **Extract the logic that a comment introduces into a named function.**

## One Statement Is Enough to Extract
- **A single statement under a comment is extracted too.**
- **A one-line function is no argument against extraction.**

## Naming It Is Part of the Extraction
- **The name carries the intent and the doc carries the why.**

## Where the Extracted Function Lives
- **An extracted function is module-local by default, declared in the same file directly above its first use.**
- **An extraction performed to satisfy this rule never widens the surface on its own.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/extraction/functions.md
