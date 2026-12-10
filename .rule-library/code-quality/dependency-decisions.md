---
description:
  'Compare a vetted npm package against hand-rolling before writing either; breadth or depth earns
  the dependency'
paths:
  - '**/*.<typescript>'
  - '**/package.json'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.dependencies', 'security.supply-chain']
  - type: 'hold'
    severity: 'warn'
    when:
      'adding, changing or removing a dependency, or writing a utility that a package may already
      provide'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/dependency-decisions.md -->

# Dependency Decisions

Before hand-rolling a utility, look for a reputable, maintained, safe npm package that already does
it. Before installing one, cost it. The comparison runs in **both** directions, neither is the
default, and it is made before either line of code exists. A dependency is paid for in supply-chain
exposure, upgrade churn, bundle weight and audit surface, and it earns that price on breadth or on
depth:

| The candidate package                                                | Verdict         |
| -------------------------------------------------------------------- | --------------- |
| Applies across the codebase, not only the call site that prompted it | Breadth: add it |
| Replaces logic too large or complex to maintain and test by hand     | Depth: add it   |
| Supplies three or four helpers that are a few lines each with a test | Hand-roll them  |

- **Add a package that applies across the codebase, not only the call site that prompted it.**
- **Add a package that replaces logic too large or complex to maintain and test by hand.**
- **Hand-roll helpers that are a few lines each with a test, where a package would supply only three
  or four of them.**

Installing lodash to get `groupBy`, `uniq` and `chunk` is the canonical miss:

```typescript
// src/collections.ts

// Disallowed: the package is installed for one helper, and every consumer now carries it.
export { chunk } from 'lodash';

// Correct: a dozen lines and a test, against a dependency every consumer would then carry.
export const chunk = <T>(items: readonly T[], size: number): T[][] => {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    groups.push(items.slice(index, index + size));
  }
  return groups;
};
```

## Absence From the Manifest Is Not a Cost

The comparison weighs what a package buys, what it costs and how it integrates.

- **Neither absence from the manifest nor a rule recording the current choice counts against an
  option, per `docs/wiki/practices/workflow/agent-behavior.md`, under _The Correct Fix Wins_.**
- **Where the better option conflicts with a rule, adopting it includes amending that rule.**

```text
Disallowed: absence stands in for the comparison, so no cost or benefit is ever named.
  "SWR is not a dependency of either frontend, so the focus re-read stays hand-rolled."

Correct: the comparison is made on merit, and the install is a step rather than an objection.
  "TanStack Query replaces the hand-rolled focus listener, dedupes and retries, and keeps a failed
   read off the route's error boundary; it costs a new data pattern and per-request hydration
   wiring. Adopting it starts with package-vetting."
```

## Vetting Is Measured, Not Assumed

- **"Reputable, maintained, safe" is a bar the candidate clears before the cost model is applied.**
  The checklist (weekly downloads, last publish, maintainer count, open advisories, bundle size,
  license, transitive count), its thresholds and the `yarn npm` commands are the `package-vetting`
  skill (`.claude/skills/package-vetting/SKILL.md`); invoke it once a real candidate is named.
- **The pull request that adds the dependency, or that hand-rolls what a well-known package would
  have provided, states which way the comparison went, why, and the vetting figures.**

## Landing the Add

Where the dependency is declared, and the `yarn constraints` run that checks it, is the Single
Version Policy in `CLAUDE.md`; named catalogs and the release-age gate that quarantines a same-day
publish are `docs/wiki/practices/monorepo/dependencies/single-version-policy.md`.
