<!-- Generated from the vocabularies under tooling/monorepo/src/config/vocabularies/. Do not edit by hand: run `yarn docs:feedback-rubric`. -->

# Feedback Rubric

This rubric defines the labels the properties of a feedback draft take. A draft carries no severity:
a producer classifies each piece of feedback with the labels below and never assigns one.

## Classification

The tree a piece of feedback is classified through, with the label each leaf yields.

| Code                                | What it covers                                                                                                                                                                          |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai`                                | Anything that governs how AI sessions, agents and skills operate or what they load                                                                                                      |
| `ai.agents`                         | Agent definitions, subagent dispatch, plugins, hooks and agent settings                                                                                                                 |
| `ai.context`                        | The rule library, how rules are loaded, and what they cost a session                                                                                                                    |
| `ai.skills`                         | Skill definitions, their names and their structure                                                                                                                                      |
| `architecture`                      | How code is structured and where it sits                                                                                                                                                |
| `architecture.boundaries`           | The boundaries between workspaces and between modules                                                                                                                                   |
| `architecture.components`           | How components are designed and composed                                                                                                                                                |
| `architecture.dependencies`         | Which dependencies code takes and which way they point                                                                                                                                  |
| `architecture.modules`              | The depth and the interface of a module                                                                                                                                                 |
| `architecture.nestjs`               | Structure within the NestJS API                                                                                                                                                         |
| `architecture.placement`            | Where a declaration or a file is placed                                                                                                                                                 |
| `architecture.react-router`         | Structure within a React Router frontend                                                                                                                                                |
| `architecture.server-first`         | Decisions kept on the service that owns the fact                                                                                                                                        |
| `architecture.state`                | Where state lives and how it is derived                                                                                                                                                 |
| `build`                             | CI pipelines, tooling configuration and developer-experience concerns                                                                                                                   |
| `build.ci`                          | CI pipelines and their jobs                                                                                                                                                             |
| `build.config`                      | Tool configuration                                                                                                                                                                      |
| `build.guardrails`                  | Escape hatches and changes to the guardrail configuration                                                                                                                               |
| `build.versions`                    | Dependency and toolchain versions                                                                                                                                                       |
| `build.workspace`                   | Workspace manifests, layout and taxonomy                                                                                                                                                |
| `correctness`                       | Code that behaves wrongly                                                                                                                                                               |
| `correctness.async`                 | Asynchronous code, promises and concurrency                                                                                                                                             |
| `correctness.contract`              | API surfaces and error codes                                                                                                                                                            |
| `correctness.data`                  | Migrations, time and mutation                                                                                                                                                           |
| `correctness.errors`                | How errors are raised, handled and surfaced                                                                                                                                             |
| `correctness.react`                 | React effects, hooks and lifecycle                                                                                                                                                      |
| `correctness.typing`                | Types that admit a wrong value                                                                                                                                                          |
| `correctness.typing.exhaustiveness` | Branching over a finite type that the compiler must check                                                                                                                               |
| `documentation`                     | Documentation that does not affect how anything operates                                                                                                                                |
| `documentation.bookkeeping`         | A plan's or a journal entry's own bookkeeping: a ticked or unticked item, a landing note, a status cell, a Files tree, or a rewording that changes no fact about the code or the design |
| `documentation.comments`            | Comments in source                                                                                                                                                                      |
| `documentation.examples`            | Code examples in documentation                                                                                                                                                          |
| `documentation.jsdoc`               | JSDoc blocks                                                                                                                                                                            |
| `documentation.placement`           | Where a document goes                                                                                                                                                                   |
| `documentation.prose`               | How documentation prose is written                                                                                                                                                      |
| `documentation.structure`           | How a page is organized                                                                                                                                                                 |
| `documentation.truth`               | Whether a statement in documentation is true, never a plan's own bookkeeping, which is `documentation.bookkeeping`                                                                      |
| `performance`                       | A measurable cost in time, size or resources                                                                                                                                            |
| `performance.bundle`                | The size of a shipped bundle                                                                                                                                                            |
| `performance.compute`               | Computation                                                                                                                                                                             |
| `performance.network`               | Network requests and the order they run in                                                                                                                                              |
| `performance.render`                | Rendering                                                                                                                                                                               |
| `process`                           | Rules about sessions, commits and skill procedures                                                                                                                                      |
| `process.commits`                   | Commits and their messages                                                                                                                                                              |
| `process.session`                   | How a session works                                                                                                                                                                     |
| `process.skills`                    | Skill procedures                                                                                                                                                                        |
| `security`                          | Security problems                                                                                                                                                                       |
| `security.auth`                     | Authentication and authorization                                                                                                                                                        |
| `security.exposure`                 | Server-only code or state reaching a client                                                                                                                                             |
| `security.input`                    | Trust boundaries and untrusted input                                                                                                                                                    |
| `security.secrets`                  | Secrets                                                                                                                                                                                 |
| `security.supply-chain`             | Third-party packages and the supply chain                                                                                                                                               |
| `simplicity`                        | Code harder to read than it needs to be, with no tangible consequence                                                                                                                   |
| `simplicity.complexity`             | Deep nesting, long conditional chains and branching that could be flattened                                                                                                             |
| `simplicity.consistency`            | House conventions such as import style, destructuring and declaration form                                                                                                              |
| `simplicity.economy`                | Unnecessary or aliased variables and needless calls                                                                                                                                     |
| `simplicity.indirection`            | Wrappers that only forward, and roundabout logic                                                                                                                                        |
| `simplicity.naming`                 | Names                                                                                                                                                                                   |
| `simplicity.redundancy`             | Checks a loose type makes necessary, dead branches and a fact declared twice                                                                                                            |
| `testing`                           | Tests that are missing, wrong or weak                                                                                                                                                   |
| `testing.assertions`                | What a test asserts                                                                                                                                                                     |
| `testing.scope`                     | What a test covers                                                                                                                                                                      |
| `testing.setup`                     | Test setup and fixtures                                                                                                                                                                 |
| `testing.structure`                 | How a spec is organized                                                                                                                                                                 |
| `ux`                                | What a user sees and does                                                                                                                                                               |
| `ux.accessibility`                  | Landmarks and ARIA state                                                                                                                                                                |
| `ux.copy`                           | User-facing text and localization                                                                                                                                                       |
| `ux.feedback`                       | What a user is shown in answer to an action                                                                                                                                             |
| `ux.layout`                         | Layout                                                                                                                                                                                  |

## Kind

The kind of change or observation a piece of feedback asks for.

| Kind       | Meaning                                                                                                                                 |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `finding`  | A claim about the code, carrying the property answers and rated with a severity                                                         |
| `note`     | An observation that asks for no action, carrying no property answers and no severity                                                    |
| `proposal` | A suggestion to do something a different way, posted only where the developer asks for it, carrying no property answers and no severity |
| `question` | Something the reviewer needs answered, rated at the severity its feared answer would earn                                               |

## Likelihood

How likely the problem a piece of feedback describes is to occur. The likelihood is half of the
rating a defect carries with its impact, and a convention, style or organization item carries no
rating.

| Likelihood | Meaning                                                                                                    |
| ---------- | ---------------------------------------------------------------------------------------------------------- |
| `certain`  | The failing input, state or timing is the normal path, so every run of it fails                            |
| `likely`   | Real use produces the input, state or timing, or only an assumption nothing enforces holds the failure off |
| `possible` | A plausible but unusual input, state or timing produces the failure                                        |
| `rare`     | Only a contrived or coincident case produces the failure                                                   |

## Impact

How much harm the problem does when it occurs. The impact is half of the rating a defect carries
with its likelihood, and a convention, style or organization item carries no rating.

| Impact     | `certain`  | `likely`   | `possible` | `rare` | Meaning                                                                                                                                                    |
| ---------- | ---------- | ---------- | ---------- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `critical` | `blocking` | `blocking` | `blocking` | `fix`  | Data is lost or corrupted, privacy or security is exposed, a user is charged wrongly or cannot use the product, CI is down for everyone, or a secret leaks |
| `high`     | `blocking` | `blocking` | `fix`      | `fix`  | A main flow fails with no workaround or shows a wrong result, or a build breaks with nothing pointing to the cause                                         |
| `medium`   | `fix`      | `fix`      | `fix`      | `nit`  | A recoverable error, a flow that works only with a workaround, a measurably slower frequent path, or a failure made undiagnosable                          |
| `low`      | `nit`      | `nit`      | `nit`      | `nit`  | A visible cosmetic defect, or a small measurable cost on a path nobody hits often                                                                          |
| `none`     | `nit`      | `nit`      | `nit`      | `nit`  | A defect with no tangible consequence, where the wrong behavior changes no result                                                                          |

## Affects

What the problem reaches when it occurs.

| Affects    | Meaning                                                                                |
| ---------- | -------------------------------------------------------------------------------------- |
| `ci`       | The pipeline and its checks, such as a CI run that fails or flakes                     |
| `codebase` | The conventions, style, organization and maintainability of the code itself            |
| `cost`     | AI tokens, CI minutes or cloud spend                                                   |
| `user`     | Someone using the product                                                              |
| `workflow` | The local tooling a developer works through, such as hooks, skills, agents and scripts |

## Authority

What backs a piece of feedback, which decides how far it binds.

| Authority    | Meaning                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------- |
| `preference` | Anything else, a local rule or a convention not yet landed included. An item with no rating rates `nit`                    |
| `repo`       | A rule or a lens landed on `main`, the committed `CLAUDE.md`, lint, typecheck or tests. An item with no rating rates `fix` |
| `request`    | The developer asked for the item in the review's invocation. An item with no rating rates `fix`                            |

## Verdict

What the reader concluded about a piece of feedback after checking it against the code.

| Verdict     | Meaning                                                                               |
| ----------- | ------------------------------------------------------------------------------------- |
| `confirmed` | A refuter found a reachable path to the failure                                       |
| `contested` | A refuter could not decide, and named the concrete blocker                            |
| `latent`    | A refuter found no path, and only an invariant nothing enforces holds the failure off |
| `refuted`   | A refuter showed the failure cannot happen                                            |
| `unrefuted` | No refuter ran on the finding                                                         |

## Severity floors

The lowest severity a band of properties may take. A finding or question lists the floor classes
below that apply to it in its floors field, and the list is empty when none applies. The floor does
not rate a severity: the pipeline does. A classification can carry a floor of its own, which an item
classified under it never rates below, whatever its band, its authority or its affects cap. An item
classified as `documentation.bookkeeping`, a plan's own bookkeeping, stays at nit even where it
breaks a committed rule, and only a floor class it lists raises it.

| Floor class                  | Lowest severity | Meaning                                                       |
| ---------------------------- | --------------- | ------------------------------------------------------------- |
| `documentation-untrue`       | `fix`           | A statement in documentation made untrue                      |
| `error-swallowed`            | `fix`           | An error caught and swallowed                                 |
| `finite-branching-unchecked` | `fix`           | Branching over a finite type that the compiler does not check |
| `performance`                | `fix`           | A measurable performance cost                                 |
| `untrusted-assertion`        | `fix`           | An `as` assertion on an untrusted value                       |

## Source kinds

The places a piece of feedback can come from.

| Source kind   | Meaning                                                              |
| ------------- | -------------------------------------------------------------------- |
| `bot`         | An automated reviewer account, such as Copilot                       |
| `built-in`    | Claude Code's built-in `/code-review` command                        |
| `human`       | A person reviewing the pull request                                  |
| `own`         | One of this repository's own reviewers or lenses                     |
| `request`     | The developer, asking for the item directly with no review behind it |
| `third-party` | A skill from outside this repository                                 |
| `unknown`     | A producer whose kind cannot be determined                           |
