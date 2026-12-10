# Classifications

A classification is a tag naming a type of review that should load a rule, such as the review that
looks for security problems. It never names a rule's folder or its content, so a rule lists every
review type that should load it under `review.classifications`, and a rule with several tags is
normal. A finding or a question is attributed to one tag of the rule it cites, and that tag's node
supplies the band its rating is held within, as [Bands and Resolution](./bands-and-resolution.md)
sets out.

## How the Tags Connect Rules, Lenses, Presets and Findings

A rule and a review lens each carry tags under `review.classifications`, a selection resolved from
include and exclude lists and presets decides which tags survive, and a rule or a lens loads where
one of its tags survives. A finding or a question the loaded rules and lenses produce names one tag
of its own. The diagram shows how the parts connect, with each arrow pointing the way a value flows:

```text
ReviewSelectionInput                                pr-workflow.config.mts (review)
include, exclude, presets ───▶ ReviewSelection ◀─── presetTable: each preset's include, exclude
                               .resolve             and nested presets
                                   │
                                   ▼
                            ReviewSelection ── survivingTags
                                   │
                                   │ loads(tags)
            ┌──────────────────────┴──────────────────────┐
            ▼                                             ▼
  library rule                                  review lens
  review.classifications: its tags              review.classifications: its tags
  isLoadedBy(selection)                         isLoadedBy(selection)
            │ loaded                                      │ loaded
            └──────────────────────┬──────────────────────┘
                                   ▼
                       finding or question
                       rule: the rule it cites, where it cites one
                       classification: the one tag it is attributed to, where it names one
                                   │
                                   ▼
                       registry.bandFor(declaredBand, classification, ruleTags)
```

`isLoadedBy` also loads a rule that `AlwaysLoadedReviewRuleIds` names, whatever the selection. No
check holds an item's `classification` to the tags of the rule it cites: `bandFor` takes a declared
band first, then the band of that tag where the registry holds it, then the span of the cited rule's
tags.

## The Classification Tree

The tags form a tree. `ClassificationSpec` in `tooling/monorepo/src/config/classifications.mts`
declares it as a record of top-level nodes keyed by their slugs, each holding its children, and
`ClassificationRegistry` in `tooling/monorepo/src/model/github/reviews/classifications/registry.mts`
builds the tree from it. A node's code joins the slugs from the top-level node down with dots, as in
`correctness.typing`.

### The Columns of the Tree Table

The table gives each node's settings a column, and a child takes its parent's value for each setting
it does not declare itself:

- **Band**: the lowest and the highest rung a finding attributed to the node is rated within
- **Mode**: the mode the node declares; `FeedbackDraft.classified` does not read the mode
- **Floor**: the rung the node declares as its floor, or `None`; `FeedbackDraft.classified` raises a
  rating by the floor classes an item lists in its `floors` field, not by this column
- **Excluded by default**: whether a selection leaves the node out when no selector names it and
  both the include and the exclude list are empty

### Every Node in the Tree

The table lists every node in the order the registry builds them, each top-level node before its
descendants. `yarn docs:vocabulary` generates every column but the last from the registry, and the
last from `tooling/monorepo/src/config/vocabularies/classifications.mts`:

<!-- generated: classification-tree -->

| Code                                | Band                | Mode    | Floor | Excluded by default | What it covers                                                                                                                                                                          |
| ----------------------------------- | ------------------- | ------- | ----- | ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai`                                | `nit` to `blocking` | `grid`  | None  | No                  | Anything that governs how AI sessions, agents and skills operate or what they load                                                                                                      |
| `ai.agents`                         | `nit` to `blocking` | `grid`  | None  | No                  | Agent definitions, subagent dispatch, plugins, hooks and agent settings                                                                                                                 |
| `ai.context`                        | `nit` to `blocking` | `grid`  | None  | No                  | The rule library, how rules are loaded, and what they cost a session                                                                                                                    |
| `ai.skills`                         | `nit` to `blocking` | `grid`  | None  | No                  | Skill definitions, their names and their structure                                                                                                                                      |
| `architecture`                      | `fix`               | `fixed` | None  | No                  | How code is structured and where it sits                                                                                                                                                |
| `architecture.boundaries`           | `fix`               | `fixed` | None  | No                  | The boundaries between workspaces and between modules                                                                                                                                   |
| `architecture.components`           | `fix`               | `fixed` | None  | No                  | How components are designed and composed                                                                                                                                                |
| `architecture.dependencies`         | `fix`               | `fixed` | None  | No                  | Which dependencies code takes and which way they point                                                                                                                                  |
| `architecture.modules`              | `fix`               | `fixed` | None  | No                  | The depth and the interface of a module                                                                                                                                                 |
| `architecture.nestjs`               | `fix`               | `fixed` | None  | No                  | Structure within the NestJS API                                                                                                                                                         |
| `architecture.placement`            | `fix`               | `fixed` | None  | No                  | Where a declaration or a file is placed                                                                                                                                                 |
| `architecture.react-router`         | `fix`               | `fixed` | None  | No                  | Structure within a React Router frontend                                                                                                                                                |
| `architecture.server-first`         | `fix`               | `fixed` | None  | No                  | Decisions kept on the service that owns the fact                                                                                                                                        |
| `architecture.state`                | `fix`               | `fixed` | None  | No                  | Where state lives and how it is derived                                                                                                                                                 |
| `build`                             | `nit` to `blocking` | `grid`  | None  | No                  | CI pipelines, tooling configuration and developer-experience concerns                                                                                                                   |
| `build.ci`                          | `nit` to `blocking` | `grid`  | None  | No                  | CI pipelines and their jobs                                                                                                                                                             |
| `build.config`                      | `nit` to `blocking` | `grid`  | None  | No                  | Tool configuration                                                                                                                                                                      |
| `build.guardrails`                  | `nit` to `blocking` | `grid`  | None  | No                  | Escape hatches and changes to the guardrail configuration                                                                                                                               |
| `build.versions`                    | `nit` to `blocking` | `grid`  | None  | No                  | Dependency and toolchain versions                                                                                                                                                       |
| `build.workspace`                   | `nit` to `blocking` | `grid`  | None  | No                  | Workspace manifests, layout and taxonomy                                                                                                                                                |
| `correctness`                       | `nit` to `blocking` | `grid`  | None  | No                  | Code that behaves wrongly                                                                                                                                                               |
| `correctness.async`                 | `nit` to `blocking` | `grid`  | None  | No                  | Asynchronous code, promises and concurrency                                                                                                                                             |
| `correctness.contract`              | `nit` to `blocking` | `grid`  | None  | No                  | API surfaces and error codes                                                                                                                                                            |
| `correctness.data`                  | `nit` to `blocking` | `grid`  | None  | No                  | Migrations, time and mutation                                                                                                                                                           |
| `correctness.errors`                | `nit` to `blocking` | `grid`  | `fix` | No                  | How errors are raised, handled and surfaced                                                                                                                                             |
| `correctness.react`                 | `nit` to `blocking` | `grid`  | None  | No                  | React effects, hooks and lifecycle                                                                                                                                                      |
| `correctness.typing`                | `nit` to `blocking` | `grid`  | None  | No                  | Types that admit a wrong value                                                                                                                                                          |
| `correctness.typing.exhaustiveness` | `nit` to `blocking` | `grid`  | `fix` | No                  | Branching over a finite type that the compiler must check                                                                                                                               |
| `documentation`                     | `nit` to `fix`      | `fixed` | None  | No                  | Documentation that does not affect how anything operates                                                                                                                                |
| `documentation.bookkeeping`         | `nit`               | `fixed` | None  | No                  | A plan's or a journal entry's own bookkeeping: a ticked or unticked item, a landing note, a status cell, a Files tree, or a rewording that changes no fact about the code or the design |
| `documentation.comments`            | `nit` to `fix`      | `fixed` | None  | No                  | Comments in source                                                                                                                                                                      |
| `documentation.examples`            | `nit` to `fix`      | `fixed` | None  | No                  | Code examples in documentation                                                                                                                                                          |
| `documentation.jsdoc`               | `nit` to `fix`      | `fixed` | None  | No                  | JSDoc blocks                                                                                                                                                                            |
| `documentation.placement`           | `nit` to `fix`      | `fixed` | None  | No                  | Where a document goes                                                                                                                                                                   |
| `documentation.prose`               | `nit` to `fix`      | `fixed` | None  | No                  | How documentation prose is written                                                                                                                                                      |
| `documentation.structure`           | `nit` to `fix`      | `fixed` | None  | No                  | How a page is organized                                                                                                                                                                 |
| `documentation.truth`               | `nit` to `fix`      | `fixed` | `fix` | No                  | Whether a statement in documentation is true, never a plan's own bookkeeping, which is `documentation.bookkeeping`                                                                      |
| `performance`                       | `fix` to `blocking` | `grid`  | `fix` | No                  | A measurable cost in time, size or resources                                                                                                                                            |
| `performance.bundle`                | `fix` to `blocking` | `grid`  | `fix` | No                  | The size of a shipped bundle                                                                                                                                                            |
| `performance.compute`               | `fix` to `blocking` | `grid`  | `fix` | No                  | Computation                                                                                                                                                                             |
| `performance.network`               | `fix` to `blocking` | `grid`  | `fix` | No                  | Network requests and the order they run in                                                                                                                                              |
| `performance.render`                | `fix` to `blocking` | `grid`  | `fix` | No                  | Rendering                                                                                                                                                                               |
| `process`                           | `nit` to `fix`      | `fixed` | None  | Yes                 | Rules about sessions, commits and skill procedures                                                                                                                                      |
| `process.commits`                   | `nit` to `fix`      | `fixed` | None  | Yes                 | Commits and their messages                                                                                                                                                              |
| `process.session`                   | `nit` to `fix`      | `fixed` | None  | Yes                 | How a session works                                                                                                                                                                     |
| `process.skills`                    | `nit` to `fix`      | `fixed` | None  | Yes                 | Skill procedures                                                                                                                                                                        |
| `security`                          | `fix` to `blocking` | `grid`  | None  | No                  | Security problems                                                                                                                                                                       |
| `security.auth`                     | `fix` to `blocking` | `grid`  | None  | No                  | Authentication and authorization                                                                                                                                                        |
| `security.exposure`                 | `fix` to `blocking` | `grid`  | None  | No                  | Server-only code or state reaching a client                                                                                                                                             |
| `security.input`                    | `fix` to `blocking` | `grid`  | `fix` | No                  | Trust boundaries and untrusted input                                                                                                                                                    |
| `security.secrets`                  | `fix` to `blocking` | `grid`  | None  | No                  | Secrets                                                                                                                                                                                 |
| `security.supply-chain`             | `fix` to `blocking` | `grid`  | None  | No                  | Third-party packages and the supply chain                                                                                                                                               |
| `simplicity`                        | `nit`               | `fixed` | None  | No                  | Code harder to read than it needs to be, with no tangible consequence                                                                                                                   |
| `simplicity.complexity`             | `fix`               | `fixed` | `fix` | No                  | Deep nesting, long conditional chains and branching that could be flattened                                                                                                             |
| `simplicity.consistency`            | `nit`               | `fixed` | None  | No                  | House conventions such as import style, destructuring and declaration form                                                                                                              |
| `simplicity.economy`                | `nit`               | `fixed` | None  | No                  | Unnecessary or aliased variables and needless calls                                                                                                                                     |
| `simplicity.indirection`            | `nit`               | `fixed` | None  | No                  | Wrappers that only forward, and roundabout logic                                                                                                                                        |
| `simplicity.naming`                 | `nit`               | `fixed` | None  | No                  | Names                                                                                                                                                                                   |
| `simplicity.redundancy`             | `nit`               | `fixed` | None  | No                  | Checks a loose type makes necessary, dead branches and a fact declared twice                                                                                                            |
| `testing`                           | `nit` to `fix`      | `fixed` | None  | No                  | Tests that are missing, wrong or weak                                                                                                                                                   |
| `testing.assertions`                | `nit` to `fix`      | `fixed` | None  | No                  | What a test asserts                                                                                                                                                                     |
| `testing.scope`                     | `nit` to `fix`      | `fixed` | None  | No                  | What a test covers                                                                                                                                                                      |
| `testing.setup`                     | `nit` to `fix`      | `fixed` | None  | No                  | Test setup and fixtures                                                                                                                                                                 |
| `testing.structure`                 | `nit` to `fix`      | `fixed` | None  | No                  | How a spec is organized                                                                                                                                                                 |
| `ux`                                | `nit` to `fix`      | `grid`  | None  | No                  | What a user sees and does                                                                                                                                                               |
| `ux.accessibility`                  | `nit` to `fix`      | `grid`  | None  | No                  | Landmarks and ARIA state                                                                                                                                                                |
| `ux.copy`                           | `nit` to `fix`      | `grid`  | None  | No                  | User-facing text and localization                                                                                                                                                       |
| `ux.feedback`                       | `nit` to `fix`      | `grid`  | None  | No                  | What a user is shown in answer to an action                                                                                                                                             |
| `ux.layout`                         | `nit` to `fix`      | `grid`  | None  | No                  | Layout                                                                                                                                                                                  |

<!-- /generated -->

## Selecting Classifications for a Review

A selection narrows the rules a review loads to those with a tag it keeps. `ReviewSelection` in
`tooling/monorepo/src/model/github/reviews/classifications/` resolves the selection, and
[the Rule Bundle](../../../workspaces/tooling/agents/rule-bundle.md) documents the arguments that
pass one to `yarn rules:bundle`.

### How a Selector Matches a Tag

A selector matches the node with its code and every descendant of that node, segment by segment, so
`ux` matches `ux.layout` and never a sibling whose slug begins with the same letters. Where several
selectors match a node, the most specific one decides: the node survives when that selector is on
the include list and not when it is on the exclude list. A node no selector matches survives only
when the include list is empty, and then a node excluded by default survives too wherever the
exclude list is not empty. A rule loads when any of its tags survives, or when it carries no
registered tag and the include list is empty, and `workflow/code-review` loads under every
selection.

`ReviewSelection` refuses a malformed selection before any rule loads, and `ReviewSelectionFailure`
names each kind of refusal.

### Presets

A preset is a named selection that a review asks for with `--preset`. The committed presets live in
the `review` key of `pr-workflow.config.mts` at the repository root, and a machine's gitignored
`pr-workflow.config.local.mts` replaces a committed preset of the same name whole. A preset may name
other presets, which expand when the selection resolves, and the resolution refuses a cycle among
presets and a nesting deeper than `ReviewPresetDepthLimit`.

## Rank and the Word Classification

A rule carries no rank: no weight orders the rules, and the tags have no order among them. The word
classification also names a workspace's type in the
[Workspace Taxonomy](../../../monorepo/structure/taxonomy.md), and a rule's frontmatter key,
`review.classifications`, names the review sense.
