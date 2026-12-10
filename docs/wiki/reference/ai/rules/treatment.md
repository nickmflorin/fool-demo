# How Frontmatter Shapes a Rule

A rule's frontmatter decides which part of the system hands the rule to an agent, which files and
contexts select it, and whether a write waits for it. This page takes the fields in the order the
write gate consults them, names the code that reads each one, and draws the three interactions that
the field descriptions in [Frontmatter Fields](./frontmatter.md) do not show.
[How a Rule Reaches a Session](./loading.md) traces three real rules through one write.

## The Decision Tree

The tree reads one rule's frontmatter from the top down, as `PendingWrite.holdDecisionIn` in
`tooling/monorepo/src/model/rules/write/pending-write.mts` and the selection in
`tooling/monorepo/src/model/rules/selection/governing.mts` read it for one write. A branch to the
right ends the rule's path for that write and its label is the outcome; a `▼` passes the rule to the
next step. The two prose denials, `PROSE ONLY` and `PROSE DEFERRED`, come before the first step and
select no rule:

```text
a rule in .rule-library/
  │
  ├─ select.acts: read ────────────▶ Claude Code serves it on a Read; the gate never selects it by path
  ├─ select.acts: plan only ───────▶ design-document-rules alone, in the plan tier
  ├─ no act and no hold ───────────▶ no session route; a review may still read it
  ▼  a hold entry; on: create, on a new file; fence, on a markdown page outside the rule trees
paths and select.exclude
  ├─ no paths, or no match ────────▶ not selected
  ▼  a match; for fence, a folderless glob matching the block's language as snippet.<ext>
binds.contexts
  ├─ leaves the context out ───────▶ dropped: neither held, named nor advised
  ▼
select.text
  ├─ a code-free Edit of a script, and no declared text it changes ──▶ dropped
  ▼
the hold entry's severity
  ├─ warn, no gate, outside a design document ──▶ advisory: listed once per file, never held
  ▼
an entry in gates/
  ├─ none ─────────────────────────▶ held until read or carded in this context
  ├─ the touched text exercises it ▶ held until read or carded in this context
  └─ it does not ────────────────▶ counted once per session, holds nothing

outside every session
  review entry names claude ───────▶ yarn rules:bundle carries the rule into a review
  review entry names copilot ──────▶ the mirror stays visible to Copilot's review
  tool and model entries ──────────▶ yarn rules:check alone
```

A rule counts as carded once its requirements card has reached the context, as
[What Releases a Hold](./write-gate/loading.md#what-releases-a-hold) describes. A design document is
the exception at the last two steps: the gate holds its write on every rule the path selects,
advisory and gated rules included, and `design-document-rules` holds it on the plan tier and the
rules its added text selects. `design-document-rules` drops a rule whose `binds.contexts` leaves the
writing context out, and the gate holds every context on the rules a markdown page's path selects.

## What Reads Each Field

Every hook and script reads the frontmatter through the rule models in
`tooling/monorepo/src/model/rules/` (`RuleFrontMatter`, `RuleFile`, `RuleAttachment` and
`LibraryRule`), which `libraryEntries` in `library.mts` gathers into one `LibraryRule` per rule.
`RuleFrontMatter` translates a committed rule's groups into the facts a local rule's flat keys
carry, so each member below reads both forms. The table names, for each key that decides how a rule
loads or what the checks hold it to, the function or member that acts on it, what it changes, and
what an absent key means. The paths under `parity/` are under `tooling/agents/src/rules/`; every
other path, and every member named with its class, is in `tooling/monorepo/src/model/rules/`:

| Key                                | Acted on by                                                                                                                                               | What it changes                                                                                                                           | When absent                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `select.acts` and the `hold` entry | `RuleAttachment.onRead`, `onWrite`, `onCreate`, `onPlan` and `onFence`, read through `LibraryRule.attachment`                                             | Which hook, script or harness route serves the rule                                                                                       | No route serves the rule                                                        |
| `paths`                            | Claude Code; `scopedEntriesFor` in `selection/governing.mts`; `fenceRulesFor` in `selection/code-fences.mts`; `designDocumentSelection`; `reviewRulesFor` | Which files select the rule; a token is expanded by `RuleFrontMatter.globs` for every reader but Claude Code                              | Always-on for `read` and in every bundle; never selected by the gate or a fence |
| `select.exclude`                   | `ruleMatcher` through its `excluded` option, in the gate, the fence selection, the design-document selection and the bundle                               | Subtracts files that `paths` matched; Claude Code and the mirror never see it                                                             | Nothing is subtracted                                                           |
| `select.anticipates`               | `RuleFrontMatter.globs`, which folds it into `paths`; `pathTokenDefects` in `parity/defects.mts`                                                          | Every reader of `paths` matches these globs too                                                                                           | Nothing is added                                                                |
| `binds.contexts`                   | `LibraryRule.bindsContextOn`, in `governingSelectionFor`; `LibraryRule.audienceIncludes`, in the fence and design-document selections                     | Drops the rule for a context it leaves out, except where a markdown page's path selects it; the comment rule's list is the prose audience | Every context                                                                   |
| `select.text`                      | `editHolds` in `write/edit-scopes.mts`, called by `PendingWrite.holdDecisionIn`                                                                           | Keeps the rule on an edit that changes no code construct                                                                                  | Dropped by every code-free edit                                                 |
| A `hold` entry's `when`            | `isAdvisory` in `PendingWrite.holdDecisionIn`; `LibraryRule.appliesWhen` for every notice                                                                 | Makes a gateless rule advisory outside a design document                                                                                  | Held, or gated where `gates/` has an entry                                      |
| The `review` entry                 | `reviewRulesFor` in `selection/reviewing/review.mts`, whose rules `ReviewCorpusPlan` renders, for `claude`; `RuleAttachment.excludeAgent` for `copilot`   | Puts the rule in Claude's review bundle, and the mirror in Copilot's review                                                               | No review reads it; `rules:check` reports the missing entry                     |
| `description`                      | `LibraryRule.description`, printed by the design-document hook's listing; copied into the mirror                                                          | The line beside the rule's path in that listing                                                                                           | Empty                                                                           |
| The `tool` entry                   | `reviewJudgmentDefects` in `parity/defects.mts` and `RuleHeaderSchema` in `header/schemas.mts`, for `rules:check`                                         | Each checker in `by` must be an enabled ESLint rule, a script or a known tool; `complete` beside a reviewer is a defect                   | No checker is recorded                                                          |
| The `model` entry                  | `reviewJudgmentDefects`; `RuleFrontMatter.isCheckedAfterWrite`                                                                                            | A model pass applies the rule after the write, so the gate never holds it                                                                 | The rule may be held                                                            |
| An absent `paths`                  | `RuleLibrary.sessionHoldDefects`; `RuleHeaderSchema`                                                                                                      | Marks a session rule, which `rules:check` fails where it holds writes                                                                     | The rule is about committed files                                               |

A rule with no `paths` governs the session, and `rules:check` fails such a rule that holds writes in
two places: `RuleHeaderSchema` refuses a `hold` entry on a committed rule with no `paths`, and
`RuleLibrary.sessionHoldDefects` reads `LibraryRule.holdsWritesOnSession` on each local rule, which
reaches a local rule's flat `governs: 'session'` with `paths`, `write` and no `applies-when`. Only a
local rule can reach that condition, since a committed rule cannot declare `governs`.

No hook, the review bundle and the mirror generator read the `tool` entry. It records a judgment
`yarn rules:check` holds the `review` entry to, and a reviewer reads it only by reading the rule. An
entry in `tooling/monorepo/src/model/rules/selection/gates/` is not frontmatter, but it decides the
last step of the tree: `gatedStemsFor` lists the gated rules the touched text exercises, and
`isGatedStem` says whether a rule has a gate at all.

## How the Fields Combine

Three outcomes depend on more than one field or on the write itself, and each has a subsection:

1. **A Code-Free Edit and `select.text`**: which rules an edit that changes no code keeps
2. **A Gated Rule: Held, Named or Silent**: what the gate does with a rule that has a gate entry
3. **An Advisory Rule Across a Turn**: how a warning hold's `when` is listed and then raised

### A Code-Free Edit and `select.text`

`SourceEdit.of` scans an `Edit` or a `MultiEdit` of a script with the TypeScript scanner and lists
the kinds of text it changes, and `ruleScopesOf` maps those kinds to rule scopes.
`PendingWrite.holdDecisionIn` then keeps a selected rule only where `editHolds` says so, before it
splits the rules into held, named and advisory, so a code-free edit filters the advisory and fence
rules as well as the held ones. The flow runs from the tool input down; each branch ends in the set
of rules the edit stays held on:

```text
tool input
  ├─ a Write, a file that is not a script, or a fragment the scanner cannot read
  │    └──▶ no scope is read: every selected rule stays
  ├─ a code token differs, or a directive comment changes
  │    └──▶ the edit changes code: every selected rule stays
  └─ only comments, text string literals or the order of import statements differ
       └──▶ the scopes changed: jsdoc, comment, string, or none
              └──▶ a rule stays only where its select.text names one of them
```

An `Edit` that rewrites one JSDoc block, `Defines the retry limit.` to
`Defines the most retries the loop attempts before it gives up.`, reads as the scope `jsdoc` alone.
A rule declaring `jsdoc` in `select.text`, such as `code-quality/style/commenting/jsdoc/content`,
stays and holds the edit until read. A rule with no `select.text`, such as
`code-quality/typescript/exhaustiveness`, is dropped before its gate is tested, and so is an
advisory rule with no scope, which is not listed either.

A mild prose edit, defined under _Prose Deferred_ in [The Write Gate](./write-gate/index.md), that
adds no top-level declaration drops every rule whose `select.text` names only `jsdoc`, `comment` or
both, even where the same write changes code, so a rename that also corrects a `@param` type stays
held on the code rules and on no prose rule.

### A Gated Rule: Held, Named or Silent

A rule with an entry in `gates/` holds a write only where the touched units carry its construct: the
top-level statements the write changes in a script, with their leading comments, or the blocks
between blank lines in a markdown page. Each branch below ends in what the gate answers for that
rule:

```text
a gated rule that the path and the scope kept
  ├─ the file is a design document ──────────────▶ held until read, gate ignored
  ├─ the gate cannot record a read (degraded) ───▶ named, under WRITE GATE DEGRADED
  ├─ gatedStemsFor finds its construct
  │    ├─ unread in this context ────────────────▶ held: deny under WRITE GATE
  │    └─ read in this context ──────────────────▶ silent
  └─ gatedStemsFor does not find it
       ├─ not yet counted in this session ───────▶ counted once under WRITE SCOPE; the write passes
       └─ already counted in this session ───────▶ silent
```

The named record, `<session>-<stem>`, carries no agent id, so a rule named in the main thread is not
named again in a subagent of the same session. A read sentinel carries the reader's `agent_id`, so a
hold is released only by a read in the context that writes.

### An Advisory Rule Across a Turn

A rule declaring a warning hold and no gate holds nothing. The gate lists it once per file in each
context, and the stop mode raises it once at the end of a main-thread turn that wrote a file it was
listed against and never read it. Time runs downward, and an arrow is a tool call or a hook's
answer:

```text
  main thread           gate                   state dir                stop mode
  │── Edit a.mts ──────▶│ unread; not advised  │                        │
  │                     │ for a.mts here       │                        │
  │                     │── writes .advised ──▶│                        │
  │◀─ WRITE ADVISORY ───│                      │                        │
  │── Edit a.mts ──────▶│ advised: silent      │                        │
  │── Edit b.mts ──────▶│ listed again, b.mts ▶│                        │
  │── the turn ends ───────────────────────────────────────────────────▶│ reads and deletes
  │◀─ block once: the rule governed a.mts and b.mts and was never read ─│ .advised
  │── Read the rule, or end the turn with one "Ignored N" line          │
```

A subagent's listing is recorded as `.advised-in-agent`, which the stop mode never reads, so it only
keeps the listing from repeating. A turn already answering a stop block ends without a second one,
and a full `Read` of the rule at any point stops both the listing and the raise.
