<!-- Generated from .rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md by `yarn rules:build` — edit the library file, never this one. Rule body: 659e37ee5f07 -->

# Case Stand-In Values

A branch tests the fact that tells its cases apart, where the code first has that fact. A case an
earlier test already knew is never written into a value for a later test to read back.

## A Branch Tests the Original Fact
- **A branch tests the fact that tells the cases apart, where the code first has it, never a value computed from that fact that no longer names the case.**
- **Once a test has told the code which case it is in, that case's work is written inside that branch.**
- **A stand-in is banned wherever it travels: a local, a returned value, an argument or a field.**
- **A stand-in is banned whatever else reads the value.**
- **One empty value the code writes never stands for two causes, and two empty values it writes never tell two causes apart**, as a returned `null` beside `undefined` or `null` beside `true` does.

## Code That Stores a Case Is Rewritten
- **Code that stores a case for a later test is rewritten, never patched.**
- **Work the branches share after the rewrite is a function each of them calls**, per `.rule-library/code-quality/typescript/conditional-branching/branch-functions.md`.
- **Where the empty value came from a function, the rewrite crosses the call into that function**, per `.rule-library/code-quality/typescript/conditional-branching/branch-function-results.md`.

## No Folded Condition Local
- **No local has an initializer that joins two or more inputs (`&&`, `||`, `??`, a ternary) and every reader a condition.**
- **A boolean derived from one input by a computation is still allowed.**
- **A local that is a real value on one path and `null`, `undefined` or `false` on the other, whose empty side a later test reads, stands in for a condition and is never written.**

## The Listed Forms Are Instances
- **Every form this rule lists is an instance of one defect: a case a test knew, written into a value that no longer names it and read back by a later test.**

## What Is Not a Stand-In
- **A value that still names every case is not a stand-in: a union with one member per case, which a later `switch` dispatches over.**
- **A derived value that is data, which every reader renders, stores or computes with and none tests to learn a case, is not a stand-in.**
- **An absence that is a fact of the data is not a stand-in: a lookup that found nothing, a filter that matched nothing, an optional field, a nullable column.**
- **An input whose own type tells an absent value from an explicit `null` is data, not two stand-ins**, as an optional parameter that also accepts `null` is.

## Applying the Convention
- **New code conforms, and an existing function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A change that would add a case, a cause or a test to a stand-in converts the stand-in instead, with every function the value passes through**, because those are layers the change passes through, per `docs/wiki/practices/workflow/change-scope.md`.
- **A test file is outside this rule.**

Full rule: .rule-library/code-quality/typescript/conditional-branching/case-stand-in-values.md
