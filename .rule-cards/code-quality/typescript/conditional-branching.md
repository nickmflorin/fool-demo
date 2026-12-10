<!-- Generated from .rule-library/code-quality/typescript/conditional-branching.md by `yarn rules:build` — edit the library file, never this one. Rule body: 608213d00c1d -->

# Conditional Branching

Conditional logic is minimal, non-redundant, and structured so that no branch exists only because of
how the conditional was written: a state the structure permits but the logic cannot produce. Branch
on the discriminating fact itself, test it once, and let the compiler's narrowing carry the result.
The shape of a whole function or method body that decides is
`.rule-library/code-quality/typescript/conditional-branching/exclusive-branch-paths.md`, a value
standing in for a case is
`.rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md`, a boolean or
a local standing in for a narrowing check is
`.rule-library/code-quality/typescript/conditional-branching/narrowing-check-stand-ins.md`, when a
branch's work becomes a function is
`.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`, and what that
function takes and returns is
`.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`.

## Mutually Exclusive Branches Form One Structure
- **When conditions exclude each other, write one chain (`if`/`else if`/`else`, or early returns), never a sequence of independent `if` statements accumulating into a mutable local, whose value widens to `| undefined`.**

## A Branch That Exits Is an `if` Block, Never a Ternary
- **Never fold an early exit in front of further work into a ternary; write it as an `if` block with an early `return` (or `throw`).**

## Decisions Are Isolated, Never Interleaved
- **Each branch structure carries one decision.**
- **Never weave two decisions through one conditional, or split one across a precomputed boolean and a later test that partially restates it.**

## Finite Types Have Their Own Rule
- **When the value branched on is a finite type (a literal union, an `enum`, a discriminated union's tag other than a boolean one), the dispatch must additionally be compiler-verified over every member.**
- **This rule still governs every conditional around the dispatch.**

Full rule: .rule-library/code-quality/typescript/conditional-branching.md
