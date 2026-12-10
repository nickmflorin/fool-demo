# Rule Corpus Scripts

Every prescriptive rule has one source in the rule library, a symlink in the index where it attaches
on read, a generated Copilot mirror, and an argued wiki page pinned to the source by digest.
`rules:check` and `rules:reach:check` check that corpus, `rules:build` generates its mirror,
`rules:repin` records a reconciled page, `rules:coverage` checks what a review's readers read of the
rules, and the rest select, measure, compare or scaffold rules. How the corpus is built and checked
is the [Rules](../ai/rules/index.md) module.

## `rules:check`

The script checks the rule library, its index and its two mirrors against each other, so a rule
edited in one place cannot quietly drift from the others; it is what holds the four faces of a rule
in step.

```bash
yarn rules:check    # every rule, committed and local
```

It writes nothing. A drifted mirror, a missing page, an index entry that is not a symlink into the
library, a committed rule that declares a flat key in place of its nested group or no `review`
entry, a rule that names something in a group that is not one, or a file carrying the wrong suffix
for the tool its tree feeds is reported and exits non-zero. The layout and the operation axis are
[Mirrored to the agent rule trees](../../practices/index.md#mirrored-to-the-agent-rule-trees). A
rule's `review` entry is also held to the judgment its `tool` and `model` entries and its `paths`
record, which
[The Judgment Behind a Review List](../../practices/index.md#the-judgment-behind-a-review-list)
describes. To know which ESLint rules are enabled, the run loads the ESLint configuration of the
root and of every workspace, the same set `docs:rule-scope` reads.

A `.local.`-marked file in any of the trees is a local rule, which the committed checks skip. The
same run checks those files as a set of their own, and a local finding is printed beneath the
verdict and never changes the exit code. A tracked file carrying the marker is a committed error,
since neither set of checks would otherwise reach it.

The checks the run makes are listed in `tooling/agents/src/rules/validation/check/run.mts`, entered
at `exec.mts` beside it, and some of them live outside `tooling/agents/src/rules/`. Beside parity,
the run fails on each of these:

- a design-document directory that holds no tracked file
- a rule identifier that does not match the rules the library tracks
- a rule governing a session, one with no `paths`, that holds writes
- a defect in a committed rule's requirements card
- a `select.anticipates` glob that matches a tracked file or sits in `paths` too
- a total of the rules naming `plan` that passes the `plan-tier` limit in
  `context-budget.config.yaml`

## `rules:reach:check`

The script checks that every rule a file read attaches counts toward the context budget's
per-file-type figures. The budget measures what reading a file loads by deriving one example path
per file type from the rules' own globs, and a glob shape the derivation cannot turn into a
filename, such as a brace set like `**/*.{ts,tsx}`, leaves its rule out of every figure.

```bash
yarn rules:reach:check
```

It writes nothing. An unreached rule is reported by path and exits non-zero, and the fix is to
extend `representativePaths()` in `tooling/agents/src/context-budget/measure.mts` until the glob
yields a path it matches. CI's `static` job and the local `validators` check both run it.

## `rules:mirror-ceiling:check`

The script checks that the Copilot mirrors a code review loads for any one tracked path stay under a
byte ceiling, because a set that outgrows what a review can read makes the review fail across the
repository with nothing naming the rule that tipped it over.

```bash
yarn rules:mirror-ceiling:check
```

It writes nothing. A path whose matched mirrors total more than `CopilotMirrorCeilingBytes` is
reported with the stems of those mirrors and exits non-zero, and paths that match the same mirrors
are reported once. [The Mirror Ceiling Check](../ai/rules/checks.md#the-mirror-ceiling-check)
describes what counts toward the total. CI's `static` job runs it.

## `rules:build`

The script generates the Copilot mirror from the library: one `.instructions.md` per library file
that a Copilot feature reads, with `applyTo:` translated from `paths:` and `select.anticipates`,
`excludeAgent:` mapped from `select.acts`, the `hold` entry and the `review` entry (where only the
`read` and `design-document` acts and a hold count as loading on a file, so `plan` and `fence` add
nothing), and the body copied with every `<!-- only: claude -->` region stripped. A rule's
`select.exclude` is left out, because `applyTo` takes positive globs alone. The mirror is never
edited by hand.

```bash
yarn rules:build            # regenerate and format both corpora's mirrors
yarn rules:build:check      # fail if the committed mirror is stale, and report a stale local one
```

The build also writes a requirements card for every rule that holds writes, and the card-bundle
skills for the committed corpus, which
[Requirements Cards and Card Bundles](../ai/rules/generation.md#requirements-cards-and-card-bundles)
describes. The check runs in CI's `static` job, so a library file edited without a rebuild fails
there rather than leaving Copilot enforcing the old wording, and a stale card or card bundle fails
it the same way. It also fails on a card bundle that leaves out a stem its kind names, which a
rebuild does not fix: the name or the rule has to change. A stale or missing local mirror or card is
printed beneath the verdict and never fails it.

The same build writes the local rules' outputs. Each `.local.`-marked library file gets its mirror
at `.github/instructions/<path>.local.instructions.md`, rendered exactly as a committed one, and its
`.claude/rules/<path>.local.md` link where its `operations` attach it on read. A generated local
mirror whose library file is gone is removed, and so is a link into the library whose rule is gone
or no longer attaches on read. A local file kept there by hand (a mirror without the generated
marker, a regular file or a link reaching outside the library) is left alone. It is the one run that
writes into `.claude/rules/`: a committed link is tracked and is written once, with its rule, by
`rules:scaffold`. Every path it writes carries the `.local.` marker, which `.gitignore` ignores.

## `rules:bundle`

The script prints the rules that attach to a changed-file list, as one stream, for an agent that did
not load them itself: a reviewer reading a diff it never edited, a subagent handed a file list, or
any harness that is not Claude Code.

```bash
yarn rules:bundle app/Panel.tsx docs/wiki/thing.md
git diff --name-only origin/main...HEAD | yarn rules:bundle -
yarn rules:bundle - < /tmp/review-1234-files.txt
```

It enforces nothing, and changes no file outside the directory `--write <directory>` is given, where
it writes the chunk files and the plan file `rules:coverage` reads, and removes a stale chunk file.
`--list`, `--manifest`, `--chunk <n>` and `--write` select what it emits, and the full reference is
[workspaces/tooling/agents/rule-bundle.md](../workspaces/tooling/agents/rule-bundle.md).

## `rules:cost`

The script lists every committed rule in the library, largest first: its estimated tokens and its
bytes, the context budget's tier for it, the operations it loads on and its reviewers, how many
representative paths its globs match, and its wiki page's bytes. `--json` adds each rule's
description and globs.

```bash
yarn rules:cost             # every rule, as an aligned table
yarn rules:cost --top 20    # the twenty largest
yarn rules:cost --json      # the same rows as a JSON array
```

It changes no file. The tier follows the `.claude/rules/` index rather than the operations, so a
rule the index does not link is listed as `write-only`, `plan-only`, `review-only` or `hook-only`,
and the budget charges none of them.

## `rules:coverage`

The script checks, from the session's transcripts, that the readers of a pull request review read
the corpus `rules:bundle --write` planned for them. A review's report cannot show that its reader
read every chunk, and a chunk left unread leaves its rules unapplied.

```bash
yarn rules:coverage "$PWD/review-corpus" --pull 1234 --corpus rules,focus \
  --reader lead=lead_agent_id --reader slice-1=slice_agent_id
```

The script takes these arguments, all of them required:

| Argument                    | What it names                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `<directory>`               | The absolute path of the directory the chunk files and plan files were written to; a relative path resolves against the agents workspace, not the shell's directory |
| `--pull <number>`           | The pull request under review                                                                                                                                       |
| `--corpus <list>`           | The corpora written there, comma-separated from `rules`, `focus` and `grounded`, or `none` alone; named once                                                        |
| `--reader <name>=<agentId>` | A reader, `lead` or `slice-<n>`, and the agent that read under it; repeated for each agent                                                                          |

The report names every failure it finds, each with its reader:

- **An unread chunk**: a file a named plan assigns the reader, or lists among the reader's
  `alsoRead` files, that no whole-file `Read` in its transcript covers
- **A compacted reader**: one whose context was compacted
- **A missing transcript**: an agent the session holds no transcript for
- **Another pull request**: an agent whose launch prompt does not open on `Pull request: #<number>`
  for the pull request `--pull` names
- **A stale reader**: an agent not shown to have started after the time its plan counts from, and
  the finding names the corpus and that time. The time is the reader's `plannedAt` in the plan file
  where its record has one, as a split leaves it for each reader it kept, and the plan file's write
  time where it has none. Where several named plan files list the reader, the latest time decides.
- **A missing reader**: a reader a named plan lists that no `--reader` names
- **An unplanned reader**: a `--reader` name that no named plan lists

Each plan file records, for every reader, its name, chunk files, rule heading count and `alsoRead`
list. The list holds the absolute paths of the files the reader reads whole beyond its chunk files:
for a slice reader of a split rules corpus it is the `workflow/code-review` rule's file, which the
lead's chunks carry and a slice's do not, and every other reader has none. The check requires a
listed rule file in the checkout it runs from, whichever checkout wrote the plan. A plan file
written before the list existed reads as an empty one, and in a split rules corpus the plan always
lists the `lead` reader, with no chunk files where it holds nothing.

Three further parts of the check shape what it reads:

- **A replaced name** that a plan lists under `replacements` is skipped only where no named plan
  lists it as a live reader. A lead that shed keeps its name and is still a live reader, so it is
  judged like any other.
- **The sessions read** are those the review procedure log names for the review: the current
  session, and the session that stopped a review the current session resumed. A reader that ran in
  the stopped session is therefore found, and the command takes no flag for the extra sessions.
- **Under `--corpus none`** the script reads no plan, so it checks each named agent for a
  transcript, its pull request and compaction alone.

A complete pass is recorded in the session's review procedure log, which the `review-procedure` hook
reads, and no other outcome records anything. The exit status is one of these:

| Status | Meaning                                                                                                        |
| ------ | -------------------------------------------------------------------------------------------------------------- |
| `0`    | The coverage is complete and recorded, or `--help` printed the usage                                           |
| `1`    | The coverage is incomplete, `CLAUDE_CODE_SESSION_ID` is unset, or a named corpus's plan file could not be read |
| `2`    | An argument is invalid                                                                                         |

## `rules:doc-debt`

The script lists the doc-debt ledger: the top-level declarations a context outside the prose
audience wrote or changed, whose JSDoc block may now be stale or which has none yet. The write gate
keeps one line per agent, file and declaration, in one ledger file per session, so the session that
writes the prose afterwards works from the list rather than from the diff.

```bash
yarn rules:doc-debt --session 4f2c1ab9      # a named session's ledger, grouped by file
yarn rules:doc-debt --session 4f2c1ab9 --agent main
                                            # only the entries one agent left
yarn rules:doc-debt --session 4f2c1ab9 --clear main
                                            # remove one agent's entries, or `all` of them
yarn rules:doc-debt --session 4f2c1ab9 --clear main --file services/api/src/sessions/sessions.service.ts
                                            # remove that agent's entries on one file
```

A shell script cannot see the session id a hook sees, and the state directory is shared by every
session on the machine, so the command requires `--session` and exits non-zero without it: a read or
a `--clear all` that guessed the session could act on another live session's ledger. The id is in
the command that the `DOC DEBT` context and a subagent's `Doc debt` heading carry, and a ledger that
does not exist prints nothing and exits zero. Each file is a line of its own, sorted, with one
indented line under it per declaration in ledger order:
`<declaration> (<kind>, block stale|no block) agent <agentId>`. `--agent` limits the listing to one
agent. `--clear <agentId|all>` removes those entries instead of listing them and prints
`Cleared the matching entries.`, by appending a tombstone the ledger replays in order, so an entry
recorded after it stands. `--file <path>`, taken only with `--clear`, limits the clear to that file.
A flag the command does not take, or one given no value, exits non-zero.

The state directory is `WRITE_SCOPE_REMINDER_STATE_DIR` where set, and otherwise
`claude-write-scope-reminders` under the system temporary directory, the directory the read
sentinels use.

## `rules:governing`

The script lists the rules a write to the named files is held or advised on, one path per line, each
once: every rule that attaches on write and not on read, whose `paths` match one of the files and
whose `select.exclude` does not match that file, and every rule naming `fence` that a code block of
a markdown page selects. The selection is the write gate's own, read from each rule's frontmatter,
so a brief that names the rules governing the files a subagent will write takes them from this
command rather than from a list kept by hand.

A rule that declares a warning hold holds no write, and its line, carrying the hold's `when`, is
`<path> — Applies when: <sentence>`. The path is always the first token, so a caller that reads only
paths is unaffected. A session judges the sentence once for the change as a whole and reads the
rules whose line fits before its first write, instead of meeting them one write at a time. Which
rules hold, gate or advise is [The Write Gate](../ai/rules/write-gate/index.md).

```bash
yarn rules:governing docs/wiki/practices/code-quality/react/state-modeling.md
yarn rules:governing --create docs/wiki/practices/ui/components/tabs.md
yarn rules:governing --held tooling/github/src/checkouts/checkout.mts
```

It changes no file, and a named file need not exist. `--create` adds the rules that attach on
create, for a write that makes the file. A page's code blocks are read from the file on disk, so a
block the write adds selects its rules only at the write itself. `--held` drops each gated rule
whose construct the file's current text does not carry, which is what the gate holds a whole-file
write on, except in a design document, which keeps every rule its path selects. For a design
document on disk, `--held` also adds what the design-document hook holds a whole-file `Write` on,
which is the plan tier and the rules selected by the paths, workspaces and code blocks the file's
text carries. An edit is held on the constructs it changes, so it may be held on fewer, or on a
gated rule this list dropped where it adds a construct the file does not carry yet. A file not on
disk keeps the default list. `--agent <type>` prices a step for the agent that pays it: a rule whose
`binds.contexts` leaves that agent out is neither held nor advised on it. Without the flag, the
listing is for the main thread.

## `rules:preserve`

The script lists what each named rule lost against its version at a git ref: the code fences, inline
code spans, numbers and headings it no longer carries, and the words `never`, `not`, `no`, `only`,
`except`, `unless`, `must` and `always` it now uses fewer times. It is the check a condensed rule is
read against before review, so a dropped exception or path shows up as a line rather than relying on
a reader to notice it is gone.

```bash
yarn rules:preserve --base origin/main code-quality/react/state-modeling
yarn rules:preserve --base origin/main code-quality/react/state-modeling workflow/discovery
yarn rules:preserve --base origin/main --json code-quality/react/state-modeling
```

A rule is named by its stem or by its path from the repository root. A loss is reported and never
fails the run, because a shorter rule is meant to drop text: the author says in the pull request
whether each loss moved to the wiki page or was removed on purpose. The run exits non-zero only for
input it cannot act on: no rule named, no `--base`, a ref git cannot resolve, or a rule present
neither at the ref nor in the working tree. A rule absent at the ref is reported as new, one deleted
from the working tree as removed, and the run writes nothing.

## `rules:repin`

The script sets each named rule's `Rule-sync` marker, on the wiki page its `Parity` comment names,
to the digest of the rule's current body: the page's unnamed marker for a rule at the page's own
stem, and the marker naming the stem for a rule argued on another stem's page. The marker records
that the page was reconciled against that body, so run the script only after the page has been read
against the rule and corrected, never to silence a failing `rules:check`.

```bash
yarn rules:repin workflow/subagent-dispatch
```

It takes one or more rule stems, such as `workflow/subagent-dispatch`, and prints each with its new
digest. It rewrites that marker and nothing else on the page, and exits one when no stem is named. A
missing page, or a page with no marker for the rule, is an error, since adding the marker is part of
writing the page's argument.

## `rules:scaffold`

The script is the authoring surface over the parity arithmetic, so a mirrored rule set cannot be
born divergent.

```bash
yarn rules:scaffold add <stem> --description '...' --glob '<glob>' [--glob ...] \
  --operations read,write --review claude --classification <node>[,<node>] [--only claude]
yarn rules:scaffold audit
```

`add` creates every face of a rule in one step: the library file, the index symlink where the rule
attaches on read, the wiki page pinned to the body, and the generated mirror. The files are stubs to
be authored, and what `add` guarantees is that their _structure_ passes `rules:check` unmodified.

`add` requires `--classification`, a comma-joined list of nodes from the classification registry,
and writes the rule's frontmatter in the nested groups: `--operations` becomes `select.acts` and a
`hold` entry, and `--review` with `--classification` a `review` entry carrying `reviewers` and
`classifications`. `audit` is the checker's report grouped by stem, for local use. There is no
`sync`: the mirror is generated, so a drifted pair is a mirror that has not been rebuilt. The flags
are the header of `tooling/agents/src/rules/scripts/scaffold/exec.mts`.
