<!-- Rule-sync: 16ce0733814b -->

# Tooling Models

This page argues why, in the tooling workspaces, all logic over the repository is centralized on
models in `tooling/monorepo/src/model/`, why a model is added where none fits, why a hook, a script
or a validator keeps only the flow of its process, why `@tooling/lib` knows no other workspace's
subject, and why a sibling that breaks the rule is never a template.

## Content

The workspaces under `tooling/` all read and act on the same things: workspaces, manifests, agent
definitions, rules, skills, hooks, checkouts, pages. `tooling/monorepo/src/model/` gives each of
those an object, and the rule is that all logic over one of them goes on its object, while every
other file holds the flow of one process and `@tooling/lib` holds generic readers beneath them all.
It is an architectural rule rather than a rule of code organization: it does not say which file a
declaration sits in, but which layer holds the logic and what kind of thing carries it.

The model layer is the foundation, and `@tooling/agents`, `@tooling/docs` and `@tooling/github`
define no model: they run the models in their scripts, hooks and other processes. A model that needs
what a process workspace provides, git above all, still lives in the model layer. It declares the
interface of what it needs and takes an implementation through its named constructor, which the
process passes in, so a model never moves into `@tooling/github` to reach `git`, where every other
workspace would then have to reach past the model layer for it.

The developer who set it described the failure it answers as tacking on more and more functions
every time something is done in tooling, and asked that every addition and modification be
approached from an object-oriented lens, establishing models for things rather than scattering
functions.

### What Belongs Here

This page decides which layer of the tooling workspaces holds a piece of logic and what shape it
takes there: a model's method or property, a model's config, a consumer's flow, or a generic reader
in `@tooling/lib`.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which file and folder a declaration sits in within its module**:
  [Tooling Modules](../monorepo/structure/packages/tooling/modules.md)
- **Where a table of config lives, and what every tooling package carries**:
  [Tooling Packages](../monorepo/structure/packages/tooling/contract.md)
- **Which domain and workspace a declaration belongs to across the repository**:
  [Domain Placement](./domain-placement.md)

## Logic Characteristic of a Model

Logic is characteristic of a model where it reads, derives or decides something about the
repository's data or about a rule's tests. A scan of the files a rule governs, a comparison against
a base, a finding, its kind and the line that renders it all qualify. The other kind of logic is
flow, which decides how one process obtains its inputs or reports its output.

The line needs a test a writer can apply in seconds, because the judgment is made at the first
declaration of every change. The test is whether the answer is the same whichever command, hook or
script asks. Which sections of a page exceed a ceiling is the same answer for a validator, a write
gate and a report, so it is a model's. Which base ref this run compares against, and whether it
prints a count or every line, differ per process, so they are flow.

## Scattered Functions Fragment a Subject

A function beside its consumer is the cheapest way to answer the question in front of the writer. A
script that needs a workspace's emitted output for a path gets it by writing
`distLayoutOf(workspace, path)` in that script. The next consumer to need the same answer does not
look in that script, so it writes its own, or imports a script's private helper, and the subject of
a workspace's emitted files now has two partial answers in two consumers, neither of them on the
workspace.

A method on the model puts every answer about a subject where a reader of the subject looks for it.
Whoever holds a `Workspace` finds `emitsOf` by completion, and a change to how emits are resolved is
one edit that every consumer receives:

```typescript
// Correct: the emitted files are a fact about the workspace, so the workspace answers for them.
// a script in @tooling/agents
const emits = workspace.emitsOf(path);

// Disallowed: the consumer answers for the workspace, and the next one writes the answer again.
// a script in @tooling/agents
const distLayoutOf = (workspace: Workspace, path: string): null | readonly WorkspaceEmit[] => {
  /* ... */
};

const emits = distLayoutOf(workspace, path);
```

A function whose first parameter is a model instance is the clearest sign. It is already a method in
everything but placement, and leaving it outside the class costs the discoverability and the single
edit without buying anything back.

## A Missing Model Is Added, Not Worked Around

The rule reaches further than putting behavior on the models that exist. Where the subject has no
model, the answer is a new model in `tooling/monorepo/src/model/`, not a function in the consumer on
the grounds that nothing fits. "Cannot be expressed on a model" means cannot be expressed on any
model, including one added for the purpose. A skill's frontmatter with no model, or a hook's
registration with no model, is a model that has not been written yet.

## The Repository Is the Entry to Every Model That Reads the Checkout

The model layer is organized modules: a folder per subject, a model per class, and a collection
model per set of models. A consumer reaches each model that reads the checkout's own data (its root,
its manifests, its rule corpus, its file tree) through the `Repository` model, which builds that
model lazily and exposes it as a property, or as a method where it takes arguments. One entry is
what makes such a model findable. A consumer holding a `Repository` finds every such subject by
completion, and a subject built in a consumer from a root path is one the next consumer builds
again.

A subject that reads the checkout and that the `Repository` does not reach therefore gains its model
and its entry on the `Repository` in the same change. Leaving the entry for later is how a subject's
logic stays in the consumer that first needed it: with no way in, the function beside the caller is
the only form the writer can finish. The types of a model's answers, a finding kind and a verdict
type among them, sit in the model's `types.mts` for the same reason, since a type declared beside
one consumer is a type the next consumer redeclares.

A model whose inputs all arrive as arguments never gains an entry on the `Repository`. It is built
by its own named constructor and imported where it is used. The repository is not an input to such a
model, so an entry would pass every argument straight through to the class while implying a
dependency on the checkout that the model does not have, and it would teach the next writer to add
an entry for every class whatever it reads.

## A Table of Facts Is Config the Model Reads

A policy such as which model tiers an agent admits is two things: a table of facts and a decision
over it. A table edited by someone who wants to change the policy is config, so it sits in
`tooling/monorepo/src/config/` where such tables live; for agent tiers that table is only the
default for a subagent type with no definition file, because each definition declares its own tiers
in its frontmatter. The decision is the model's: `AgentTierSet.admits` answers for a definition's
declared tiers and for the default alike, and `AgentDefinition.admitsTier` goes through it. A hook
that declared both would leave every other reader of an agent definition unable to ask the same
question.

```typescript
// Correct: the agent definition answers from its own declared tiers, through the model.
// a hook in @tooling/agents
if (!definition.admitsTier(request)) {
  /* ... */
}

// Disallowed: the hook declares the policy and the decision, so nothing else can ask the question.
// a hook in @tooling/agents
const TierPolicy = { explore: ['haiku'], review: ['opus', 'sonnet'] } as const;

if (!TierPolicy[definition.name]?.includes(request.model)) {
  /* ... */
}
```

## A File Outside the Model Layer Holds Flow Alone

What genuinely cannot be a model is the flow of an event or a command: a hook reading its payload,
calling the models in the order its event requires, and deciding what to report; a script parsing
its arguments and printing a result. That flow belongs to the entry point, and it is all the entry
point holds. Each file outside the model layer holds one part of it:

| The file                             | Holds                                                                                                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| An `exec.mts`                        | The run: it reads its arguments, resolves process inputs such as the root or a base ref, calls model methods, prints the report and sets the exit code |
| A sibling of an `exec.mts`           | A part of that flow a spec imports: the argument parser, the report printer, or a `main` that takes the arguments and returns the exit status          |
| A `hook.mts`                         | The handler: it reads the payload, asks the models and returns the hook's decision                                                                     |
| A module file in a process workspace | The wiring its entries share: a loader table, a registration or a command line                                                                         |

A sibling file beside an `exec.mts` exists so a spec can import the flow without running it. That
purpose is also how logic leaks: a `main.mts` or a `command.mts` is importable, so the scan, the
comparison and the formatting written there pass their specs and look finished. They are still a
model's logic in a file only one entry may import, and the second process that needs the same scan
copies it.

A validator is the entry most often written with its logic beside it, because its whole purpose
reads as one function: scan, compare, format, exit. Only the last step and the choice of base are
the validator's own. The pair below shows the same validator both ways, over an invented collection
model:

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

Printing a report is flow only in its order, its headings, its counts and its verbosity. The text of
one finding is a property of the finding, which is why `finding.line` is read from the model and the
validator declares no formatter.

## `@tooling/lib` Knows No Other Workspace's Subject

`@tooling/lib` sits beneath every tooling workspace, so whatever it declares is in reach of all of
them. It holds a generic reader of structured data from a format (markdown, JSON, frontmatter, a
shell command) or a helper a process runs with. It declares no rule's threshold or ceiling, no
finding kind, no finding or verdict type, no comparison against a base and no validation of any
subject.

The restriction exists because a reader that knows its consumer stops being a reader. A markdown
module that returns sections serves a validator, a generator and a write gate alike. One that
returns a check's findings serves that check, and it carries the check's kinds and ceilings into a
package no rule or model is supposed to reach. A module under `tooling/lib/src/markdown/` therefore
returns only the structure of a markdown text, and whether that structure is acceptable is a model's
answer.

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

The test is that a declaration's name and doc make sense to a reader who has never seen another
tooling workspace.

## An Existing Sibling Is Migration Debt, Never Precedent

The entries written before this rule keep their logic in a file beside `exec.mts`, and a folder of
them looks like a convention. It is migration debt, as
[Change Scope](../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep)
defines it: each converts in a change that already edits it. A new entry point, hook or validator
follows the rule and never the shape of the entries beside it, and its report names the siblings
that break the rule, as [Rule Precedence](../workflow/rule-precedence.md) requires.

The copy usually starts one step earlier, in the brief or the plan. An author told to model a new
validator on the one beside it reproduces that validator's structure faithfully, free functions
included, and nothing in the instruction sends the author to the rule. A brief or a plan therefore
never names a sibling as the template for a structure this rule governs. It names the model that
owns the behavior and how a consumer reaches it: its entry on the `Repository`, or its named
constructor where the model reads nothing from the repository, as
[Subagent Dispatch](../workflow/subagent-dispatch.md) requires of every brief for tooling code.

```text
Correct: the brief names the owner and the flow, and the author writes to the rule.
  "Add `Orders.findingsSince` in tooling/monorepo/src/model/orders/, reached as
   `repository.orders`. The validator's exec.mts resolves the base ref, calls it and prints."

Disallowed: the brief names a sibling as the template, so its free functions are copied.
  "Add a validate-orders validator. Model it on validate-invoices beside it."
```

## What the Models Cost

The models are a shared surface. Every method added to one is read by every consumer of the model,
and `@tooling/monorepo` grows with each subject the tooling touches. That cost is accepted because
the alternative grows faster: functions in consumers multiply with the consumers, while a method is
written once per subject.

The rule also asks more of a writer at the start of a change. Adding a model where none exists is
more work than a function beside the caller, and deciding whether logic is the model's or the flow's
is a judgment the function never forced. That judgment is the point: it is the moment the subject's
behavior gets one home.
