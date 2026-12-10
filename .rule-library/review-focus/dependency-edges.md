---
description:
  'Every dependency edge a change adds, asked whether it should exist and whether every surface that
  ships it knows'
paths:
  - '**/package.json'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.dependencies', 'build.ci']
    severity:
      - when: ['**/package.json']
        min: 'nit'
        max: 'blocking'
    grounded-in:
      - 'docs/wiki/practices/monorepo/dependencies/dependents.md'
      - 'docs/wiki/practices/monorepo/adding-a-workspace.md'
---

# Every New Dependency Edge Is Questioned Before It Is Checked

`yarn constraints` holds a dependency's version and `yarn workspaces:check` holds the
`workspace.dependents` list. Whether the edge should exist, and whether every surface that ships the
dependent knows about it, have no checker, and this lens asks both.

The inventory is the manifests, never the source that uses them:

```bash
git diff <base>...<head> -- '**/package.json' '.yarnrc.yml'
```

Every entry the diff adds to a `dependencies`, `devDependencies` or `peerDependencies` block, and
every name it adds to a `workspace.dependents` list, is one row of the table this lens builds. The
review rules on each row in two steps, in order:

1. **Whether the Edge Should Exist**: what the dependent uses the dependency for, and whether that
   decision is already made somewhere the dependency exists
2. **Whether Every Shipping Surface Knows**: the image, the deploy trigger and the CI job that
   assemble the dependent from hand-kept lists

## Whether the Edge Should Exist

List every import site of the new dependency in the dependent:

```bash
git grep -n "from '<dependency>" <head> -- <the dependent's sources root>
```

Then name what the dependent uses it for, and check whether another workspace that already depends
on the same package makes the same decision. The shape to catch is a package taken on for one
comparison:

```typescript
// services/relay-worker/src/forward-refusal.ts — invented, declared here for the example.
// Disallowed: the worker takes on the contract package to compare one string, and the client it
// forwards to already validates the same member, so the comparison decides nothing.
import { RefusalReason } from '@acme/contract/refusals';

export const forwardRefusal = (publish: (reason: string) => void, reason: string): void => {
  if (reason === RefusalReason.QuotaExhausted) {
    publish(reason);
  }
};

// Correct: the worker forwards what it was sent, and the client, which already depends on the
// contract, decides which reasons it renders.
export const forwardRefusal = (publish: (reason: string) => void, reason: string): void => {
  publish(reason);
};
```

Three outcomes follow from the import sites:

| The dependent uses the dependency                                   | Finding                    |
| ------------------------------------------------------------------- | -------------------------- |
| Broadly, or for logic no other workspace already holds              | None at this step          |
| At one or two sites, for a decision another workspace already makes | Propose removing the edge  |
| For a constant or a type small enough to arrive as an argument      | Propose passing it instead |

An entry the diff adds to another package's `workspace.dependents` is that package's decision, per
`docs/wiki/practices/monorepo/dependencies/dependents.md`. The finding names whose list the change
edited, so the owner reads it in the review rather than in a manifest diff.

An external dependency takes the same step and one more:
`docs/wiki/practices/code-quality/dependency-decisions.md` asks for the vetting figures beside the
decision, and a change adding a package with none reported has skipped the comparison.

## Whether Every Shipping Surface Knows

This step runs only for an edge that stays. A workspace dependency resolves in the dependent's own
checks and still fails wherever the dependent is assembled from a list someone keeps by hand.
`docs/wiki/practices/monorepo/adding-a-workspace.md` names those surfaces, and for a deployed app
they are three:

1. **The app's `Dockerfile`**: the dependency's manifest copied in each stage, its name in each
   `yarn workspaces focus` list, its `compile` run in the build stage, and its `dist/` copied into
   the runtime stage
2. **The app's deploy trigger**: the dependency's path among the trigger's included files
3. **The app's CI job**: the dependency in the list of libraries the job builds first

Read each file rather than inferring from the manifest, and follow the dependency's own runtime
imports: a compiled package that imports another at runtime needs that one shipped too.

`yarn images:check` holds the first two surfaces to the manifests in CI, so a pull request whose
checks have run reports an omission there itself. The step still reads the files, because the check
compares names and paths and never what a module imports: a subpath a shipped `dist/` lacks and a
trigger entry on the check's pending list both pass it.

```text
Disallowed: the manifest declares the edge, and the image that ships the worker never copies it.
  services/relay-worker/package.json     "@acme/contract": "workspace:*"
  services/relay-worker/Dockerfile       COPY, focus, compile and dist name every dependency but it

Correct: each stage of the image names the dependency the manifest declares.
  services/relay-worker/package.json     "@acme/contract": "workspace:*"
  services/relay-worker/Dockerfile       COPY packages/contract/package.json …
                                         RUN yarn workspace @acme/contract compile
                                         COPY --from=build /repo/packages/contract/dist …
```

A surface that omits the dependency is a correctness finding, rated on what fails.

## The Table Is Built Before Any Row Is Ruled On

One row per added edge, with both steps answered:

```text
| Edge                             | Import sites | Should exist               | Surfaces       |
| -------------------------------- | ------------ | -------------------------- | -------------- |
| relay-worker → @acme/contract    | 1            | No: the client decides     | Dockerfile ✗   |
| web → date library, via catalog  | 14           | Yes: calendar arithmetic   | Not deployed   |
```

The rows that produced a finding reach the review, and where none did, the body's closing table
carries one row, `Dependency edges ✅`. A lens whose table was never built is recorded as not run.

## What This Lens Does Not Raise

- **What a checker reports.** A version outside the catalog, a dependent the target does not admit
  and a cycle each fail `yarn constraints` or `yarn workspaces:check`.
- **An edge the change did not add.** A dependency already declared on the base branch is inventory
  for its own change.

## Rating

A surface that leaves the dependent unable to build, deploy or start is `blocking`. An edge whose
removal is a contained change is `fix`. An edge that is defensible either way, where its one use
could arrive as an argument, is a `nit`.
