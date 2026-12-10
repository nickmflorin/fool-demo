---
description:
  "In the tooling workspaces, all logic over the repository is a method or property on a model in
  tooling/monorepo/src/model, reached through the Repository model where it reads the checkout's own
  data and through its own named constructor otherwise, and added where none fits; a hook, a script
  or a validator holds only the flow of its process, tooling/lib knows no other workspace's subject,
  and a sibling that breaks this is migration debt, never precedent"
paths:
  - 'tooling/*/src/**'
select:
  acts: ['plan', 'design-document']
  design-units: ['prose', 'code-block', 'tree']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.modules']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/architecture/tooling-models.md -->

# Tooling Models

In every workspace under `tooling/`, all logic over the repository is centralized on models.
`tooling/monorepo/src/model/` holds every model and all logic characteristic of a model, and every
other file holds only the flow of its own process.

- This rule decides what shape the logic takes and which layer holds it. Which file and folder it
  sits in within its module is `docs/wiki/practices/monorepo/structure/packages/tooling/modules.md`.
- **`@tooling/agents`, `@tooling/docs` and `@tooling/github` define no model**: they run the models
  in their scripts, hooks and other processes.
- **A model that needs what a process workspace provides still lives in
  `tooling/monorepo/src/model/`**: it declares the interface of what it needs in its own
  `types.mts`, such as the git operations it asks for, and takes an implementation through its named
  constructor, which the process passes in, as `GitClient` implements a model's git interface.

## Logic Characteristic of a Model

- **Logic is characteristic of a model where it reads, derives or decides something about the
  repository's data or about a rule's tests.**
- **The test is that the answer is the same whichever command, hook or script asks.** Logic that
  passes is a model's, whichever consumer needed it first.
- **Logic is flow where it decides how one process obtains its inputs or reports its output.** Flow
  is the only logic a file outside the model layer holds.
- **The subjects are the repository's things**: a workspace, a manifest, an agent definition, a
  rule, a skill, a hook, a checkout, a documentation page, and whatever else the tooling reads or
  acts on.
- **A scan of the files a rule governs, a comparison against a base, a finding, its kind and the
  line that renders it are each characteristic of a model.**

## A Model's Home and Its Entry on the Repository

- **The model layer is organized modules**: a folder per subject under
  `tooling/monorepo/src/model/`, a model per class, and a collection model per set of models.
- **A model that owns the subject takes the behavior**, as a method where it takes arguments and a
  property where it does not.
- **Where no model owns the subject, a model is added** in `tooling/monorepo/src/model/`, rather
  than a function beside the consumer.
- **A function whose parameter is a model instance is that model's method.** A consumer never
  declares `emitsOf(workspace, path)` where `workspace.emitsOf(path)` could exist.
- **A consumer reaches a model that reads the checkout's own data through the `Repository` model**,
  which builds that model lazily and exposes it as a property, or as a method where it takes
  arguments. The checkout's own data is its root, its manifests, its rule corpus and its file tree.
- **A subject that reads the checkout's own data, and that the `Repository` does not reach, gains
  its model and its entry on the `Repository` in the same change.**
- **A model whose inputs all arrive as arguments never gains an entry on the `Repository`.** It is
  built by its own named constructor and imported where it is used.
- **The types of a model's answers sit in the model's `types.mts`**: a finding kind, a finding type
  and a verdict type among them.
- **A table of facts is config** in `tooling/monorepo/src/config/`, read by the model that applies
  it or by the consumer, never declared inside the method or the hook. A threshold and a ceiling are
  such tables. Where a table lives is
  `docs/wiki/practices/monorepo/structure/packages/tooling/contract.md`.

```typescript
// Correct: the emitted files are a fact about the workspace, so the workspace answers for them.
// tooling/monorepo/src/model/workspace/workspace.mts
export class Workspace {
  public emitsOf(path: string): null | readonly WorkspaceEmit[] {
    /* ... */
  }
}

// a script in @tooling/agents
const emits = workspace.emitsOf(path);

// Disallowed: the same behavior as a function in the consumer, taking the model as a parameter.
// a script in @tooling/agents
const distLayoutOf = (workspace: Workspace, path: string): null | readonly WorkspaceEmit[] => {
  /* ... */
};

const emits = distLayoutOf(workspace, path);
```

```typescript
// Correct: the definition's declared tiers answer through the model, and config holds only the
// default for a type with no definition.
// tooling/monorepo/src/model/claude/agent.mts
export class AgentDefinition {
  public admitsTier(request: AgentTierRequest): boolean {
    /* asks the AgentTierSet built from the definition's own models */
  }
}

// a hook in @tooling/agents
if (!definition.admitsTier(request)) {
  /* ... */
}

// Disallowed: the hook declares the policy table and the decision, so no other reader of an agent
// definition can ask the same question.
// a hook in @tooling/agents
const TierPolicy = { explore: ['haiku'], review: ['opus', 'sonnet'] } as const;

if (!TierPolicy[definition.name]?.includes(request.model)) {
  /* ... */
}
```

## What a File Outside the Model Layer Holds

- **A hook, a script or a validator holds only the flow of its event or command.** That flow is the
  logic no model could express, even a model added for the purpose.
- **Each file outside the model layer holds what its row names, and nothing else:**

  | The file                             | Holds                                                                                                                                                  |
  | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | An `exec.mts`                        | The run: it reads its arguments, resolves process inputs such as the root or a base ref, calls model methods, prints the report and sets the exit code |
  | A sibling of an `exec.mts`           | A part of that flow a spec imports: the argument parser, the report printer, or a `main` that takes the arguments and returns the exit status          |
  | A `hook.mts`                         | The handler: it reads the payload, asks the models and returns the hook's decision                                                                     |
  | A module file in a process workspace | The wiring its entries share: a loader table, a registration or a command line                                                                         |

- **No such file declares a function that reads the repository, scans files, compares against a base
  or formats one finding.** A `main.mts` or a `command.mts` that exports one holds a model's logic.
- **Printing a report is flow only in its order, its headings, its counts and its verbosity.** The
  text of one finding is a property of the finding.
- **Logic that an existing model cannot express, but a new one could, is a new model.**
- **Logic a second entry point, a hook or a spec of the logic needs is a model's**, never a sibling
  file's.

```typescript
// tooling/monorepo/src/model/orders/orders.mts, invented and declared here for the example.
export class Orders {
  public findingsSince(base: string): readonly OrderFinding[] {
    /* scans the orders, compares them with the base, and returns what the change added */
  }
}

// Correct: the validator resolves its one process input, asks the model the Repository reaches,
// prints and exits.
// tooling/<workspace>/src/orders/validation/validate-orders/exec.mts
const findings = Repository.current().orders.findingsSince(baseRefOf(process.argv));

for (const finding of findings) {
  process.stderr.write(`${finding.line}\n`);
}
process.exitCode = findings.length === 0 ? 0 : 1;

// Disallowed: the validator's sibling holds the scan, the comparison and the formatting as free
// functions, so no other entry, hook or model can ask the same questions.
// tooling/<workspace>/src/orders/validation/validate-orders/main.mts
export const scanOrders = (root: string): readonly OrderFinding[] => {
  /* ... */
};
export const ordersAtBase = ({ base, root }: OrdersAtBaseOptions): readonly OrderFinding[] => {
  /* ... */
};
export const defectsOf = (findings: readonly OrderFinding[]): readonly string[] => {
  /* ... */
};
```

## What `@tooling/lib` May Know

- **`@tooling/lib` holds a generic reader or helper**: a reader of structured data from a format
  (markdown, JSON, frontmatter, a shell command), or a helper a process runs with.
- **A declaration in `@tooling/lib` knows nothing of any other workspace's subject.** It declares no
  rule's threshold or ceiling, no finding kind, no finding or verdict type, no comparison against a
  base and no validation of any subject.
- **A module under `tooling/lib/src/markdown/` returns only the structure of a markdown text**: its
  headings, sections, paragraphs, sentences, lists, tables and fences. Whether that structure is
  acceptable is a model's answer.
- **The test is that the declaration's name and doc make sense to a reader who has never seen
  another tooling workspace.**

```typescript
// Correct: the reader returns what the text holds, and the model judges it against config.
// tooling/lib/src/markdown/sections.mts
export const sectionsOf = (text: string): readonly MarkdownSection[] => {
  /* ... */
};

// tooling/monorepo/src/model/orders/order-page.mts
export class OrderPage {
  public get findings(): readonly OrderPageFinding[] {
    /* reads sectionsOf(this.text) against the ceilings config declares */
  }
}

// Disallowed: the reader declares a check's kinds and its verdict, so the library knows what one
// consumer does with the sections.
// tooling/lib/src/markdown/sections.mts
export const SectionFindingKinds = ['long-paragraph', 'long-run'] as const;
export const sectionFindingsOf = (text: string): readonly SectionFinding[] => {
  /* ... */
};
```

## An Existing Sibling Is Migration Debt, Never Precedent

- **A file that breaks this rule is migration debt, however many siblings share its shape**, per the
  section on converting code a change edits in `docs/wiki/practices/workflow/change-scope.md`.
- **A new entry point, hook or validator follows this rule, never the shape of the entries beside
  it.** Its report names the siblings that break the rule, per
  `docs/wiki/practices/workflow/rule-precedence.md`.
- **A brief or a plan never tells an author to model a new structure on a sibling.** It names the
  model that owns the behavior and how a consumer reaches it: its entry on the `Repository`, or its
  named constructor where the model reads nothing from the repository, per
  `docs/wiki/practices/workflow/subagent-dispatch.md`.

```text
Correct: the brief names the owner and the flow, and the author writes to the rule.
  "Add `Orders.findingsSince` in tooling/monorepo/src/model/orders/, reached as
   `repository.orders`. The validator's exec.mts resolves the base ref, calls it and prints."

Disallowed: the brief names a sibling as the template, so its free functions are copied.
  "Add a validate-orders validator. Model it on validate-invoices beside it."
```
