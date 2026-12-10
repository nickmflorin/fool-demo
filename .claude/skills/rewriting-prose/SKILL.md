---
name: rewriting-prose
description:
  Rewrite the markdown prose of a scope against the documentation rules, page by page, through the
  sweep engine and prose-rewriter shards, with each kind of fix a separate switch. Use when the
  developer asks to sweep, conform, clean up or bring wiki pages, practices pages, library rules or
  a documentation directory up to the documentation rules, including after a change to a rule under
  .rule-library/documentation/ has landed, or invokes /rewriting-prose. It resolves the scope into
  areas, keeps a rule and its wiki twin in one shard, runs the markdown invariant proof on every
  page a shard touched, checks each area once, puts every drift to the developer, and commits area
  by area. It changes form and never a requirement. Holding a reference page to the code is
  docs-sweeping-references, and comments and JSDoc are normalizing-comments and rewriting-jsdoc.
argument-hint: '--scope <paths…> | --branch <base> | --all  --fix <list> [--split <n>]'
---

# Rewriting Prose

A page is held to the documentation rules on every change that touches it, so a page no change has
touched since a rule tightened carries the older shape, and a rule and its wiki page drift apart one
edit at a time. This skill brings a scope of markdown pages onto the rules as they stand, through
the sweep engine, with one `prose-rewriter` agent per shard carrying the digest of the documentation
rules, so no shard reads the corpus.

It changes form, and a statement only where the page itself shows it false. It never changes what a
page requires: a page whose argument disagrees with its library rule, or a reference statement the
code contradicts, goes to the developer as drift. A sweep is a change of its own, never folded into
the change that tightened a rule.

## Fixes

A run names the fixes it applies with `--fix`, and a fix the run does not name is never applied. Ten
fixes exist:

1. **`sentences`**: subject and finite verb, active voice, present tense, no em dash, no filler, no
   AI-generated tell, one idea per sentence, exact figures
2. **`lists`**: three or more items become a list under a colon, a set is described then listed, a
   table follows its introducing sentence, a reference comparison is a table
3. **`fragments`**: the verbless label, the orphaned participle, the appositive dump and the
   dangling continuation become sentences, and a boundary section states its boundary in sentences
4. **`pointers`**: `here`, `above`, `them` and their kin name the thing; anchor text names its
   destination; a rule-tree cross-reference is a repo-root path; a rule stands alone
5. **`terms`**: a coined term, abbreviation or acronym is defined at its first use
6. **`examples`**: every verdict has its pair, the pair shares one context, labels name the verdict
   and its reason, every fence carries a language tag, no example cites the tree, a layout is a tree
7. **`structure`**: a section body is one line of thought within the page's existing headings, with
   a heading change ledgered rather than made
8. **`conflicts`**: drift against the library rule or the code, non-current content outside a
   transitional region, and a closed document's needed addition, each ledgered and never resolved
9. **`redundancy`**: a restatement is deleted, a rule's argument moves onto its wiki twin in the
   same run, and detail about one construct leaves a reference page
10. **`durable`**: a specific nothing generates or checks (a count, an enumeration, a version, a
    date, a line number, a figure, `currently`) becomes the general statement, and one that carries
    the sentence's point stays; a reference page's generated tables are kept

The `durable` fix reaches wiki pages under `docs/wiki/` and library rules alone. A plan, a spec or a
design document under `docs/engineering-journal/` keeps its counts and dates, so the fix never
applies to a page there, and a scope under that directory runs without it.

The `docs-sweeping-practices` skill's six fixes map onto `examples` (unpaired verdicts, pairs that
show different things, citations of the tree), `fragments`, `pointers` and `terms`, and its drift
report is `conflicts`.

## Step 1: Resolve the Scope Into Shards

Every run names its scope:

```bash
yarn workspace @tooling/agents prose:sweep --fix sentences,lists,fragments,pointers,terms,examples \
  --scope docs/wiki/practices/documentation --split 1 --out "$CLAUDE_JOB_DIR/tmp/prose-sweep"
```

- `--scope <paths…>`, `--branch <base>` or `--all` selects the pages; `--exclude <paths…>` narrows
  the selection; `--split <n>` lands a large scope area by area. The engineering journal, business,
  protocols and assets zones, the generated mirror and `.local.` files are never in scope.
- A rule under `.rule-library/` and its page under `docs/wiki/practices/` are twins: the entry puts
  both in one shard and pulls a twin outside the scope into it, so the two change together, and the
  brief says `rulesBuild` where any rule or practices page is in the area.
- Shards are cut by line count (about 1,500 lines), and a shard is `practices` where it holds any
  rule or practices page and `reference` otherwise.

Report each area's page count, shard count and roles before dispatching.

## Step 2: Turn Bulk Mode On, Dispatch the Shards, Turn It Off

Before the first shard the session runs `yarn workspace @tooling/agents bulk-edit prose`, and after
the last one `bulk-edit off`. Under the `prose` profile the write gate, the prose deferral, the
per-write check runner and the doc-debt ledger are skipped for this checkout alone, because the
shard agents are the prose authors. Every report says the run used bulk mode.

Each shard goes to one `prose-rewriter` agent, briefed with the shard's `items.jsonl`, the brief's
fixes and its own `ledger` path. Agents on disjoint shards run at once, each appending to a ledger
no other agent writes. After the last shard reports, the session runs
`yarn workspace @tooling/agents sweeps:ledger-merge <out>`, which combines every shard's ledger into
`<out>/ledger.tsv`. The agent's definition pins Sonnet at medium. A `practices` shard runs on Opus
at high where the harness admits it, which is the one setting the retired practices sweep calibrated
against a hand sweep, and on Sonnet at medium otherwise, with the tier named in the report. Where
the session was launched before the agent's definition existed on its branch, a `worker` carries the
definition's instructions, read from the file.

```text
Agent(subagent_type="prose-rewriter",
      prompt="Your shard: <out>/area-1/shard-01/items.jsonl. Fix list: sentences, lists, fragments.
              Ledger: <out>/area-1/shard-01/ledger.tsv. Bulk edit mode is on for this checkout.")
```

## Step 3: Prove, Format and Check Each Area Once

After an area's last shard reports:

```bash
yarn workspace @tooling/agents sweeps:prove --kind prose [--durable] \
  --scope <the area's directories>
yarn exec prettier-write <the area's changed pages>
yarn docs:examples:check
yarn docs:links:check
yarn docs:paths:check
yarn docs:transitional:check
yarn rules:check
yarn exec cspell lint --no-progress <the area's changed pages>
```

- The proof holds every page to the same code spans, fenced code, links, paths, numbers, identifiers
  and headings it had before; a page that fails is restored and listed, and its items go back to a
  fixer agent with the failure named. A run that names `durable` adds `--durable` to the
  `sweeps:prove` command, and only under that flag does the proof admit a changed number, identifier
  or code span. Every run holds every fence, path, link and heading.
- `docs:axes:check` runs only where an `index.md` changed, and `yarn rules:build` runs once, after
  the proof and before the commit, where the brief says `rulesBuild`.
- These validators are the ones that read prose. The sweep runs no `local-verifying`, typecheck,
  suite or lint, per area or at the end; a prose change runs none of those.

Read every changed page's diff against the shard's report: an edit that changes what a page requires
is reverted, and a fix the report claims that the diff does not carry is made by a fixer agent.

## Step 4: Put Drift to the Developer, and Commit the Area

Each `drift:` and `transitional:` ledger line goes to the developer as its own `AskUserQuestion`,
quoting the page's passage and the rule's or the code's, with the three answers a drift admits:
correct the page, amend the rule through `ai-modifying-rule-skill`, or leave both. A `structure:` or
`redundancy:` line is a change of its own and is listed. A page past 400 lines is listed as a
candidate for a split, made in a change of its own.

Commit each area as one `docs` commit naming the directories swept, the fixes by kind and count, the
proof's result and what the ledger holds:

```bash
git commit -m "docs(<scope>): rewrite <directories> onto the documentation rules" -- <paths>
```

A pilot precedes a fan-out: the first area runs alone, and a sample of 40 of its pages' changes is
audited on a stronger model than the shards before the remaining areas run.
