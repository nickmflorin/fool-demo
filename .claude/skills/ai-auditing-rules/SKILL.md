---
name: ai-auditing-rules
description:
  Audit the rule corpus, CLAUDE.md and local rules included, for items that conflict with or repeat
  one another, rule text that binds nothing, practices pages drifting from their rule, and rules
  that load into AI contexts more than the work needs, and report the findings in one table. Use
  when the developer says "audit the rules", "find conflicting rules", "find duplicate rules",
  "check the rules for redundancy", "do the rules contradict each other", "audit rule loading",
  "which rules load too often", "narrow the write gate", "audit the gates", or invokes
  /ai-auditing-rules. It writes one report to a path the developer names. It only reports and never
  edits a rule, a gate or a hook; each resolution goes through ai-modifying-rule-skill or a change
  of its own afterwards. It is not the reconciliation a single change does, which ai-adding-rule,
  ai-adding-skill and ai-modifying-rule-skill carry, nor a pull request review, which is
  pr-reviewing.
argument-hint:
  '[<library directory> ... | all] [conflict | redundancy | condensing | drift | loading | cards
  ...] [--since <YYYY-MM-DD>]'
---

# Auditing the Rule Corpus

The corpus states each requirement in several places: a library rule, the practices page that argues
it, a `CLAUDE.md` that every session loads, and the local rules a machine keeps beside them. The
reconciliation that `ai-adding-rule`, `ai-adding-skill` and `ai-modifying-rule-skill` run finds
conflicts and repeats only for the one item a change touches. This skill finds them between items no
change has touched, and finds the rules that reach a context whose work could not break them.

It reads through lenses, each one a relation between two items or a cost of one item, and it reports
without editing. It never changes a rule, a page, a gate, a hook or a `CLAUDE.md`, and it never
resolves a finding on its own authority: the developer decides each one, and a resolution is carried
out afterwards through `ai-modifying-rule-skill` or a change of its own, in commits of their own.

Invoking this skill is a request for the reading it describes and nothing else. It runs no checker.
The report is the only file it creates in a location the developer sees; the loading lens's
measurements go to the session's scratch directory.

## 1. Settle the Lenses, the Scope and the Report Path

The lenses are the ones `references/lenses.md` defines, and each is a section of that file. The
request names the lenses to run, or every lens but loading and cards by default, since loading reads
transcripts rather than the corpus alone and cards reads each rule beside its generated card file.
The scope is the library directories the request names, or the whole corpus by default. Ask for the
report path when the request gives none: the developer names it, and the skill never chooses one.

The loading lens also needs a window. It is `--since` where the request gives it, and otherwise the
day after the last change that altered who the write gate holds, read from the gate's history:

```bash
git log --format='%h %ad %s' --date=short -15 -- tooling/monorepo/src/model/rules/ \
  tooling/agents/src/rules/hooks/write-scope-reminder/
```

A window that spans such a change describes a gate that no longer exists.

A path inside the repository is a tracked or formatted location, so a finding that has a local half
is kept out of a report written there. Such a finding is listed in the reply instead, since
committed text never points at local content.

## 2. List the Corpus

List each area once. The committed areas come from git, and the local rules come from the filesystem
because git ignores them:

```bash
git ls-files '.rule-library/*.md'
git ls-files 'docs/wiki/practices/*.md'
git ls-files 'CLAUDE.md' '*/CLAUDE.md'
find .rule-library -name '*.local.md'
```

A practices page argues the library rule at the same path under `.rule-library/`, and an `index.md`
argues none. `.claude/rules/` and `.github/instructions/` are links and mirrors of the library, so
neither is listed. From a worktree, run the sync that
`.claude/skills/ai-modifying-rule-skill/references/reconciliation.md` names first, so the local
copies are current, and brief the agents with `CLAUDE.local.md` at the main checkout's path.

## 3. Measure, for the Loading Lens

Skip this step when the loading lens is not run. Otherwise measure once, before any batch is
planned, and never send an agent to measure:

```bash
yarn rules:loading measure --since <window> --out "$CLAUDE_JOB_DIR/tmp/rule-loading"
```

`--until <date>` closes the window where a fixed one is wanted; it defaults to now. The run writes
tables into the directory: `attachment.tsv` (attachment cost per session), `attachment-roots.tsv`
(attachment under two checkout roots), `denials.tsv` and `denial-rules.tsv` (write-gate denials),
`holds.tsv` (the hold cost each rule is paid, split between main and subagent contexts), `acts.tsv`
(how often each governed act happens), `dispatches.tsv` and `spend-by-agent.tsv` (what each agent
type spends), and `summary.json`, with `writes.jsonl` beside them for step 7. Read `holds.tsv`,
`denial-rules.tsv`, `attachment.tsv` and `summary.json` in full: they decide the batches, and every
brief names the directory and these files.

## 4. Batch the Corpus

A batch is a primary set of files and a counterpart set. The agent compares every primary item with
every other item in the batch, and reports a pair once, so the counterpart set is read and never
reported on alone. Three kinds of batch cover the corpus:

1. **Home batches**: one per library directory, whose primary set is that directory's rules, local
   ones included, and whose counterpart set is the practices directory at the same path
2. **Cross batches**: one per pair of library directories whose rules govern the same session act or
   the same files, found by the `paths` and `select.acts` their frontmatter declares (`operations`
   in a local rule), with one directory as primary and the other as counterpart
3. **Family batches**, for the loading lens alone: one per rule family, the rules one kind of write
   or session is held on or loads together, chosen from the evidence by cost. The always-on session
   rules, the local rules, the JSDoc and comment rules, the gateless code rules, the documentation
   rules and the TypeScript rules are the usual families, with any family the paid-cost table ranks
   above them. A family batch has no counterpart set.

The root `CLAUDE.md` joins every home and cross batch as a counterpart, because every session loads
it. The nested `CLAUDE.md` files form a batch of their own, with `CLAUDE.local.md` among its primary
files and the root `CLAUDE.md` as its counterpart. A directory past twelve rules splits into several
primary sets that share the same counterpart set.

State the batches before dispatching any, with each batch's primary and counterpart file counts, the
reason for each cross batch, and each family batch's measured cost. The cross and family batches are
the part a judgment decides, so the developer confirms them here, and a request that names
directories gets only the batches those reach.

## 5. Dispatch One Agent per Batch

Each batch goes to the `rules-auditor` agent, defined in `.claude/agents/rules-auditor.md`. It reads
and returns, so the batches need no disjoint files, and every batch of a pass goes out in one
message, up to eight at once. Each brief names, by path:

- **The primary files**, and the counterpart files, each marked committed or local
- **The lens file**, `.claude/skills/ai-auditing-rules/references/lenses.md`
- **The lenses to run**, by name
- **The evidence files**, for a family batch: the tables step 3 wrote, by path

Never pass `model` or `effort` on the call. The agent's frontmatter declares the setting, and a
per-call value would override it. The agent returns text and edits nothing.

```text
Agent(subagent_type="rules-auditor",
      prompt="Lenses: conflict, redundancy. Lens file:
              .claude/skills/ai-auditing-rules/references/lenses.md. Primary files (committed):
              .rule-library/workflow/*.md. Counterpart files: the same paths under
              docs/wiki/practices/workflow/, and CLAUDE.md. ...")
```

Run the loading lens from a session launched in the checkout it audits, never one that moved into
it: a session that reads under two checkout roots attaches every path rule twice, and the audit pays
the cost it is measuring.

## 6. Collect and Verify the Findings

Read the returns once every agent has finished, then:

1. **Check each quotation**: read the cited line range of each finding, and drop a finding whose
   quoted text is not on those lines, counting the drops for the report
2. **Merge duplicates**: a pair that two batches both reported becomes one finding naming both
3. **Assign IDs**: each batch has a short code made of the directory's initials, or the family's,
   and findings number from 01 within it, as in `WF-01`
4. **Tier each finding**: a local rule that gives way to a committed one is marked so, and a finding
   within one tier is marked as the developer's choice

## 7. Replay and Review, for the Loading Lens

Skip this step when the loading lens is not run. A loading finding that proposes a detector carries
it as a replayable JSON object. Collect every such object into one proposals file, a JSON array, and
replay it against the recorded writes; `--sample` defaults to 25, and the report is `replay.json` in
the output directory:

```bash
yarn rules:loading replay "$CLAUDE_JOB_DIR/tmp/rule-loading/proposals.json" \
  --writes "$CLAUDE_JOB_DIR/tmp/rule-loading/writes.jsonl" \
  --out "$CLAUDE_JOB_DIR/tmp/rule-loading/replay" --sample 25
```

Then, for each batch with a replayed proposal:

1. **Send the samples in `replay.json` back to the agent that proposed them**, with `SendMessage`,
   never to a fresh agent: it has read the rules, and a fresh one pays for them again
2. **Replay every amendment it returns**, and send the new sample back the same way until the agent
   finds no dropped write its rule governs, or says the gap cannot be closed
3. **Keep a detector only with its no-miss argument**: the agent states why no write the rule
   governs can miss the pattern, from the construct, and lists every Disallowed example in the rule
   as a write the detector holds. A clean sample prices the detector and never proves it, per the
   gate standard in `.rule-library/ai/rule-granularity.md`
4. **Turn a proposal with no no-miss argument, or whose gap cannot be closed, into a split
   finding**, and record a proposal that saves less than a third of its contexts as weak

Each loading finding then states the contexts held today and after, from the replay, never from the
agent's estimate.

## 8. Write the Report

Write one file at the path from step 1. It opens with a table of every finding, so the developer
decides from the table alone, and the override column is left empty for the developer to fill:

```markdown
| ID    | Files                                      | Finding                                                           | Recommended fix                                              | Override |
| ----- | ------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------ | -------- |
| WF-01 | `work-attribution.md`, `tool-selection.md` | Conflict: the attribution example opens a pull request with `gh`. | Show the example through `mcp__github__create_pull_request`. |          |
```

A loading finding names its tier first in the finding column, as `Small:`, `Structural:` or
`Architectural:`, then the measured saving and the write or act it would stop loading the rule for.
The loading findings are grouped by tier, because the tiers differ in kind: a small finding changes
a value the machinery already reads, a structural one changes what the gate can see, and an
architectural one adds a mechanism.

Beneath the table, each finding has a subsection named by its ID, quoting its passages with their
path and line range, naming the owner the agent proposes, and giving the resolution the precedence
order of `.rule-library/workflow/rule-precedence.md` produces; a loading finding adds its replay,
before and after, its no-miss argument, and the dropped writes its agent judged. The report closes
with the pairs the agents read and cleared, the findings dropped at step 6, and anything an agent
could not judge.

## 9. Hand the Report Over

Reply with the report's path, the finding count by lens, and the findings with a local half. Offer
the resolutions as the next step and do not start them: the developer fills the override column or
answers each finding, and each answer is carried out through `ai-modifying-rule-skill`, or through a
change to the gate or a hook of its own. This skill changes nothing in the corpus.
