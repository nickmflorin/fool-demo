<!-- Rule-sync: ece73383a380 -->

# Reuse Before Creating

<!-- illustrative-names: @larder/adapters @larder/recipes -->

This page argues for finding the primitive that already exists before authoring a new one, and sets
the bound that stops reuse from dragging correct code into a broken shape.

## Content

Duplication in this repository is rarely written deliberately. It is written by someone who searches
for `formatDuration`, finds nothing, and writes it, while the existing implementation sits two
packages away under the name `toHumanInterval`. The search fails, not the judgment, and the second
copy is a permanent tax: every fix has to be found twice, and the two implementations diverge on the
first fix that only one of them receives.

### What Belongs Here

This page sets how to search for an existing primitive, when a near-miss counts as a hit, where a
genuinely new primitive belongs, and when architectural correctness overrides reuse outright.

### What Does Not

Two neighboring subjects have pages of their own:

- **Mirroring the architecture of an existing implementation when writing a legitimately new one**:
  the pattern-mining section of [Change Scope](../workflow/change-scope.md)
- **Reaching for an external package rather than writing the code at all**:
  [Dependency Decisions](./dependency-decisions.md)

## Search by Shape, Not by Name

The thing that already exists was named by someone solving a different problem, so searching for the
name you were about to give it is the search most likely to fail. Search for the signature, the
concept and the call site instead:

```bash
# Correct: search the shared libraries by signature and by concept, not by the intended name.
git grep -n 'isValidDateTime\|value is DateTime' -- 'packages/**/*.ts'
git grep -ln 'export const cn' -- 'packages/common/**'

# Disallowed: only the name the author was about to give the guard, which the existing one was never
# given, so the search finds nothing and a second copy gets written.
git grep -n 'isDateTimeString' -- 'packages/**/*.ts'
```

`@ui/base`, `@larder/recipes` and `@larder/adapters` are the first places to look, because they
exist precisely to hold what more than one consumer needs. The codebase index at
`docs/wiki/reference/codebase-index.md` names what each package owns, which is faster than guessing
from directory names.

## A Near-Miss Is a Hit

A primitive that handles four of the five cases is the primitive. Extend it (widen the signature,
add the variant, cover the new case with a test) rather than forking it into a second implementation
that shares its logic and none of its future.

The instinct to fork comes from wanting to avoid touching code other consumers depend on. That
instinct is right about the risk and wrong about the remedy: the remedy is
[Change Scope](../workflow/change-scope.md), which says to count the call sites and review them
before editing a shared module. Forking does not avoid that work; it defers it onto whoever later
has to reconcile two implementations that no longer agree.

## A Missing Primitive Is Library Work

When nothing exists, the new thing belongs in the package that owns the concern, with its own tests,
its own export, and a name someone else could plausibly search for. It is never a private helper
beside the call site that needed it first.

A helper written inline is a primitive nobody can find, which is exactly the condition that produced
the duplicate this page exists to prevent. The second author searches, finds nothing, and writes a
third copy. Publishing it costs one file and one export; not publishing it costs every future
search.

## Architectural Correctness Outranks Reuse

Reuse is a strong default and it is not a trump card. Never reuse something fundamentally flawed,
and never reuse something that collides with the architecturally sound approach the surrounding
context defines.

The shape to refuse is specific: an existing component cannot work with the correct architecture, so
it is force-used anyway and the surrounding code is bent to accommodate it, so the architecture
follows the component rather than the component following the architecture. That trade is always
losing. It buys one file's worth of not-writing-code and pays for it with a design that is wrong
everywhere it touches, and the wrongness spreads, because the next author mines this code as the
pattern.

Correctness of architecture and adherence to committed best practices always take precedence over
reuse. "It already exists" is not an argument against either.

When the existing primitive is the wrong shape, there are two honest options: fix it, or build the
right one alongside a plan for retiring the old one. Either choice is stated out loud, with why the
existing primitive could not be extended. What is not acceptable is silently writing a second
implementation and saying nothing. That is the duplicate this page opened with, wearing an
architectural justification.
