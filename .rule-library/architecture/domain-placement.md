---
description:
  'Code is placed and split by the domain and the specificity of what it does, never by which caller
  first needed it: a general concern lives in the workspace or module of its domain, and a consumer
  holds only what is specific to itself'
paths:
  - '**/*.ts'
  - '**/*.tsx'
  - '**/*.mts'
  - '**/*.cts'
  - '**/*.js'
  - '**/*.mjs'
  - '**/*.cjs'
  - '**/*.css'
  - '**/*.json'
  - '**/*.yaml'
  - '**/*.yml'
  - '**/*.sh'
  - '**/*.jsx'
select:
  acts: ['read', 'plan', 'design-document']
  exclude: ['<spec-file>', '**/*.md']
  anticipates: ['**/*.py', '**/*.rs']
  design-units: ['prose', 'code-block', 'tree', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement']
  - type: 'hold'
    severity: 'warn'
    when: 'adding a module, a file or a declaration, or moving, splitting or merging one'
---

<!-- Parity: keep in sync with docs/wiki/practices/architecture/domain-placement.md -->

# Domain Placement

Place every declaration in the module and the workspace of the domain it belongs to, at the most
general level its subject allows, never beside the caller that first needed it.

- **The domain is what the declaration is about**: testing, git, documentation, the harness's
  corpus, a product feature.
- **The domain is decided from what the declaration reads and computes**, never from who calls it.
- **The level is the most general one its subject allows**: a domain's workspace before a consumer's
  module, and a consumer's module before an entry point.
- **A consumer module holds only what is specific to that consumer**: its flow, its options, and the
  decisions no other consumer in the domain would make the same way.
- **A file mixing two domains is split along the domain line before it is extended**, and each part
  is placed on its own. A change never adds to the mix.
- **The domain's part is written in the domain's terms**: its names, parameters and return types
  speak of the domain, such as a coverage report or a suite file, never of the consumer, such as a
  rerun or a skill's step.
- **The test is reuse unchanged**: another consumer in the same domain could import the declaration
  and use it as it stands. Where that consumer would have to copy it, fork it, or strip the first
  consumer's concerns out of it, the declaration is in the wrong place or has the wrong shape.
- **The dependency direction still binds**: a declaration never moves into a workspace its consumer
  may not import.
- Inside `@tooling/agents`, `@tooling/docs`, `@tooling/github` and `@tooling/monorepo`, which
  workspace owns which subject and where a file sits within its module are
  `docs/wiki/practices/monorepo/structure/packages/tooling/modules.md`.
- **In the tooling workspaces, the domain's part is a model.** The logic of a tooling subject sits
  on a model in `tooling/monorepo/src/model/`, and a tooling consumer holds its flow alone, with no
  decision over the repository's data, per `docs/wiki/practices/architecture/tooling-models.md`.

```typescript
// Correct: reading a coverage report and classifying a suite file are testing, so they sit in the
// testing workspace, and the skill's script keeps only the rerun it selects from them.
// @tooling/testing, src/coverage/report.mts
export const uncoveredLinesOf = (report: CoverageReport, path: string): readonly number[] => {
  /* ... */
};

// @tooling/testing, src/suite-files/roles.mts
export const isSpecFile = (path: string): boolean => {
  /* ... */
};

// @tooling/agents, src/skills/verifying/scripts/rerun/selection.mts
export const rerunsOf = (report: CoverageReport, changed: readonly string[]): RerunPlan => {
  /* ... */
};

// Disallowed: the same reading and classification sit in the skill's script, so the next tool that
// reads a coverage report copies them or imports a skill's script to reach them.
// @tooling/agents, src/skills/verifying/scripts/rerun/selection.mts
const uncoveredLinesOf = (report: CoverageReport, path: string): readonly number[] => {
  /* ... */
};

const isSpecFile = (path: string): boolean => {
  /* ... */
};

export const rerunsOf = (report: CoverageReport, changed: readonly string[]): RerunPlan => {
  /* ... */
};
```
