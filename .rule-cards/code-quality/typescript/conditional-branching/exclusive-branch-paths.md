<!-- Generated from .rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md by `yarn rules:build` — edit the library file, never this one. Rule body: 2d85dd3ee77f -->

# Exclusive Branch Paths

A whole function or method that decides anything is written as a top-down tree of simple, mutually
exclusive paths, whatever it decides with: an `if`, a `switch`, a lookup, a ternary or an early
return. The cost to minimize is the number of combinations of cases a reader holds in mind at one
line. Conditions tested side by side at one level multiply, because each combines with every other,
including combinations that can never happen. A condition tested inside a branch adds, because it
applies to that branch alone and the combinations the outer branch ruled out are never written.

## Nest Before Joining
- **Test a further fact inside the branch it matters to, at any number of levels, before joining conditions at one level.**
- **Never flatten a nested fork into joined tests to save an indentation level.**

## Branches at Each Level
- **Before writing the body, list the facts it decides on and order them as a tree**, forking first on the fact that splits the work the most.
- **Each level chooses between a few simple, mutually exclusive paths on one fact.**
- **Keep the number of combinations open at the top level as small as the tree allows**, so that code inside a branch reads only what that branch left open.
- **Never write a flat run of conditionals that each test a combination of facts**, where one of those facts has already forked the work.

## Sibling Branches Are Exclusive
- **The branching statements of one block are mutually exclusive, and every input takes exactly one of them.**
- **No operand appears in the tests of two sibling statements of one block where either test joins it with another operand (`&&`, `||`).**
- **A run of exits that each test one operand alone is one chain, and is not that violation.**
- **On any one path through the function, the same test of an input, or its negation, occurs at most once.**

## A Value Standing In for a Case
- **A case stored as a value for a later test, in a local, a returned value, an argument or a field, is `.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`'s.**

## Functions a Branch Calls
- **Whether a branch's work moves into a function is `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`'s, and nesting inline is the default.**
- **What such a function takes and returns, and what its caller does with the result, is `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`'s.**

## The Listed Patterns Are Instances
- **Every pattern this rule lists is an instance of one defect, structure that makes cases multiply or overlap, and code that fits none of them is still held to the question of how many combinations a reader holds at a line and whether another structure holds fewer.**
- **A record keyed by a finite type is never the pivot**, per `docs/wiki/practices/code-quality/typescript/exhaustiveness.md`.

## What Is Not a Violation
- **A guard clause that exits on an original condition (a parameter, a field, or the result of a call that is the first to learn it) is never a violation, however many such guards open the function.**
- **A value computed before a pivot that is real on every path, such as a loaded row, is never a violation.**

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md
