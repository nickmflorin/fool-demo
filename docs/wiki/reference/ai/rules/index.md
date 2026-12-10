# Rules

This module describes how the repository's prescriptive rules are stored, generated, loaded into an
agent's session and checked. A rule is a markdown file whose frontmatter says when an agent meets
it, and the pages here cover that frontmatter, the trees a rule is spread across, the machinery that
generates and pins its copies, the operations a rule loads on, the write gate that holds a write on
a rule, and the checks that keep every copy in step.

## Sections

1. [The Rule Trees](./trees.md): the library, the index, the Copilot mirror and the wiki page one
   rule has, which of them is edited and which are derived
2. [Frontmatter Fields](./frontmatter.md): every key a rule declares, in the nested groups a
   committed rule writes and the flat keys a local rule may keep, which of them Claude Code itself
   reads, what the rest mean to this repository's tooling, and what `rules:check` refuses
3. [Operations](./operations.md): the five operations a rule loads on, what serves each one, and why
   a review is not an operation
4. [How a Rule Reaches a Session](./loading.md): a rule's lifecycle from launch to compaction, the
   routes it loads by, three rules traced through one write, the gate's decision on a write, a
   subagent's turn under prose deferral, and what each context pays
5. [The State a Rule's Loading Keeps](./loading-state.md): the sentinels, records and ledger that
   remember what has loaded, and what a compaction keeps
6. [How Frontmatter Shapes a Rule](./treatment.md): the decision tree a rule's frontmatter takes
   through the gate, the code that reads each field, and how `select.text`, a gate and a warning
   hold combine with a write
7. [The Write Gate](./write-gate/index.md): the parts of the gate, how a write is judged, how a
   write moves through the gate, how to choose the way a rule loads, and where the gate keeps its
   state
8. [Write Gate Loading Modes](./write-gate/loading.md): how a write-only rule is held, gated or
   advised, and what releases a hold
9. [Write Gate Audience](./write-gate/audience.md): which agents the gate holds, and the prose it
   defers to the writer that may write it
10. [The Shell Write Report](./write-gate/shell-writes.md): which files written through a shell
    command are named at the end of a turn, how each is judged, and what goes unreported
11. [Generation and Pins](./generation.md): how the Copilot mirror, the index links and the
    requirements cards are generated, how a wiki page pins the rule body it was reconciled against,
    and the commands that scaffold, build and re-pin
12. [The Checks](./checks.md): the invariants `yarn rules:check` holds, the other rule checks, where
    each one runs and what a finding does
13. [Local Rules](./local-rules.md): the rules one machine keeps, how they are generated and seeded
    into a worktree, and why their findings never fail a run

## Structure

Child modules at this level are `[mechanism]/`, one per part of the rule machinery with enough
surface to need more than a page. A new page about an existing mechanism belongs inside its module;
a page about the rules as a whole is a sibling here.

## Content

Four words name the parts every page in this module uses:

- **Stem**: a rule's path below its tree's directory and without the suffix, such as
  `code-quality/react/state-modeling`. The same stem names the rule in every tree.
- **Face**: one of the files a rule has. The source is the library file, and the others are the
  index link, the Copilot mirror and the wiki page.
- **Tree**: the directory that holds one kind of face.
- **Corpus**: the committed rules, which are every file without the `.local.` marker, or the local
  rules, which are every file with it.

The diagram shows one rule and the parts of the system that read each of its faces. An arrow runs
from the source to what reads it or what is generated from it, and the label on a branch is the
frontmatter that selects it or the command that writes it. The last arrow runs the other way, since
the wiki page pins a digest of the source's body and the source never reads the page.

```text
.rule-library/<stem>.md       the source: frontmatter and body, edited by hand
        │
        ├─ select.acts: read ────────────────▶ .claude/rules/<stem>.md (a symlink)
        │                                       └──▶ Claude Code, on a matching read
        ├─ a hold entry; select.acts: fence ─▶ the write-scope-reminder hook, in place
        ├─ select.acts: plan, fence ─────────▶ the design-document-rules hook, in place
        ├─ a review entry naming claude ─────▶ yarn rules:bundle, for the review skills
        ├─ yarn rules:build ─────────────────▶ .github/instructions/<stem>.instructions.md
        │                                       └──▶ Copilot's review and agent read it
        └─ Rule-sync pin ────────────────────◀ docs/wiki/practices/<stem>.md (the argued page)
```

### What Belongs Here

This module holds the mechanism: where a rule's files live, what each frontmatter key does, how the
copies are produced, how a write is gated and how the corpus is checked. It is descriptive
throughout, and a page here tells a reader how the system works, never what a rule author must do.

### What Does Not

Four neighboring subjects are documented elsewhere:

| Not this                                              | It goes here instead                                                                     |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| How Claude Code loads configuration of every kind     | [Loading Mechanics](../claude-code-mechanics.md)                                         |
| The procedures that add, change and remove a rule     | [Skills](../skills/index.md)                                                             |
| Every hook, its event, its timeout and its switch     | [Hooks](../settings/hooks/index.md) and [Hook Overrides](../settings/hooks/overrides.md) |
| The commands that check, build and scaffold the rules | [Rule Corpus Scripts](../../scripts/rules.md)                                            |
