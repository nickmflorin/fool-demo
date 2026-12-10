---
description:
  'Find the existing primitive before authoring a new one; architectural correctness outranks reuse'
paths:
  - '**/*.<typescript>'
select:
  acts: ['plan', 'design-document']
  design-units: ['prose', 'code-block', 'tree', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.redundancy', 'architecture.placement']
  - type: 'hold'
    severity: 'warn'
    when:
      'adding a new component, hook, helper, type or module, or changing one to do what another
      already does'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/reuse-before-creating.md -->

# Reuse Before Creating

<!-- illustrative-names: @larder/adapters @larder/recipes -->

Search for an existing primitive before authoring a new one: a component, hook, guard, formatter,
type or service.

- **Search by shape**, by signature, concept and call site, never by the name you would have given
  it.
- **A near-miss is a hit.** A primitive that handles four of five cases is extended (widen its
  signature, add the variant, cover the new case with a test), never forked.
- **A genuinely missing primitive is library work.** It lands in the package that owns the concern,
  with its own tests and exports: `@ui/base` for shared UI and utilities, `@larder/recipes` and
  `@larder/adapters` for the behavioral and provider seams. It is never a private helper at the call
  site that needed it first.

```bash
# Correct: search the shared libraries by signature and by concept, not by the intended name.
git grep -n 'isValidDateTime\|value is DateTime' -- 'packages/**/*.ts'
git grep -ln 'export const cn' -- 'packages/common/**'

# Disallowed: only the name the author was about to give the guard, which the existing one was never
# given, so the search finds nothing and a second copy gets written.
git grep -n 'isDateTimeString' -- 'packages/**/*.ts'
```

This rule is distinct from pattern mining: `docs/wiki/practices/workflow/change-scope.md` governs
mirroring the architecture of the most recent real example, and this rule governs not writing the
duplicate at all.

## Architectural Correctness Outranks Reuse

- **Never reuse something fundamentally flawed.**
- **Never reuse something that collides with the architecturally sound approach the surrounding
  context defines.** "It already exists" never outweighs correctness or a committed best practice.
- **When the existing primitive is the wrong shape, either fix it or build the right one alongside a
  plan for retiring it.** Say which, and why the existing one could not be extended, rather than
  silently writing a second implementation.
