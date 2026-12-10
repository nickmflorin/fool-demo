<!-- Rule-sync: 34cc3def4683 -->

# Dependency Decisions

This page argues that whether a capability is bought from the npm registry or written in this
repository is decided by an explicit comparison, made before either line of code exists. The rule
does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

## Content

There are two failure modes and the house has no default preference between them. One is
hand-rolling a date library, a schema validator or a retry policy, which is logic large enough that
maintaining and testing it becomes a second job nobody scoped. The other is installing lodash
because three utilities were needed, taking on a supply-chain surface, an upgrade obligation and
bundle weight in exchange for about forty lines.

Because neither direction is safe by default, the decision is a comparison, and it is made
**first**. A comparison run after the code is written is not a comparison but a defense of the code
that already exists, and it reaches the same verdict every time.

### What Belongs Here

This page decides when to reach for an existing package, when to write the thing, and how an
accepted dependency lands in the workspace.

### What Does Not

Two neighboring subjects have pages of their own:

- **The catalog mechanics themselves**:
  [Single Version Policy](../monorepo/dependencies/single-version-policy.md)
- **Reusing a primitive that already exists inside this repository**:
  [Reuse Before Creating](./reuse-before-creating.md), a check made before the registry is searched

## The Cost Runs Both Ways

A dependency is never free, and its price is paid in four currencies that are easy to leave out of
the comparison because none of them shows up at the call site:

- **Supply chain**: every package and every transitive dependency is code executing with the
  privileges of the process that loads it, published by someone whose account is a target.
- **Upgrade churn**: a dependency ages. Majors land, peer ranges tighten, and a package that has not
  been touched in three years is as much work as one that ships weekly, differently.
- **Bundle weight**: a package reaching the browser is paid for on every page load by every user,
  not once by the author.
- **Audit surface**: one more name in `yarn npm audit`, one more advisory to triage, one more entry
  in whatever security review the company eventually runs.

Against those four currencies sits the cost of owning the code: writing it, testing it, fixing the
edge case that shows up in production, and being the only people in the world who have ever debugged
it.

## Breadth or Depth Earns the Dependency

A candidate is worth its price when one of two things is true:

1. **Breadth**: it applies across the codebase rather than only at the call site that prompted it. A
   validation library used by every controller amortizes its cost over every use; the same library
   pulled in for one endpoint does not.
2. **Depth**: the logic it replaces is too large or too complex to maintain and test by hand.
   Timezone arithmetic, cron expression parsing and OAuth token exchange are all in this class: the
   hand-rolled version is not shorter, it is merely untested.

Where neither breadth nor depth holds, write it. The lodash case is the recurring one: `groupBy`,
`uniq` and `chunk` are a few lines each, fully testable, and owned outright:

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

The inverse is equally a mistake. Hand-rolling what Luxon does (see
[Dates and Times](./date-time.md)) produces code that is wrong about daylight saving in a way no
test in this repository would have caught.

## Absence From the Manifest Is Not a Cost

The comparison weighs what a package buys, what it costs and how it integrates, and nothing else. A
package's absence from the manifest, and a rule or a page recording the current choice, are two of
the reasons [Agent Behavior](../workflow/agent-behavior.md) rules out as arguments against any
option, under _The Correct Fix Wins_. Where the better option conflicts with such a rule, adopting
it includes amending that rule in the same change, so the rule never goes on recording a choice the
code no longer makes. A dependency decision is where both are offered most often, so the pair below
shows them applied to one:

```text
Disallowed: absence stands in for the comparison, so no cost or benefit is ever named.
  "SWR is not a dependency of either frontend, so the focus re-read stays hand-rolled."

Correct: the comparison is made on merit, and the install is a step rather than an objection.
  "TanStack Query replaces the hand-rolled focus listener, dedupes and retries, and keeps a failed
   read off the route's error boundary; it costs a new data pattern and per-request hydration
   wiring. Adopting it starts with package-vetting."
```

## Vetting Is Measured, Not Assumed

"Reputable, maintained, safe" is a bar the candidate clears before the cost model is applied at all,
and every word of it is a number someone has to look up: weekly downloads, last publish date,
maintainer count, open advisories, install size, license, transitive dependency count.

The vetting figures, the thresholds they are read against and the `yarn npm` commands that produce
them live in the `package-vetting` skill (`.claude/skills/package-vetting/SKILL.md`), invoked once a
real candidate is named. Vetting is a skill rather than a rule because it is a procedure with
commands and web lookups, run occasionally against one package, and not a lens that should attach to
every file edit.

## Landing the Add

Where an accepted dependency is declared, and the `yarn constraints` run that checks it, is the
Single Version Policy in the root `CLAUDE.md`. That file is loaded in every session, so it already
reaches every `package.json` write this rule does, and a second statement of the policy here could
only drift from it. Named catalogs, the `npmMinimalAgeGate` that quarantines a same-day publish, and
the packages outside the yarn toolchain are all covered by
[Single Version Policy](../monorepo/dependencies/single-version-policy.md).

State the outcome where the change is reviewed. A pull request that adds a dependency says which way
the comparison went, why, and the figures `package-vetting` produced; a pull request that hand-rolls
something with a well-known package behind it says the same. The decision is cheap to record and
expensive to reconstruct later, and the figures are what let a reviewer check the bar was cleared
rather than take it on trust.
