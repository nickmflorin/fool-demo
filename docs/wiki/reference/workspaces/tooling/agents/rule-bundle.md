# Rule Bundler

This page describes which rules attach to a changed-file list, and how to hand them to an agent that
did not load them itself. The corpus the bundler selects from is described in
[ai/claude-code-mechanics.md](../../../ai/claude-code-mechanics.md), and what a selection costs is
[ai/context-budget.md](../../../ai/context-budget.md); this page describes the tool that produces
one on demand.

`@tooling/monorepo`'s `reviewRulesFor` and `reviewLensesFor` make the selection, so the PR review
gate in `@tooling/github` shares it. The `ReviewCorpusBundle` model of `@tooling/monorepo` calls
them for the bundler, the `ReviewCorpusPlan` model of `@tooling/monorepo` renders what they select,
and `yarn rules:bundle` runs the bundler through `src/rules/scripts/bundle/exec.mts`:

```bash
yarn rules:bundle app/Panel.tsx docs/wiki/thing.md
git diff --name-only origin/main...HEAD | yarn rules:bundle -
yarn rules:bundle - < /tmp/review-1234-files.txt
```

## When to Run It

A Claude Code session attaches rules on its own, by glob, as it touches files. Nothing else does. An
agent reviewing a diff it never edited, a subagent handed a file list, a CI job reasoning about a
pull request, and any harness that is not Claude Code all see the corpus only if something puts it
in front of them. The bundler fills that gap: the rules that _would_ have attached, rendered as
text.

The bundler is not a lint and enforces nothing. Running it gates no merge, and it changes no file
outside the directory `--write` is given.

## The Modes

The mode flags, `--list`, `--manifest`, `--chunk <n>` and `--write <directory>`, are alternatives to
one another and to the default stream. Naming two is refused rather than resolved, because the
dispatch would otherwise answer the first and say nothing about the one it ignored.

| Mode                  | Gives                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------- |
| _(default)_           | Every matched rule's body, as one stream                                              |
| `--list`              | The matched rule paths alone, one per line                                            |
| `--manifest`          | A read plan: the chunks and the rules each one carries, under each reader where split |
| `--chunk <n>`         | One chunk's bodies, numbered as the manifest lists them                               |
| `--write <directory>` | Every chunk in a file of its own in the directory, a plan file, and the plan, printed |

The changed-file list arrives as operands or, with `-`, on stdin, and mixing the two is refused.

### The Files `--write` Leaves in Its Directory

`--write` creates the directory where it is missing, and writes these files into it:

- **Chunk files**: one `<corpus>-<n>.md` for each chunk of the plan
- **The plan file**: `<corpus>-plan.json`, which records each reader's name, chunk files, rule
  heading count and `alsoRead` paths for
  [`rules:coverage`](../../../scripts/rules.md#rulescoverage), and for each slice reader the `paths`
  it reviews, or `pathsByPullRequest` in a plan written for several pull requests

It also removes a chunk file of the same corpus that an earlier plan left in the directory, and
leaves the files of another corpus as they are.

## The Corpus a Run Selects

A run selects a single corpus, and every mode works over whichever it selected. The corpus's name is
the one its chunk files and plan file carry:

| Flag         | Corpus     | What it holds                                                                             |
| ------------ | ---------- | ----------------------------------------------------------------------------------------- |
| _(neither)_  | `rules`    | The rules that attach to the changed files                                                |
| `--focus`    | `focus`    | The review lenses that apply to the changed files                                         |
| `--grounded` | `grounded` | The rules those lenses name in `grounded-in`, each once, where the tag selection loads it |

`--focus` and `--grounded` are alternatives, and naming both is refused.

### Narrowing the Lenses With `--diff`

`--diff <file>` takes a unified diff and is accepted on every corpus. A lens that declares `content`
is then selected only where one of its patterns matches the text the diff adds in a file the lens's
`paths` match, or where the diff carries no text for such a file. On the `rules` corpus the flag
adds and drops no rule: it narrows which grounded rules go to the lead reader of a split corpus, and
the diff's byte size counts toward what the lead reads beside its rules, per
[Splitting a Rules Corpus Between Readers](#splitting-a-rules-corpus-between-readers).

## Chunks and Readers

The `ReviewCorpusPlan` model, in
`tooling/monorepo/src/model/rules/selection/reviewing/corpus/plan.mts`, plans how a selected corpus
is handed out. Chunking exists because a whole bundle can exceed what a single tool result should
carry, and the manifest is what a caller reads first when it intends to page. The model packs the
rules into chunks in order and keeps each rule whole, so a rule larger than the chunk budget takes a
chunk of its own. The budgets, and the bytes a plan counts as one token, are `ReviewCorpusBudgets`
in `tooling/monorepo/src/config/rules.mts`.

### Splitting a Rules Corpus Between Readers

A `rules` corpus is split between a lead reader and slice readers where its rule bodies plus
`alongsideBytes` pass `ReviewCorpusBudgets.leadBytes`, while a smaller one, like every `focus` and
`grounded` corpus, has the one reader `lead`. `alongsideBytes` is what the lead reads beside its
rules: the byte total of the focus corpus plus the byte size of the diff given with `--diff`. With
no `--diff` and no matching lens it is 0, and the decision rests on the rule bodies alone. A split
corpus has these readers:

| Reader      | Holds                                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `lead`      | `workflow/code-review`, and the rules the selected lenses are grounded in, up to the lead's reduced allowance                         |
| `slice-<n>` | The rest of the rules, grouped by the files they govern and packed up to the slice budget, which shrinks with the diff of those files |

The lead's rule allowance is reduced by `alongsideBytes` and floored at zero, so a large diff leaves
the lead no grounded rules and sends them to the slices. `workflow/code-review` goes to the lead
whatever the allowance. A slice reader reads the diff of the files its rules govern beside its
rules, so its allowance is `sliceReaderBytes` less that diff and what it reads beside its slice, and
rules that govern the same files are ordered so that they sit together, and so share a slice
wherever the budget allows. The whole diff is held to `maxDiffBytes`, and a rules corpus holds it
further to the room `leadBytes` leaves the lead beside `workflow/code-review` and the lenses.

A slice reader's plan entry lists, as `paths`, the changed files its rules govern. A rule governs a
changed file where it is always on, with no globs, or one of its globs matches the file, and the
paths are those of the file kinds the rule is reviewed on. In a plan written for several pull
requests reviewed together, the entry carries `pathsByPullRequest` instead, which holds for each
pull request the slice serves the files its rules govern there. The lead and the reader of an
unsliced corpus read the whole diff and list no paths. The two forms of a slice's entry read:

```json
{ "name": "slice-1", "paths": ["src/orders/totals.mts", "src/orders/types.mts"] }
{ "name": "slice-1", "pullRequests": [101, 102], "pathsByPullRequest": { "101": ["src/orders/totals.mts"], "102": ["src/users/roles.mts"] } }
```

The plan's cost line reads "the diff each reader reads", and in a plan written for several pull
requests "the diff of its files in the pull requests it serves".

The chunk numbers run on across the readers, and the plan lists each reader with its chunks and its
rule heading count. The `lead` reader is always planned in a split corpus, and the manifest prints
`no chunks` for it where it holds nothing. A slice reader's plan entry also lists, as `alsoRead`,
the absolute path of the `workflow/code-review` rule's file, which the slice reads whole because its
chunks do not carry it. `--write` passes the checkout root to the plan so that the path resolves.
The default stream is never divided between readers.

#### Splitting Readers With `--split`

`--split <readers>` takes a comma-separated list of reader names, together with the flags that wrote
the plan, and plans the corpus again with each named reader replaced. A reader whose context was
compacted before it read its chunks is the usual cause, and the caller runs the same `--write` call
again with `--split` added. What a split does depends on the kind of reader named:

| Reader named | What the split does                                                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A slice      | Replaces the slice with two readers that each read half its rules, named after the plan's last slice                                                                                                  |
| The lead     | Keeps the lead's name, its convention part and `workflow/code-review`, and moves every other rule it held to slice readers named after the last slice, packed with the packer and budget of any slice |

The manifest's `SPLIT` line, and the plan record's `replacements` list, name each reader the split
replaced and the readers that took its rules. For a lead, the replaced name is also the first name
of the list.

A split refuses a reader it cannot divide, writes nothing, and names the reader and the reason:

- **A reader the plan does not list**: no such reader exists
- **A slice that holds one rule of its own**: it cannot be divided in two
- **A lead that holds nothing beyond its convention part and `workflow/code-review`**: nothing is
  left to move to a slice, and a lead that has already shed is in this state
- **The reader of a `focus` or `grounded` corpus**: those corpora are never divided between readers
- **A reader whose split would take a plan within its reader ceiling past it**: the split would list
  more readers than the review may run

A reader the split keeps keeps its chunk numbers, and the chunks of a reader the split retires are
deleted and their numbers are not reused. The readers the split produces are numbered after the
highest number the plan had assigned, so the numbers of a split plan can have gaps, and each chunk
file's header counts to the highest number rather than to the number of chunks written. A lead that
shed holds fewer rules, so its chunk files change, and every kept slice reader holds the files it
held before.

The plan file records each split under `replacements`, as the replaced name and a list of two or
more readers. A reader's record also carries an optional `plannedAt`, the time its plan counts from
when [`rules:coverage`](../../../scripts/rules.md#rulescoverage) judges whether the reader started
too early.

- **A plan with no replacement** writes no `plannedAt`, so a reader is judged against the plan
  file's own write time, and a bundle written for another round makes every reader stale.
- **A plan with a replacement** carries the time forward for each reader whose record is the same as
  in the plan file already in the directory, which is every kept slice reader and not the lead,
  whose rules changed.
- **The time carried** is the earlier record's `plannedAt`, or the earlier plan file's write time
  where that record had none.
- **A produced reader**, and a reader whose record changed, gets none.
- **A plan file that is missing** counts as absent, and one that is present but cannot be read or
  parsed refuses the write, with nothing written.

## Selecting by Classification

Every library rule and lens carries review classifications, and three flags narrow a bundle to the
ones a review wants. Each takes one comma-separated list, is named at most once, and is refused when
its list is empty. Without any of them the bundle is unchanged.

| Flag               | Takes                                                                         |
| ------------------ | ----------------------------------------------------------------------------- |
| `--include <tags>` | Classification codes whose rules and lenses load, with their descendants      |
| `--exclude <tags>` | Classification codes removed from the selection, with their descendants       |
| `--preset <names>` | Presets from `pr-workflow.config.mts` that expand to include and exclude sets |

The more specific of two selectors wins where both match a tag, and a rule loads when any of its
tags survives, or when it carries no registered tag and nothing is included. `workflow/code-review`
loads under every selection. A machine adds presets, or replaces a committed one of the same name
whole, under `review` in `pr-workflow.config.local.mts` in its main checkout. A selection that the
resolver finds malformed is refused with the reason.

An exclude with no include starts from every tag but `process`, and drops what the excludes name,
while an include that does not name `process` drops the rules classified only as `process`. A
non-empty include keeps only what it names, so an exclude-only preset combined with `--include`
narrows to that include, and an include that an exclude of the same code beats is refused. A local
file that `PR_WORKFLOW_LOCAL_CONFIG` names and that is missing or cannot be read is ignored with a
warning, which carries the underlying error when there is one.

## Why It Shares the Matcher

The bundler imports the rule inventory, `libraryEntries`, and the `ReviewCorpusBundle` model, which
makes the selection through `reviewRulesFor` and `reviewLensesFor`, from `@tooling/monorepo/model`,
where the frontmatter grammar and the glob matcher are the `LibraryRule` model's. It reconstructs
none of them.

Sharing them is the invariant worth protecting. Three tools answer the same question (the budget
asks what a turn costs, the parity checker asks what exists, and the bundler asks what to hand
over), and a disagreement between any two of them is silent in both directions. Two `picomatch`
calls configured differently would decide every rule globbed at `.github/**` differently, and
neither call fails when they do. The budget would then measure a cost nobody pays, and a bundle
would hand an agent a corpus with a lens missing.

A backstop test in `tests/rules/bundle/bundle.integration.test.mts` asserts that the bundler and the
budget checker select the identical rule set for a `.tsx` path. It runs in CI's `integration` job,
in the workspace's `test:integration`, because the unit config behind `test:cov` excludes
`*.integration.test.mts`.

## The Corpus Is the Library

The bundler reads `.rule-library/`, not the `.claude/rules/` index the harness scans. A rule that
has lost its index symlink because it only matters while writing still governs what a reviewer looks
for, so it is selected by its `paths` globs exactly as a rule that attaches on read is. The review
lenses, the library files under `review-focus/`, are the `--focus` corpus and never join the rule
bundle: they carry `sources` and `severity` frontmatter a reviewer reads, so they travel whole
rather than stripped to a body.

## The Always-On Tier

A rule with no `paths` key is the always-on tier and joins every bundle without consulting a path,
while one whose `paths` are present but unreadable matches nothing, which `yarn rules:check`
reports. `RuleFrontMatter.globs`, in
`tooling/monorepo/src/model/rules/front-matter/front-matter.mts`, draws that line.

A rule's `review` entry decides whether it is a candidate at all: only a rule whose `reviewers` name
`claude` is selected, and its acts and its `hold` entry decide nothing here. A rule with no `paths`
lands in every bundle by construction, whatever the pull request touches, and most of that tier
governs how a session works rather than what the code should look like: which shell tool to reach
for, what the agent may run on its own, when to delegate a search. Those session-mechanics rules
declare a `review` entry with an empty `reviewers` list, so they never reach a review bundle. A
path-matched rule naming `claude` is selected by its globs, because a review reasons about written
code and every rule governing that code applies to it.

A path a rule's `select.exclude` names selects nothing, in the rule bundle and the `--focus` bundle
alike, so a diff touching only test files is reviewed without the rules that declare they have no
bearing on one. The write gate subtracts the same globs through the same matcher; Claude Code's read
attachment and the Copilot mirror cannot, and keep the rule's positive `paths`.
