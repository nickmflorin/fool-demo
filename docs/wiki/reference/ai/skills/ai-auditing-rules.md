# The `ai-auditing-rules` Skill

`ai-auditing-rules` audits the rule corpus for items that conflict with one another or repeat one
another, and for rules that load into AI contexts more than the work needs, and reports each finding
in one table the developer decides from. The corpus is every committed rule under `.rule-library/`,
every page under `docs/wiki/practices/`, every `CLAUDE.md`, and the local rules, meaning the
`.local.`-marked rule files and `CLAUDE.local.md`.

The skill reports and never edits. The reconciliation that `ai-adding-rule`, `ai-adding-skill` and
`ai-modifying-rule-skill` run finds the same two relations for the one item a change touches, and
this skill finds them between items no change has touched. A resolution the developer chooses is
carried out afterwards through `ai-modifying-rule-skill`, or through a change of its own to a gate
or a hook, in commits of its own.

## When It Runs

The skill runs when a developer asks to audit the rules, to find conflicting or duplicated rules, to
check the corpus before a condensing pass, or to find the rules that load or the write gate holds
more often than the work needs. It runs no checker. The report is the only file it creates where the
developer sees it, and the loading lens's measurements go to the session's scratch directory. A pull
request review is the `pr-reviewing` skill's, and bringing a page's form into line with the
documentation rules is the `rewriting-prose` skill's.

## The Round

A round takes the corpus through nine steps, two of which run only for the loading lens:

1. **Scope**: the lenses to run, every lens but loading and cards by default, the library
   directories to cover, the report path, which the developer names, and for the loading lens the
   window of sessions it reads, `--since` or the day after the write gate last changed whom it holds
2. **Listing**: the committed files from git and the local rules from the filesystem
3. **Measure**, for the loading lens: the session runs
   `yarn rules:loading measure --since <window> --out <dir>` once, never through an agent, and reads
   the tables it writes, such as `holds.tsv` and `denial-rules.tsv`, which decide the batches
4. **Batches**: one home batch per library directory, one cross batch per pair of directories that
   govern the same act or the same files, and for the loading lens one family batch per rule family,
   every batch stated and the cross and family batches confirmed with the developer before dispatch
5. **Dispatch**: one `rules-auditor` agent per batch, every batch of a pass in one message, up to
   eight at once, from a session launched in the checkout it audits when the loading lens runs
6. **Collection**: each quotation checked against its file, duplicates merged, IDs assigned, and
   each finding tiered
7. **Replay and review**, for the loading lens: the proposed detectors are replayed with
   `yarn rules:loading replay <proposals.json> --writes <file> --out <dir> --sample <n>`, and each
   batch's samples go back to the agent that proposed them
8. **Report**: one table of findings, then a subsection per finding quoting its passages
9. **Handover**: the report's path, the finding counts and the findings with a local half

### Batches

A batch is a primary set of files and a counterpart set. The agent compares every primary item with
every other item in the batch and reports each pair once. The counterpart set is read and never
reported on alone. Three kinds of batch cover the corpus:

1. **Home batches**: a library directory's rules as the primary set, and the practices directory at
   the same path as the counterpart set
2. **Cross batches**: two library directories whose rules govern the same session act or the same
   files, found from the `paths` and `select.acts` their frontmatter declares (`operations` in a
   local rule)
3. **Family batches**, for the loading lens alone: the rules one kind of write or session is held on
   or loads together, such as the always-on session rules or the JSDoc and comment rules, chosen
   from the measured evidence by cost, with no counterpart set

The root `CLAUDE.md` joins every home and cross batch as a counterpart, since every session loads
it. The nested `CLAUDE.md` files form one batch with `CLAUDE.local.md` among its primary files.

### The Report

The report opens with one table whose rows are findings, so the developer decides from the table
alone. Each row carries the finding's ID, the files it relates, one sentence naming the conflict or
the repeat, one sentence naming the resolution the precedence order has, and an override column that
is empty when the skill writes it. A loading finding's sentence opens with its tier, `Small:`,
`Structural:` or `Architectural:`, and the loading findings are grouped by tier.

Beneath the table, each finding has a subsection quoting its passages with their path and line
range, the owner the agent proposes, and the tier of each item. A loading finding's subsection adds
its replay, the contexts held before and after, and the dropped writes its agent judged. A finding
with a local half is left out of a report written inside the repository and listed in the reply,
since committed text never points at local content.

## The Lenses

A lens reads the corpus for one relation between items, or for one cost of one item. Each lens is a
section of `.claude/skills/ai-auditing-rules/references/lenses.md`, declared with the same four
fields: the unit it compares, the kinds a finding takes, how a pair is judged, and the owner and
resolution it proposes. The agent names no lens, so a lens is added by writing a section there, a
row in that file's registry, and its name in the skill's argument hint. The registry lists these
lenses:

1. **Conflict**: two items require incompatible things, so following one breaks the other
2. **Redundancy**: two items require the same thing, so a change to one leaves the other outdated
3. **Condensing**: a passage of a library rule argues or restates, so it costs tokens and binds
   nothing
4. **Drift**: a practices page and its library rule disagree on a requirement the `Rule-sync` pin
   cannot catch
5. **Loading**: a rule reaches a context whose write or act it cannot govern, so the context pays
   for it
6. **Cards**: a rule's requirements card omits a requirement the rule states, or bolds one it does
   not

### Conflict

The conflict lens reports three kinds of finding: two statements that cannot both be followed, a
rule that contradicts the root `CLAUDE.md`, and a practices page that states a different requirement
than the library rule it argues. A committed item outranks a local one, so a local item involved in
a conflict is updated or deleted, and two committed items are put to the developer to pick between.

### Redundancy

The redundancy lens reports a requirement stated in more than one place with no owner. A rule and
its own practices page are not redundant, because the page argues the rule by design, and neither is
a summary that names the rule it summarizes. The agent proposes the item that owns the requirement
and turns the other passage into a pointer.

### Condensing

The condensing lens reads one library rule at a time against its practices page, so a finding names
one item and quotes one passage. It reports an argument that only persuades, a restatement of
something stated elsewhere, and a paragraph the library register would state as a list or a table.
[ai-trimming-rules](./ai-trimming-rules.md) takes its targets from the condensing findings and
carries out their resolutions.

### Drift

The drift lens pairs a library rule with the practices page at the same path and reports a
requirement one states and the other omits or states differently, including a page whose pin was
reset without the page being reconciled. The page is corrected toward the rule unless the page holds
the intended requirement, and a requirement only the page states is put to the developer.

### Loading

The loading lens reads one rule at a time against measured evidence, and reports a rule that reaches
a context whose work could not break it: loaded at session start, attached on a read, or held by the
write gate on a write that carries no construct the rule governs. It is the one lens whose findings
change frontmatter, gates and hooks rather than rule text, and the only one that reads session
transcripts, so it runs only when named. The session measures before batching and replays each
proposed detector after the agents return:

```bash
yarn rules:loading measure --since <window> --out <dir>
yarn rules:loading replay <proposals.json> --writes <file> --out <dir> --sample <n>
```

A finding takes one of six kinds: a misattached rule, an always-on rule that binds only at an act
most sessions never perform, a gateless rule that binds only where a construct appears, a detector
broader than the rule, a rule that should split by construct, and an always-on rule that should
split by act. A detector is proposed as a JSON object the replay reads, and the replay, never the
agent, supplies the contexts held before and after. The samples of writes a detector would stop
holding go back to the agent that proposed it, until it finds no dropped write its rule governs or
says the rule should split instead. Each finding names a tier: small, a value the machinery already
reads; structural, a new detector or a split; or architectural, a mechanism the repository lacks.

### Cards

The cards lens pairs a library rule that holds writes with its requirements card under
`.rule-cards/`, which the write gate hands a writer in place of the rule. It reports a requirement
the card has no line for, a bold-led item that binds nothing, a rule with no list form, and a bold
lead that cannot be followed without the text after it. Each finding is classed form-only or
meaning-touching: a form-only finding is applied through `ai-modifying-rule-skill`, and a
meaning-touching one is put to the developer with the proposed text. Like the loading lens, it runs
only when named.

### What the Lenses Do Not Read

Three kinds of check belong to validators and are not lenses: stale paths, which `docs:paths:check`
holds, broken relative links and anchors, which `docs:links:check` holds, and per-file attachment
cost, which `rules:cost` reports. A labelled `Correct` or `Disallowed` example counts as a
requirement of its section, and an unlabelled block states no requirement.

## The `rules-auditor` Agent

`.claude/agents/rules-auditor.md` defines the agent a batch is sent to. It has `Read` and nothing
else, so it edits nothing and runs nothing. Its brief names the primary and counterpart files, each
marked committed or local, the lens file, and the lenses to run, and for a family batch the evidence
tables the measure step wrote. It reads the lens file and every file of the batch in full before
judging, and it returns each finding as a block with its passages quoted, the owner it proposes, and
the two one-sentence fields the report table takes. It also returns the count of pairs or rules it
compared and cleared and each one it could not judge.

For the loading lens the skill continues the same agent with `SendMessage`, rather than starting a
fresh one, to hand it each replay's samples: it has already read the rules, and judges each sampled
write as governed or not without reading them again, returning an amended detector or a split.

### The Agent's Model and Effort Are Provisional

`rules-auditor` declares `model: sonnet` and `effort: high` in its frontmatter, so every batch runs
at one setting whatever model the dispatching session runs on, and the skill passes no override. The
setting is provisional: no run has been compared against a hand-run audit of the workflow directory
yet. A comparison runs the agent over the same directories at each candidate setting, scores each
report against the hand-run findings, and keeps the cheapest setting that matches them.

## Where the Pieces Live

The procedure is `.claude/skills/ai-auditing-rules/SKILL.md`, the lens registry and each lens are
`.claude/skills/ai-auditing-rules/references/lenses.md`, and the agent a batch is sent to is
`.claude/agents/rules-auditor.md`. The [Skills](./index.md) catalogue lists the skill.
