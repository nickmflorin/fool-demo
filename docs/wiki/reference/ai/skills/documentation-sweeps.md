# The Documentation Sweep Skills

Several skills sweep the repository's comments, long code lines, JSDoc and markdown, and their names
overlap enough to be confused. One umbrella skill, `refining-documentation`, runs a chain of them in
a fixed order, one sweeps the reference pages on its own, and each owns one kind of fix. This page
draws how they fit together: which skill runs which, what passes between them, the order of a pass,
and which skill a given kind of text belongs to.

## The Skills in the Family

A shard is the slice of a sweep's work that one agent takes, with files no other agent holds. The
table lists each skill with the one kind of fix it owns, the scope it takes, and the agent it sends
a shard to:

| Skill                      | What it fixes                                                                      | Scope it takes                                             | Agent                |
| -------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------- |
| `normalizing-comments`     | Layout and hygiene of every comment and JSDoc block, never what a JSDoc block says | A file list, an area prefix, a scope or the branch's files | `comment-judge`      |
| `wrapping-strings`         | Code lines past the line limit that a string causes                                | A scope, a branch, the repository or a file list           | None                 |
| `rewriting-jsdoc`          | The content and shape of JSDoc blocks, through fixes the run names                 | The blocks a branch touched, or a swept scope              | `jsdoc-rewriter`     |
| `rewriting-prose`          | The form of wiki pages and library rules, never a requirement                      | A scope, a branch or the repository                        | `prose-rewriter`     |
| `docs-sweeping-references` | Pages under `docs/wiki/reference/`, each statement held to the code                | A reference directory, in small batches of pages           | `references-sweeper` |
| `refining-documentation`   | Nothing itself: it runs its children over one scope and reports on all of them     | `--scope`, `--branch` or `--all`                           | None                 |

### The Hierarchy Under `refining-documentation`

`refining-documentation` is the parent of the chain: it fixes nothing itself and runs each child as
that child's own skill. The diagram shows the children left to right in the order they run, what
each one fixes, and beneath that the agent the child dispatches:

```text
                                     refining-documentation
                                                │
            ┌───────────────────────┬───────────┴───────────┬───────────────────────┐
            ▼                       ▼                       ▼                       ▼
  normalizing-comments      wrapping-strings         rewriting-jsdoc         rewriting-prose
    1. comment layout      2. long code lines       3. JSDoc content        4. markdown form
            │                                               │                       │
            ▼                                               ▼                       ▼
      comment-judge             no agent             jsdoc-rewriter          prose-rewriter
```

An arrow runs from a skill to what it runs, and the number is a child's place in the order.
`wrapping-strings` dispatches no agent: its script makes the changes, and the session works by hand
what the script could not split. `rewriting-jsdoc` dispatches `jsdoc-rewriter` only in its sweep
mode, which a named scope selects.

### The Skills Outside the `refining-documentation` Chain

`docs-sweeping-references` and `ai-sweeping-doc-debt` also write documentation prose, and neither
runs under `refining-documentation`. The diagram draws the boundary, with what the skills on each
side of it do:

```text
 ┌─ inside the chain ─────────────────────────────────────────────────────────────────────────┐
 │  normalizing-comments ─▶ wrapping-strings ─▶ rewriting-jsdoc ─▶ rewriting-prose            │
 │  run in that order by refining-documentation, and each invocable on its own                │
 │  each sweeps existing text, and a proof holds the code or a page's invariants unchanged    │
 └────────────────────────────────────────────────────────────────────────────────────────────┘

 ┌─ outside the chain ────────────────────────────────────────────────────────────────────────┐
 │  docs-sweeping-references   corrects each false statement of a reference page against the  │
 │                             code, and a stale comment or configuration value in the code   │
 │  ai-sweeping-doc-debt       writes prose that does not exist yet, from the doc-debt ledger │
 └────────────────────────────────────────────────────────────────────────────────────────────┘
```

`docs-sweeping-references` takes a reference directory where the chain takes a scope, and it reads
every statement of a page against the code. `rewriting-prose` reaches a reference page too, for its
form alone: it records a statement the code contradicts and leaves the page as it reads.
`ai-sweeping-doc-debt` is not a sweep of existing text. It writes the JSDoc that code-writing agents
left out of the declarations they added, from the session's doc-debt ledger, where the write gate
records each such declaration.

`docs-sweeping-references` calls no skill of the chain, and it meets JSDoc at the detail a page
carries about a single declaration. `references-sweeper` removes such a passage and returns it with
the declaration's path and name, and the session writes it as that declaration's JSDoc where the
governing rule admits one. The agent's definition sends a declaration that sits in a script through
`ai-sweeping-doc-debt` and its `prose-writer` instead.

## Which Skill a Kind of Text Belongs To

A request names a kind of text, and the kind picks the skill. The tree forks on what the text is,
and each branch ends at the skill that owns it:

```text
 the text to sweep
 ├─ declarations a code agent left bare or stale, this session ─────────▶ ai-sweeping-doc-debt
 ├─ text in a source file
 │   ├─ a comment's wrapping, references, history or lowercase start ───▶ normalizing-comments
 │   ├─ a code line a string pushes past the limit ─────────────────────▶ wrapping-strings
 │   └─ what a JSDoc block says, or whether it exists ──────────────────▶ rewriting-jsdoc
 ├─ a markdown page
 │   ├─ under docs/wiki/reference/, its statements held to the code ────▶ docs-sweeping-references
 │   └─ any page in scope, its form held to the documentation rules ────▶ rewriting-prose
 └─ comments, strings, JSDoc and markdown together, over one scope ─────▶ refining-documentation
```

A single kind of fix is its own skill alone, and the umbrella is for the case where comments, JSDoc
and markdown are brought onto the rules together.

## The Calls Among the Skills and Agents

Each skill in the family can be invoked on its own, and some of them run another skill or dispatch
an agent. An agent belongs to one skill: each agent's definition under `.claude/agents/` names the
skill that launches it and admits no other.

### The Call Graph of the Family

The graph reads left to right: a request invokes a skill, and the skill runs what its row points to.
A callee marked `skill` is another skill's whole procedure, and one marked `agent` is a subagent the
session dispatches:

```text
 a request for one skill
 ├─▶ refining-documentation ───┬─▶ normalizing-comments      skill, without its long-lines step
 │                             ├─▶ wrapping-strings          skill
 │                             ├─▶ rewriting-jsdoc           skill
 │                             └─▶ rewriting-prose           skill
 ├─▶ normalizing-comments ─────┬─▶ comment-judge             agent, one per shard
 │                             ├─▶ wrapping-strings          skill, from its long-lines step
 │                             └─▶ rewriting-jsdoc           skill, over a ledger that is not empty
 ├─▶ wrapping-strings                                        no agent and no skill
 ├─▶ rewriting-jsdoc ──────────┬─▶ jsdoc-rewriter            agent, one per shard, in sweep mode
 │                             └─▶ a fixer agent             for an area's jsdoc:changed findings
 ├─▶ rewriting-prose ──────────┬─▶ prose-rewriter            agent, one per shard
 │                             ├─▶ a fixer agent             for a page the proof restored
 │                             └─▶ ai-modifying-rule-skill   skill, to amend a rule a drift names
 ├─▶ docs-sweeping-references ───▶ references-sweeper        agent, one per batch of pages
 └─▶ ai-sweeping-doc-debt ───────▶ prose-writer              agent, continued with SendMessage
```

A ledger is a file where a shard agent records, one line each, what it may not settle itself.
`rewriting-jsdoc` and `rewriting-prose` send what a check or a proof reports to a fixer agent, and
neither skill names that agent's type.

### The `long-lines` Step Alone and Under a Pass

`wrapping-strings` is reached through `normalizing-comments` or as a child of the umbrella, and
never both in one run. Under `refining-documentation` the `long-lines` step is left off, so the
comment sweep commits before any string is split. The diagram draws the steps of
`normalizing-comments` in each case:

```text
 normalizing-comments, invoked on its own
   wrap ─▶ expand ─▶ refs ─▶ case ─▶ durable ─▶ judge ─▶ long-lines ─▶ verify
                                                             │
                                                             ▼
                                                     wrapping-strings

 refining-documentation, running the chain
   ├─▶ normalizing-comments    wrap ─▶ expand ─▶ refs ─▶ case ─▶ durable ─▶ judge ─▶ verify
   └─▶ wrapping-strings        the next child, run on its own
```

## What Passes Between the Skills

A child of the chain hands the next one a committed tree, and `normalizing-comments` also hands
`rewriting-jsdoc` a ledger. `docs-sweeping-references` sits outside the chain and passes it nothing.

### What Each Child Hands the Next

The diagram shows each hand-off inside the chain, labelled with what crosses it:

```text
 normalizing-comments ──┬── a committed tree: comments in their final layout ──▶ wrapping-strings
                        └── a ledger of JSDoc candidates ──────────────────────▶ rewriting-jsdoc

 wrapping-strings ───────── a committed tree: every string's value unchanged ──▶ rewriting-jsdoc

 rewriting-jsdoc ───────┬── a committed tree: blocks on the corpus ────────────▶ rewriting-prose
                        └── a reference statement a rewrite made false ────────▶ rewriting-prose
```

The corpus is the set of commenting and documentation rules the sweeps bring text onto. A reference
statement that a JSDoc rewrite made false reaches `rewriting-prose` as drift, a page that disagrees
with its library rule or with the code, and that skill ledgers it and leaves the page as it reads.

### The Ledger `comment-judge` Fills

`normalizing-comments` never changes what a JSDoc block says, so `comment-judge` appends each
problem it finds in a block to the ledger file its brief names. The diagram shows the kinds of line
in that ledger and where each one goes:

```text
 the ledger file comment-judge appends to
 ├── extract: a comment an extraction would name ─────▶ rewriting-jsdoc, under its extract fix
 ├── durable: a specific in a JSDoc block ────────────▶ rewriting-jsdoc, under its durable fix
 ├── any other problem in a JSDoc block ──────────────▶ rewriting-jsdoc
 └── durable: a comment's point that no tool holds ───▶ the developer
```

`extract:` and `durable:` open the reason of a ledger line. The commit of the comment sweep names
how many ledger lines it hands over and the extraction candidates among them, and the session runs
`rewriting-jsdoc` over the ledger before the final push where the ledger is not empty.

### What the Ledgers and the Queue Hand the Developer

Each shard agent of `rewriting-jsdoc` and `rewriting-prose` writes a ledger of its own, which
`sweeps:ledger-merge` combines once the last shard reports, and `wrapping-strings` writes a queue of
what its script could not split. The table lists what in them reaches the developer:

| Line or entry                             | Written by                                          | What happens to it                                                                  |
| ----------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `drift:`, `transitional:`                 | `prose-rewriter`                                    | `rewriting-prose` asks the developer, one question to a line                        |
| `structure:`, `redundancy:`               | `prose-rewriter`                                    | Listed in the report as a change of its own                                         |
| `move:`                                   | `jsdoc-rewriter`                                    | Listed in the report, for a later pass to place the sentence                        |
| `extract:` that the proof could not clear | `jsdoc-rewriter`                                    | Listed in the report as an extraction not made                                      |
| `durable:` on a point no tool holds       | `comment-judge`, `jsdoc-rewriter`, `prose-rewriter` | The developer decides whether a tool holds the specific or the sentence generalizes |
| An entry in `unsplittable.jsonl`          | `strings:reflow`                                    | The session works it by hand, and the report names each string left long            |

## The Order of a Documentation Pass

`refining-documentation` runs its children one after another, and a child starts only once the one
before it has committed its last area. An area is the part of a scope that a child proves, checks
and commits together. `normalizing-comments`, `rewriting-jsdoc` and `rewriting-prose` each land in
commits of their own, so a pass produces a series of commits per child and never one commit for the
whole pass. `wrapping-strings` names no commit and no areas: it runs once over the scope.

### The Timeline of a Pass

The diagram draws one pass with time running left to right, each child on a row of its own:

```text
 normalizing-comments  ├─ area ● area ●
                                      │
 wrapping-strings                     └─▶├─ one run over the scope
                                                        │
 rewriting-jsdoc                                        └─▶├─ area ● area ●── typecheck
                                                                          │
 rewriting-prose                                                          └─▶├─ area ● area ●
```

Each `●` is a commit that lands one area, and a down-arrow leaves a child's last commit, where the
next child starts. The diagram draws two areas to a child that has areas, and a pass has as many as
its scope resolves into. `wrapping-strings` draws no `●`, because its skill page names neither areas
nor a commit. `rewriting-jsdoc` runs one typecheck once its last area is committed, of each
workspace that gained an `extract`.

### The Reason for the Order of the Children

Each child runs where it does because of what the child after it reads:

- **`normalizing-comments` first**: the JSDoc step reads blocks in their final layout, and the
  extraction candidates `comment-judge` ledgered are known before it starts
- **`wrapping-strings` second**: a string is split once the comment layout around it has settled,
  and the split keeps every value, so nothing the JSDoc step reads has changed
- **`rewriting-jsdoc` third**: the reference pages the prose step sweeps describe declarations whose
  blocks are already on the corpus
- **`rewriting-prose` last**: a reference statement a JSDoc change made false is drift the prose
  step ledgers, never a page edited before its subject settled

### The Switches of a Pass

Each switch of `refining-documentation` acts on one layer of the pass. The diagram sets each switch
beside its layer, and beneath `--fix` the switch a child's list arrives on:

```text
 refining-documentation
 ├─ the files      --scope <paths…>, --branch <base> or --all    names one scope for every child
 │                 --exclude <paths…>                            passes to every child unchanged
 ├─ the areas      --split <n>                                   passes to every child unchanged
 ├─ the children   --steps comments,strings,jsdoc,prose          a step left out is skipped
 └─ the fixes      --fix <child>=<list>                          names one child's fix list
                   ├─ jsdoc=<list> ─────▶ rewriting-jsdoc    --fix <list>
                   ├─ prose=<list> ─────▶ rewriting-prose    --fix <list>
                   └─ strings=<list> ───▶ wrapping-strings   --steps <list>
```

A child with no list runs every fix it has. `--steps` names something different on each skill that
takes it: the children to run on `refining-documentation`, the skill's own steps on
`normalizing-comments`, and `split`, `pack` or both on `wrapping-strings`.

## The Run Inside a Child That Dispatches Agents

A child that dispatches agents runs one shape. A script or the sweep engine cuts the work into
shards, the session turns bulk mode on, one agent takes each shard, the session turns bulk mode off,
and the session then proves, checks and commits the result. Bulk mode is the `prose` profile of
`bulk-edit`, under which the write gate, the prose deferral, the per-write check runner and the
doc-debt ledger are skipped for the checkout, because the shard agents are the prose authors. The
children that run this shape are:

1. **`normalizing-comments`**: a script makes every change that has one right answer and queues the
   rest for `comment-judge`
2. **`rewriting-jsdoc`**: the sweep engine cuts a scope's blocks into shards for `jsdoc-rewriter`
3. **`rewriting-prose`**: the sweep engine cuts a scope's pages into shards for `prose-rewriter`

### The Steps of `normalizing-comments`

The diagram follows one run of `normalizing-comments` from its arguments to its commit, with every
step switched on:

```text
 the arguments: the steps and the files
        ▼
 comments:reflow, as a dry run and then with --apply
        │   wrap, expand, refs, case and durable, then the queues written to --queue-out
        ▼
 bulk-edit prose ─┬─▶ comment-judge, a shard of source files ─┐
        │         ├─▶ comment-judge, a shard of source files ─┼─▶ bulk-edit off
        │         └─▶ comment-judge, a shard of spec files ───┘
        ▼
 long-lines: wrapping-strings over the same files
        ▼
 verify: sweeps:prove --kind comments on every changed file, then prettier-write
        ▼
 comments:title-refs, once the proof has passed
        ▼
 one style(…) commit, then rewriting-jsdoc over the ledger where it is not empty
```

The fan-out draws three shards, and a run has as many as its queues fill, sent in waves under the
harness's cap on concurrent subagents. A spec file's shard is apart from a source file's, and each
agent edits its own files and appends its JSDoc candidates to the ledger.

### The Modes of `rewriting-jsdoc`

`rewriting-jsdoc` applies the same fixes in branch mode or in sweep mode, and only sweep mode
dispatches agents. The first diagram forks on the mode:

```text
 rewriting-jsdoc
 ├─ branch mode, the default ───▶ the session itself, over the blocks a branch added or touched
 └─ sweep mode ─────────────────▶ jsdoc:sweep cuts a named scope into areas, each with its shards
```

The second diagram follows one area of a sweep to its commit:

```text
 jsdoc:sweep, one area and its shards
        ▼
 bulk-edit prose ─┬─▶ jsdoc-rewriter ─▶ proofs ─┐
        │         ├─▶ jsdoc-rewriter ─▶ proofs ─┼─▶ bulk-edit off and sweeps:ledger-merge
        │         └─▶ jsdoc-rewriter ─▶ proofs ─┘
        ▼
 sweeps:prove ─▶ Prettier ─▶ jsdoc:changed ─▶ a fixer agent ─▶ one style(jsdoc) commit
        ▼
 the next area, and after the last one a typecheck of each workspace that gained an extract
```

`proofs` are the engine's proofs after each shard: the syntax tree outside blocks and comments is
unchanged, an `extract` inlines back to the same tree, and a file that fails is restored and
ledgered. The first area runs alone, and a sample of its blocks is audited on a stronger model than
the shards before the remaining areas run.

### The Areas of `rewriting-prose`

The diagram follows one area of a `rewriting-prose` run, from the command that resolves the scope to
the area's commit:

```text
 prose:sweep resolves the scope into areas and shards, a rule and its wiki twin in one shard
        ▼
 bulk-edit prose ─┬─▶ prose-rewriter ─┐
        │         ├─▶ prose-rewriter ─┼─▶ bulk-edit off and sweeps:ledger-merge
        │         └─▶ prose-rewriter ─┘
        ▼
 sweeps:prove --kind prose ─▶ prettier-write ─▶ the validators that read prose ─▶ rules:build
        ▼
 the session reads each changed page's diff against its shard's report
        ▼
 each drift: and transitional: line ─▶ the developer, as its own AskUserQuestion
        ▼
 one docs commit for the area, then the next area
```

`rules:build` runs only where the area holds a library rule or a practices page. A page that fails
the proof is restored, and its items go back to a fixer agent. As in a `rewriting-jsdoc` sweep, the
first area runs alone, and a sample of its changes is audited on a stronger model before the
remaining areas run.

## The Discipline of a Sweep

The skills in the family keep the same discipline:

- **A sweep is a change of its own**: the documentation rules forbid converting existing text as a
  side effect of unrelated work, so a sweep never rides along in a feature branch
- **Agents write and the session checks**: an agent edits only the files its brief names and runs no
  checker, and the session runs each check once, after the agents of an area, a batch or a run have
  returned
- **A pilot area runs first**: `rewriting-jsdoc` in sweep mode and `rewriting-prose` run the first
  area alone and audit a sample of it on a stronger model before the remaining areas run
- **Form changes and requirements do not**: `rewriting-prose` puts every drift it finds to the
  developer rather than rewriting a requirement, and `docs-sweeping-references` sends the developer
  only a finding whose fix would change how the product behaves
- **A proof stands in for a verification run**: no child of the chain runs `local-verifying` or a
  suite, because its proof establishes that the code is unchanged, and the branch's verification run
  is the developer's to ask for by name

### The Proof, Checks and Commit of Each Skill

The skills differ in what changes the files, what proves the change touched nothing else, what runs
past that proof, and how the result is committed:

| Skill                      | What changes the files                     | Proof                                                        | Checks past the proof                                                                 | Commit                            |
| -------------------------- | ------------------------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------- |
| `normalizing-comments`     | `comments:reflow`, then `comment-judge`    | `sweeps:prove --kind comments`, on every changed file        | Prettier                                                                              | One `style(…)` commit per sweep   |
| `wrapping-strings`         | `strings:reflow`, then the session by hand | The script's own, before it writes a file                    | A re-lint of the changed files, read for `@stylistic/max-len` alone                   | None named by its `SKILL.md`      |
| `rewriting-jsdoc`, a sweep | `jsdoc-rewriter`                           | The engine's proofs after each shard, then `sweeps:prove`    | Prettier, `jsdoc:changed`, and one typecheck of the workspaces that gained an extract | One `style(jsdoc)` commit an area |
| `rewriting-prose`          | `prose-rewriter`                           | `sweeps:prove --kind prose`, on each area                    | Prettier and the validators that read prose                                           | One `docs` commit an area         |
| `docs-sweeping-references` | `references-sweeper`, then the session     | None: the session reads each diff against the agent's report | Prettier and the docs checks, once over every batch                                   | One `docs` commit a round         |

## Where the Pieces Live

Each procedure is a `SKILL.md` under `.claude/skills/<name>/`, and each agent a shard is sent to is
a definition under `.claude/agents/`. The [Skills](./index.md) catalogue lists every skill in the
family. [docs-sweeping-references](./docs-sweeping-references.md) and
[rewriting-prose](./rewriting-prose.md) describe the two with pages of their own.
