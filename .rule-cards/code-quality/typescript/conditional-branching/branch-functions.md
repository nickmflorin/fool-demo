<!-- Generated from .rule-library/code-quality/typescript/conditional-branching/branch-functions.md by `yarn rules:build` — edit the library file, never this one. Rule body: b1f9c0564d10 -->

# Branch Functions

The work inside a branch stays inline by default, and a nested test is written in the branch it
matters to. A function is called for on three grounds, each of which keeps the combinations a reader
holds at a line small without joining the paths back together. An extraction on none of them is
allowed and never required.

## Three Grounds for a Function
- **Extract one function where several paths, at any nesting level and not necessarily adjacent, repeat the same logic or the same pattern differing only in a value, a member or a narrowed type.**
- **Extract a function where the caller needs only its inputs and its result and nothing about how the result is produced.**
- **Return a value from each path of a function, in place of a local declared and reassigned along the paths.**
- **A nested test that meets none of the three grounds may stay inline in its branch.**

## What an Extracted Function Takes and Returns
- **What a function a branch calls takes and returns is `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.**

## No Hoisted Shared Step
- **A step several paths share is never written once outside them behind a test that joins their conditions.**

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/branch-functions.md
