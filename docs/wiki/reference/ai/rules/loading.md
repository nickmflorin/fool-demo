# How a Rule Reaches a Session

A rule reaches a session by one of four loading routes, and the route decides when its text enters a
context and which context pays for it. This page follows a rule from its frontmatter to the context
that reads it: the whole lifecycle, the routes, three rules traced through one write, the gate's
decision on one write, the state the gate keeps, a subagent's turn under prose deferral, what each
kind of context pays, and the command that measures what past sessions paid.
[How Frontmatter Shapes a Rule](./treatment.md) takes the frontmatter field by field.

## The Whole Lifecycle

One library file reaches a session at up to eight moments, from launch to compaction. The diagram
lists them in the order a session meets them; each branch names the moment, then the frontmatter
that admits the rule to it, and its arrow points at the part that serves it:

```text
.rule-library/<stem>.md
  │
  ├─ session start ── read, no paths ─────────────────▶ Claude Code loads it, in every context
  ├─ a Read ───────── read, paths match ──────────────▶ Claude Code, through the .claude/rules/ link
  ├─ a write ──────── a hold entry, or fence ─────────▶ write-scope-reminder: held, named, advised
  ├─ a design doc ─── plan, or design-document ───────▶ design-document-rules: held by rule group
  ├─ the turn ends ── a warning hold, listed, unread ─▶ the stop mode raises it once
  ├─ a review ─────── a review entry naming claude ───▶ yarn rules:bundle, read in chunks
  ├─ yarn rules:build loads on a file, or copilot ────▶ .github/instructions/<stem>.instructions.md
  └─ a compaction ─── every rule in context ──────────▶ the context empties; named records go
```

- **Session start**: Claude Code loads every `.claude/rules/` link whose rule declares no `paths`,
  so a `read` rule without `paths` is the always-on tier every context pays for. On a fresh start
  the `SessionStart` hook prunes the gate's state files older than a week.
- **A Read**: Claude Code attaches a `read` rule on the first `Read` of a file its `paths` match, as
  written, without expanding a path token or subtracting `select.exclude`. No hook takes part.
- **A write**: the write gate selects each rule with a `hold` entry whose path matches, each one
  whose hold names `on: 'create'` on a new file only, and each `fence` rule a changed code block
  selects, and holds, names or advises each. Any one of these releases a hold:
  - a full `Read` of the rule, with no offset and no limit
  - a full `Read` of the rule's card file, with no offset and no limit
  - a complete card the gate has delivered in a denial
- **A design document**: `design-document-rules` holds the write on the plan tier, the rules naming
  `plan`, and on the rules the paths, workspaces and code blocks the write adds select.
- **The turn ends**: the stop mode blocks the main thread's turn once on each advisory rule listed
  against a file it wrote and never read. The [shell write report](./write-gate/shell-writes.md)
  also names a held rule at the end of a turn, beside a file a shell command wrote.
- **A review**: `yarn rules:bundle` selects each rule naming `claude` whose `paths` match a changed
  file, and each such rule with no `paths`, and prints the bodies in chunks under the inline cap.
- **The mirror**: `yarn rules:build` writes a Copilot mirror for each rule that names `read` or
  `design-document` in `select.acts`, carries a `hold` entry, or whose review entry names `copilot`,
  with `applyTo` from `paths` and `select.anticipates`.
- **A compaction**: a `compact` or `clear` start empties the context, and the `SessionStart` hook
  removes the named records and injects a `WRITE SCOPE` note listing the rules it handed over, so
  the gate names each again. [What the State Remembers](./loading-state.md#what-the-state-remembers)
  lists what stays.

## The Five Routes

Four routes load a rule into a writing session, and a fifth, the review bundle, reads rules for a
review without loading any into a session that writes. The diagram follows each route from the
frontmatter value that selects it, on the left, to the part of the system that serves it and the
moment that part acts; an arrow reads "is served by":

```text
select.acts: read ────▶ .claude/rules/<stem>.md symlink ──▶ Claude Code's own path matching,
                                                            on a Read of a matching file
type: hold ───────────▶ write-scope-reminder, PreToolUse ─▶ a write to a matching file
hold, on: create ─────▶ write-scope-reminder, PreToolUse ─▶ a write that creates the file
select.acts: fence ───▶ write-scope-reminder, PreToolUse ─▶ a changed code block in a page
select.acts: plan ────▶ design-document-rules, PreToolUse ▶ a write to a design document
review, claude ───────▶ yarn rules:bundle ────────────────▶ a review skill's bundle (not a route)
```

The `write` and `create` routes this page names are a `hold` entry and a hold narrowed by
`on: 'create'`, and a local rule's flat `operations` key names all five routes by these names.

The routes differ in when the text enters a context, and a loaded rule's text stays there until a
compaction empties the context:

| Route             | The text enters                                                           |
| ----------------- | ------------------------------------------------------------------------- |
| `read`            | On the first `Read` of a matching file, with no hook                      |
| `write`, `create` | With a card in a denial or a preloaded bundle, or on the agent's own read |
| `fence`           | As a write rule, selected by a changed block's language                   |
| `plan`            | When a design document is written, by its rule groups                     |
| The review bundle | Never into a writing session                                              |

A `read` rule costs every context that opens a matching file, whether or not that context writes,
because the harness attaches it on the read. A `write` rule costs a context whose write is held on
it. Its card also costs a subagent that the gate
[carries it ahead](./write-gate/loading.md#cards-carried-ahead) to, before a write to a file the
subagent has read, and an agent whose [preloaded bundle](./generation.md#card-bundles) holds it. A
design document's code blocks are the design-document hook's rather than the write gate's, so on a
design document a `fence` rule arrives by the `plan` route's hook.

## Three Rules Through One Write

<!-- illustrative-paths: tooling/agents/src/sessions/phase.mts .claude/rule-library -->

Three library rules govern a TypeScript module and take three different paths through the gate.
`code-quality/style/commenting/jsdoc/content` is held and has no gate, but declares `binds.contexts`
and `select.text`:

```yaml
---
description:
  'What a JSDoc block says: the what that opens it, the why that follows from outside the
  repository, the how it never carries, the thresholds, reach and vantage every application leaf
  cites, and the staleness and exactness bars it shares with a comment'
paths:
  - '**/*.<js-ts>'
select:
  acts:
    - 'design-document'
  text:
    - 'jsdoc'
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'tool'
    by:
      - 'eslint:jsdoc/informative-docs'
    covers: 'partial'
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'documentation.jsdoc'
      - 'documentation.truth'
  - type: 'hold'
    severity: 'block'
---
```

`code-quality/typescript/exhaustiveness` declares neither `binds.contexts` nor `select.text`, has no
gate, and names `fence` beside its hold:

```yaml
---
description:
  'Branching on a finite type is compiler-verified over every member, by record lookup first, with a
  rule for each construct'
paths:
  - '**/*.<typescript>'
select:
  acts:
    - 'fence'
    - 'design-document'
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'correctness.typing.exhaustiveness'
      - 'security.input'
  - type: 'hold'
    severity: 'block'
---
```

`code-quality/reuse-before-creating` declares a warning hold, so it is advisory:

```yaml
---
description:
  'Find the existing primitive before authoring a new one; architectural correctness outranks reuse'
paths:
  - '**/*.<typescript>'
select:
  acts:
    - 'plan'
    - 'design-document'
  design-units:
    - 'prose'
    - 'code-block'
    - 'tree'
    - 'table'
enforcement:
  - type: 'review'
    reviewers:
      - 'claude'
    classifications:
      - 'simplicity.redundancy'
      - 'architecture.placement'
  - type: 'hold'
    severity: 'warn'
    when:
      'adding a new component, hook, helper, type or module, or changing one to do what another
      already does'
---
```

The write is an `Edit` to an existing module, `tooling/agents/src/sessions/phase.mts`, that adds an
exported function switching over a union, with no comment. The trace reads each rule's column top to
bottom through the gate's steps; a cell says what the step decides, and `drops` ends the rule's path
for that context:

```text
step              jsdoc/content              exhaustiveness             reuse-before-creating
hold entry        block: selected            block: selected            warn: selected
paths             **/*.<js-ts>: matches      **/*.<typescript>: matches **/*.<typescript>: matches
binds.contexts    main passes; a code agent  every context passes       every context passes
                  such as planned-code-
                  writer drops
select.text       code changed: kept         code changed: kept         code changed: kept
hold severity     block                      block                      warn, no gate: advisory
gate              none: held                 none: held                 none
```

The outcome differs by context:

| Rule                    | The main thread                         | `planned-code-writer`           |
| ----------------------- | --------------------------------------- | ------------------------------- |
| `jsdoc/content`         | Holds the edit until read               | Dropped: neither held nor named |
| `exhaustiveness`        | Holds the edit until read               | Holds the edit until read       |
| `reuse-before-creating` | Listed once; raised at `Stop` if unread | Listed once; never raised       |

A second `Edit` that only rewrites a sentence of the new function's JSDoc block takes another path.
In the main thread the edit changes no code, so it keeps only the rules declaring `jsdoc` in
`select.text`: `jsdoc/content` holds it, and `exhaustiveness` and `reuse-before-creating` drop
before the gate looks at them. In `planned-code-writer` the gate denies the edit under
`PROSE DEFERRED` before it selects any rule. A reflow of that block, or a change of at most three
unconnected words, is a mild edit and passes in both contexts with no rule held.

## A Write Through the Gate

The gate decides each `Edit`, `Write` or `MultiEdit` in a fixed order: it locates the file, names
the writing context, holds the prose-writer to prose and lets through the writes no rule can govern.
It then sorts the write as though its text came from nowhere else, and tests for carried text only
where that result would have an effect. The flow below runs top to bottom; a branch to the right
ends the decision, and its label is what the gate answers:

```text
Edit, Write or MultiEdit
        │
        ├─ no file path ───────────────────────────────────────────────────▶ silence
        ├─ the file sits in no checkout ───────────────────────────────────▶ silence
        ├─ the file is machine-written state ──────────────────────────────▶ silence
        ▼
Name the context: `main` where the payload has no agent_id, else its agent_type
        │
        ├─ prose-writer, and the changed text is not only JSDoc and
        │  comments that are not directives ───────────────────────────────▶ deny: PROSE ONLY
        ├─ a specifier-only edit or a format-only edit ────────────────────▶ silence
        ▼
First sort. Outside the prose audience, a write that adds new prose is
marked PROSE DEFERRED. Any other write is selected and split:
  select by path: the hold entry, paths and select.exclude, dropping each rule
  whose binds.contexts leaves the context out, apart from a markdown page's;
  then by the touched text: the fence rules a changed code block selects, by
  binds.contexts too, and the select.text rules a code-free edit keeps
  split each selected rule:
    a warning hold, outside a design document ───▶ advisory, if not read or listed
    gateless, or its gate matches the text ──────▶ held, if not read or carded
    its gate does not match ─────────────────────▶ counted once, holds nothing
        │
        ├─ it holds, defers, advises and newly names nothing ──────────────▶ silence
        ▼
Is the write's text carried?
        ├─ yes, into a file that already exists ───────────────────────────▶ silence
        │  (yes, into a new file: sort again, with no prose deferral and
        │   only the rules that hold on create alone)
        ▼
Answer from the sort that stands
        ├─ marked PROSE DEFERRED ──────────────────────────────────────────▶ deny: PROSE DEFERRED
        ├─ a held rule is neither read nor carded ─────────────────────────▶ deny: WRITE GATE
        ├─ only named or advisory rules remain ────────────────────────────▶ advice: WRITE SCOPE,
        │                                                                    WRITE ADVISORY
        └─ nothing left to say ────────────────────────────────────────────▶ silence
```

A denial under either prose heading lists no rule. `PROSE ONLY` comes before the specifier and
format exits and the carried-text test, and allows the prose-writer only an `Edit` or a `MultiEdit`
of an existing script whose changed text is JSDoc blocks or comments that are not directives, and
nothing else. [Prose Only](./write-gate/audience.md#prose-only) lists what it refuses, and
`PROSE DEFERRED` refuses every other context outside the prose audience a write that adds a comment
or a JSDoc block, a mild edit excepted.

A `WRITE GATE` denial also carries the `WRITE SCOPE` count and the `WRITE ADVISORY` list, so one
denial lists every held and advisory rule the write meets and counts the rest. A denial to a
subagent can also carry [cards ahead](./write-gate/loading.md#cards-carried-ahead) of a later write.
Where the state directory cannot be written or the recorder is not registered, the gate holds
nothing and names the rules under `WRITE GATE DEGRADED` instead. Under a bulk edit armed for the
checkout, as [The Parts of the Gate](./write-gate/index.md#the-parts-of-the-gate) describes, the
`code` mode lets the gate answer only with a `PROSE DEFERRED` denial and the `prose` mode stops it
from running. [The Write Gate](./write-gate/index.md) describes each early exit and each way a rule
loads in full.

## A Subagent's Turn Under Prose Deferral

A code-writing subagent outside the prose audience writes code alone, and the prose it owes reaches
the prose-writer through the doc-debt ledger rather than through the subagent's own context. The
sequence follows one dispatch from brief to commit; time runs downward, an arrow is a tool call, a
hook's answer or a report, and the write gate column stands for every hook of the gate, the recorder
at `PostToolUse`, the `doc-debt-notice` hook at `PostToolUse` and the `doc-debt-report` hook at
`SubagentStop` included:

```text
  session               write gate              subagent                prose-writer
  │                     │                       │                       │
  │── dispatch: files, no rules ───────────────▶│                       │
  │                     │◀─ first Write ────────│                       │
  │                     │── deny: WRITE GATE, ─▶│                       │
  │                     │   with cards          │ reads in full only    │
  │                     │                       │ what it lists for it  │
  │                     │◀─ the same Write ─────│                       │
  │                     │── allowed ───────────▶│                       │
  │                     │◀─ Edit with a block ──│                       │
  │                     │── PROSE DEFERRED ────▶│                       │
  │                     │◀─ the Edit, no block ─│                       │
  │                     │ PostToolUse:          │                       │
  │                     │ a ledger line         │                       │
  │                     │◀─ the turn ends ──────│                       │
  │                     │── SubagentStop: lines▶│                       │
  │                     │                       │ copies them           │
  │◀─ report, with Doc debt and whys ───────────│                       │
  │ the sweep skill:    │                       │                       │
  │ batches by file     │                       │                       │
  │── Agent: batch 1, declarations and whys ───────────────────────────▶│
  │                     │                       │                       │ starts with its
  │                     │                       │                       │ bundle's cards
  │                     │◀─ first Edit of a block ──────────────────────│
  │                     │── deny: WRITE GATE, where a rule outside ────▶│
  │                     │   the bundle holds the Edit, with cards       │
  │                     │◀─ block edits ────────────────────────────────│
  │◀─ report ───────────────────────────────────────────────────────────│
  │ clears batch 1      │                       │                       │
  │── SendMessage: batch 2 ────────────────────────────────────────────▶│
  │                     │                       │                       │ its releases stand
  │◀─ report ───────────────────────────────────────────────────────────│
  │ clears batch 2      │                       │                       │
  │ ledger empty:       │                       │                       │
  │ the commit runs     │                       │                       │
```

The brief names the subagent's files and no rules, and the gate's first denial carries the cards of
the rules the write is held on. The `PROSE DEFERRED` denial asks for the same write without the
block, and for the why of each changed declaration in the report: what a reader could not
reconstruct from the code. The recorder then writes the ledger line the block would have answered.

Two hooks carry the ledger lines back to the dispatcher, and a third guards the commit. Claude Code
delivers a `SubagentStop` hook's output to the subagent rather than to its dispatcher, so
`doc-debt-report` keeps the finishing subagent running once with its unreported lines, and the
subagent copies them under a `Doc debt` heading at the end of its report. The `doc-debt-notice` hook
at `PostToolUse` reaches the dispatcher directly: after an `Agent` call returns with a ledger line
it has not announced, it adds the session's ledger size and the command that reads it to the
dispatcher's context, whether or not the subagent copied its list. A background agent's `Agent` call
returns at launch, before the agent writes, so the `doc-debt-commit-gate` hook refuses a
`git commit` from the main thread or a subagent that carries a file with a ledger line from its own
checkout, whenever the agent finished. A subagent's denial tells it to leave the commit to the
session that dispatched it, which sweeps first.

The `ai-sweeping-doc-debt` skill reads the ledger with `yarn rules:doc-debt --session <id>`, taking
the id from the command the `DOC DEBT` block, the `doc-debt-notice` context or the commit gate's
denial carries, holds back every file a running agent still holds, and batches the rest by file. It
briefs one `prose-writer` agent, an Opus agent, with each declaration and the why its code agent
reported, and continues that same agent with `SendMessage` for a later batch while replaying its
context costs less than a fresh agent's rule loading. A release is keyed on the `agent_id`, so a
fresh agent starts with its bundle's cards alone and meets every other hold again. Once the
continued agent's context has grown past that cost, the skill starts a fresh `prose-writer` and
continues that one. After each batch it clears the answered lines by agent and file, and it refuses
a commit while the session's ledger lists a line on a file the commit carries.

## What Each Context Pays

A context pays for every rule its writes are held on, and the audience decides whether the prose
rules are among them. `yarn rules:governing --held --agent <type> <file>` prints the current figures
for a whole-file write to one file, and the table compares the contexts on a TypeScript module under
`tooling/`:

| Context                                     | Held on                                                 | Where the prose rules load            |
| ------------------------------------------- | ------------------------------------------------------- | ------------------------------------- |
| The main thread                             | The code rules and the prose rules                      | In its own context                    |
| A code-writing agent, `planned-code-writer` | The code rules alone, about half the main thread's text | Never: the prose-writer takes them on |
| The prose-writer                            | Nearly the main thread's set                            | Its bundle's cards, then what is held |
| A page-sweeping agent, `references-sweeper` | The main thread's set                                   | In its own context                    |

The `binds.contexts` filter is the one selection step that reads the context, so the rules between
the main thread and `planned-code-writer` are the rules whose `binds.contexts` leaves
`planned-code-writer` out. The prose-writer's every allowed write changes a comment or a JSDoc block
and no code, so an allowed edit is held only on the rules declaring `comment` or `jsdoc` in
`select.text`, however many a whole-file write would meet. A page-sweeping agent, `prose-rewriter`
or `references-sweeper`, sits in the prose audience, so it writes and pays for its own prose.

## Measuring What Sessions Paid

`yarn rules:governing --held` prices a write before it is made, and `yarn rules:loading measure`
reports what past sessions paid. It reads the transcripts of the sessions that started in a date
window, and writes its tables and a `summary.json` to the directory `--out` names:

```bash
yarn rules:loading measure --since <date> --out <dir>
```

The measure reads denials and rule attachments from a transcript's `user` and `attachment` records
alone, as the `SessionTranscript` model does, so a record that repeats a turn's content is not
counted. An agent's `denials` count is its denied calls: the denials of the kinds in
`WriteHoldingDenialKinds`, the two prose denials among them, and none of the scope or advisory
notices beside them. The `spend-budget-record` hook counts a subagent's denials the same way. The
`advisories` column of `agents.tsv` counts the `WRITE ADVISORY` notices that answered a call no
denial held, and `measure --session` prints the two counts on each agent's line as `gate denials`
and `advisory notices`.

### What the Measure Can and Cannot Read

A transcript records what the gate answered and what the model read, but not every input the gate
decided from, so the measure and the replay each read some of a past session and not the rest:

- **A rule named under `.claude/rule-library/`**: a denial, an attachment or a `Read` whose rule
  path sits under `.claude/rule-library/` rather than `.rule-library/` is read as the same rule, so
  its holds, its attachments and its reads are counted.
- **A preloaded bundle**: each card a preloaded skill carried before the transcript's first
  assistant message counts as carded for every write in the transcript. The digest the gate compared
  against the card at the time is not checked.
- **An edit with no original file**: where the transcript records no `originalFile` for an `Edit` or
  a `MultiEdit`, its write line carries a null `before`, and the replay does not judge the write. It
  adds the write to the writes replayed and to the writes not judged (`notJudged` in `replay.json`),
  and to no other count.
- **The library and the gate a write met**: the replay decides every write it judges with the
  current rule library and gate table, so a rule added after the write, or given a different gate
  since, counts in the row of writes held on a rule their context was not held on, read or carded.

### The Gate's Cost

The measure also reports what the gate's rule holds cost, as the `gateCost` member of
`summary.json`, as the table `gate-cost.tsv` and as console lines headed `gate denials` and
`gate cards`. The table and the console hold the main thread's figures apart from the subagents',
and the table has a row for each, named in its `context` column. Only a `WRITE GATE` denial counts,
whether or not it carries cards, so the prose denials are left out. The figures about cards come
from the denials that carry them.

A denial turn is the set of denials that answer the calls of one assistant message, and a denial the
transcript ties to no message is a turn of its own. The table's other columns are these, each of
which `summary.json` names in camel case, as `GateCostCountNames` declares them:

| Column                         | What it counts                                                                |
| ------------------------------ | ----------------------------------------------------------------------------- |
| `denials`                      | The denials that hold a write on rules                                        |
| `denial_turns`                 | The denial turns                                                              |
| `later_denial_turns`           | The denial turns after the first in each transcript                           |
| `single_rule_denials`          | The denials that hold a write on one rule                                     |
| `single_rule_turns`            | The denial turns whose every denial holds on one rule                         |
| `cards`                        | The cards the denials carry, held and ahead                                   |
| `card_tokens`                  | The tokens of those cards, priced from each rule's current card               |
| `ahead_cards`                  | The cards carried ahead of a later write                                      |
| `ahead_card_tokens`            | The tokens of the cards carried ahead                                         |
| `sibling_cards`                | Carried cards that an earlier denial of the same turn carried                 |
| `sibling_card_tokens`          | The tokens of those sibling copies                                            |
| `repeated_cards`               | Carried cards that an earlier turn of the same transcript carried             |
| `referenced_cards`             | The rules a denial lists as having a card already in the conversation         |
| `cut_denials`                  | Card-carrying denials that hold the harness's `<persisted-output>` cut notice |
| `over_budget_denials`          | Denials whose cards total more bytes than `DenialByteBudget`                  |
| `preloaded_repeat_cards`       | Carried cards of a rule the context's preloaded bundle names, at any digest   |
| `preloaded_repeat_card_tokens` | The tokens of the preloaded cards delivered again                             |

### Cards Priced at Zero

The measure prices each card from its rule's current card, so a card whose rule has since been
renamed or removed counts as zero tokens in every figure that prices a card, `card_tokens` and the
held-card totals (`heldCardTokens` in `summary.json`) among them. `summary.json` lists each such
rule's stem in `unpricedCardStems`. The console prints the stems on a line headed
`cards priced at zero for want of a current card`, only where the list is not empty.
