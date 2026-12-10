# Check Schedule Runs

This page describes what a check the [Check Schedule](index.md) runs does once it runs: what each
posture does to a finding and where a finding that holds nothing goes, what each check runs, how the
local-verifying ledger spares a file a second check, and how a local file and a file a running agent
holds are checked without holding anything. The settings, the triggers, the scopes and the defaults
that decide when a check runs are on that page.

## The Postures

A posture says what happens to a finding, and the test of the word is who has to act before the work
may move on:

| Posture | Meaning                                                                                                                                                 | Admitted by                |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| `fix`   | Every finding is resolved first. The tool rewrites what it has a fixer for; whatever remains holds the turn or refuses the git operation                | every check                |
| `block` | The tool rewrites nothing. Every finding holds the turn or refuses the git operation, exactly as `fix` does with what it could not rewrite              | every check but `prettier` |
| `warn`  | Nothing is rewritten and nothing is held. The findings are injected beside an edit, shown to the developer at `Stop`, and printed at a commit or a push | every check but `prettier` |
| `off`   | The check does not run at this trigger                                                                                                                  | every check                |

`fix` is the default wherever a file check runs, whether or not a fixer exists, and the command
check a commit gates on, `api-structure`, defaults to `block`. The word answers the question a
contributor is asking — is this resolved before the work moves on — and not the question of who did
the resolving. Prettier admits `fix` and `off` alone, because a formatter that only reports is a
formatter nobody asked for.

### Where a Finding That Holds Nothing Goes

A finding that holds nothing reaches a different reader at each trigger:

| Trigger            | How the finding arrives                                                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| After an edit      | As `additionalContext`, which the harness places beside the tool result                                  |
| `Stop`             | As a `systemMessage` shown to the developer, because `additionalContext` would continue the conversation |
| A commit or a push | Printed to stderr, and the operation proceeds                                                            |

The developer is the `Stop` message's only reader, so it carries one line per check. The full report
reaches the agent as context with the next prompt, once per distinct report, marked as a report
rather than a request.

A `Stop` the harness is already continuing (`stop_hook_active`) still runs every cell and rewrites
what its postures allow, but reports what it found rather than holding the turn a second time.

## What Each Check Is

- **`eslint`** runs the files ESLint lints through the tier the rule-scope catalog derives for the
  trigger, with `prettier/prettier` inside it. A commit runs `program-free`, the tier `Stop` runs.
  Which rules each tier holds is
  [the eslint workspace page](../../../workspaces/tooling/eslint/index.md).
- **`eslint-typed`** is the same files run through the whole configuration. Where a commit turns it
  on it runs in `eslint`'s place, since it holds every rule the tier does. It first checks that the
  compiled libraries a staged TypeScript file reads are built, refusing where one is unbuilt or
  stale, and runs the React Router typegen a staged path reaches, without either of which the types
  resolve as `any`.
- **`prettier`** is standalone Prettier over every file Prettier supports. Where the lint check is
  at `fix` at the same trigger, the runner hands ESLint the files it owns and Prettier the rest, so
  no file is formatted twice. After an edit it skips markdown, because `proseWrap: always` reflows a
  paragraph under the next edit, and a file that still holds a merge conflict marker, which Prettier
  cannot parse and which a rebase reports on every edit anyway. At a commit it leaves
  `.prettierignore.local` out, because what a commit records is shared.
- **`cspell`** is the spelling sweep, and its findings carry the four-rung ladder from
  [Spelling](../../../../practices/code-quality/guardrails/spelling.md).
- **`jsdoc`** is the JSDoc shape check, over the TypeScript sources outside the suites. It holds
  each block to the leaf its declaration kind selects under
  [JSDoc](../../../../practices/code-quality/style/commenting/jsdoc/index.md), judges only the
  blocks whose lines changed against `HEAD`, never judges a block whose text `HEAD` already holds in
  a file that changed (a file split in two pairs with no rename, and its blocks have only moved),
  and never judges whether a block should exist.
- **`validators`** is `yarn workspace @tooling/agents validators`, which runs every repository
  validator from the root, prints what each failing one printed, and ends on the names of the ones
  that failed. By default the command runs one validator per core at a time, and
  `LARDER_VALIDATOR_WORKERS` sets another count for the shell that exports it. The list is
  `RepositoryValidators` in `tooling/monorepo/src/config/checks.mts`, and a validator added later is
  one line there.
- **`validators`**, **`api-structure`**, **`typecheck`** and **`test`** are commands over the tree,
  which at a git trigger run with the work the commit or push does not carry stashed. At a commit
  the stash is limited to the pathspecs the checks that run declare in `ValidatorPathspecs` and
  `CommandCheckPathspecs` in `tooling/monorepo/src/config/checks.mts`, and covers the whole tree
  where one of them declares none; [Git Hooks](../../git-hooks/index.md) describes the stash.

## The Ledger Leaves Nothing Checked Twice

`at-stop` and `at-commit` read the local-verifying ledger and write to it, where `trustLedger` is
on, which it is by default. A file the ledger holds a current pass for is left out of a check that
accepts that pass, and every file a check judges and leaves with no finding is recorded as passing,
at the content it holds once any fix has run. A file checked at `Stop` is therefore not checked
again at the commit that follows, and a file the local-verifying skill verified is checked again at
neither.

Two cases leave the ledger unread and unwritten:

- **After an edit**: snapshotting the checkout on every edit costs more than the one file it would
  spare
- **A local file at `Stop`**: the ledger keys committed content, and a local file is never committed

The ledger keys a pass by the exact check that made it:

| Check          | Records under       | Accepts a pass under        | Keyed by                                         |
| -------------- | ------------------- | --------------------------- | ------------------------------------------------ |
| `prettier`     | `format`            | `format`                    | The file's content and the configuration         |
| `cspell`       | `spelling`          | `spelling`                  | The file's content and the configuration         |
| `eslint`       | `lint-program-free` | `lint-program-free`, `lint` | The content, the configuration and `HEAD`'s copy |
| `jsdoc`        | `jsdoc`             | `jsdoc`                     | The content, the configuration and `HEAD`'s copy |
| `eslint-typed` | nothing             | nothing                     | -                                                |

Four details of the keying follow from the table:

- **`lint`**: the local-verifying skill records the whole configuration, which holds every type-free
  rule, so it covers `eslint`. Nothing lets the narrower check stand for the wider one.
- **`eslint` and `jsdoc`**: they judge only the lines that differ from `HEAD`, so their passes also
  carry `HEAD`'s copy of the file, and a rebase that moves it voids them.
- **`eslint-typed`**: it reads what a file imports as well as the file, and only the local-verifying
  skill's import graph digests that, so it neither records nor accepts a pass.
- **A push**: where `trustLedger` is on, every command check that is on is skipped where the
  local-verifying mark covers every pushed commit's tree and names neither a gap nor a
  [judgment call](../../../ai/skills/local-verifying.md#judgment-calls).

[The local-verifying skill's ledger page](../../../ai/skills/local-verifying-ledger.md) holds the
terms of each record.

## Local Files Are Checked and Never Held

A local file is one whose name, or the name of a directory above it, holds `.local.` or ends in
`.local`, or that sits under a directory named `local`, and that git ignores and does not track. It
is on no branch, so no commit, push or pull request records it, and the `Stop` pass's committed
target never lists it, because git reports no ignored file as changed. `Stop` therefore takes a
second target: the local files the session wrote that are still on disk, each taken in the checkout
of this clone that its real path sits in. A worktree holds its local files as links to the main
checkout's, so a file written through a worktree is checked as the main checkout's, whether or not
the session touched the main checkout. After an edit, a local file is taken the same way rather than
as the edit's ordinary target. Either way the file runs at its trigger's cells, lowered:

| Check                                       | On a local file                                               |
| ------------------------------------------- | ------------------------------------------------------------- |
| `prettier`                                  | Its cell as set: `fix` formats the file, `off` leaves it      |
| `eslint`, `eslint-typed`, `cspell`, `jsdoc` | `warn` wherever the cell is on, whatever posture it is set to |
| `rule-diff`                                 | `off`, whatever posture it is set to                          |

### Why Prettier Keeps Its Cell

Prettier keeps its cell because it admits only `fix` and `off`, and what it rewrites is the one
file's layout. ESLint's fixers also reorder members and imports, so ESLint rewrites no local file,
and Prettier formats every file kind it covers, as it does wherever the ESLint cell is not `fix`.

### How Local Findings Are Reported

What the pass found, rewrote and noted on local files is reported last, after everything about the
committed files, under a heading naming them as local files, and nothing in that block holds the
turn, whatever posture produced it. At `Stop` the developer sees one line per check for it, and the
agent is given the block with the next prompt, so a local finding reaches the session that can
resolve it without ever holding a turn. A checker that throws on a checkout's local files is a note
in that block, and the committed files' verdict, reached before the local files run, is unaffected.

### Validators and Lint Commands

The repository validators take the same position wherever they run. Each reads the local files its
subject covers beside the committed ones, prints what it finds in them beneath its verdict, and
fails on its committed findings alone; the `validators` check carries those lines as notes at a
commit or a push and prints them in a local-verifying run.

The lint and format commands take it too. `prettier-all`, `prettier-changed`, `eslint-all` and
`eslint-changed`, the bins behind every workspace's `prettier` and `eslint` scripts and their
`:changed` forms, print a local file's findings under a heading of their own and leave them out of
the exit status. Where no command wraps the run, in the editor or a direct ESLint call, the shared
ESLint configuration reports a local file's errors as warnings instead;
[ESLint configuration](../../../../practices/monorepo/guardrails/eslint.md) carries the processor
that does it.

### Ignore Surfaces

Each checker still applies its own ignore surface, apart from `.gitignore`, which no checker reads
for a file the runner hands it. CSpell is run with `--no-gitignore` for that reason: `useGitignore`
in `cspell.config.mts` would otherwise skip every local file without a word. ESLint's shared ignores
leave out every markdown file and the gitignored per-machine directory under `.claude/`. Prettier,
CSpell and the JSDoc shape check reach every local file of a kind they cover, apart from
`.store/.data.local/` and `.cache/`, which the runner hands to no checker. A direct `cspell lint`
skips the first through the ignore list in `cspell.config.mts` and the second through
`useGitignore`.

<!-- illustrative-paths: .store/.data.local .cache -->

## A File a Running Agent Holds Is Checked and Never Held

A session that dispatches background agents ends turns while they are still writing, and the `Stop`
pass would otherwise hold the turn on findings in files mid-edit (an import not yet used, a module
path not yet repointed), which the session cannot resolve because another writer holds the file.

### Recording an Agent's Writes

The after-edit pass records each subagent's write, by the `agent_id` the harness passes with the
payload, in `.agent-writes` beside the session's state file. The main thread, which carries no agent
id, is never recorded.

### Holding the Files of a Running Agent

At `Stop`, the files written by an agent the payload's `background_tasks` still lists as a running
subagent are held files. They run as a target of their own with every cell at `warn` and Prettier,
which admits only `fix` and `off`, turned off. Nothing is rewritten under a running writer, and the
findings are reported with a note naming each file and its agent, while every other file's findings
hold as before.

Three payload shapes decide which writes are held:

- **Running subagents, none matching a recorded id, or no such field**: every agent write since the
  last `Stop` pass began is held
- **No running subagents**: nothing is held
- **A record that cannot be read**: nothing is held, which is the behavior before the record existed

## Content

### What Belongs Here

This page describes what a scheduled check does with what it finds and with the files it is handed:
each posture's effect on a finding, what each check runs, how the ledger spares a file a second
check, and how a local file and a file a running agent holds are checked without holding anything.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                                                        | It goes here instead                                                         |
| ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| The settings, the checks and triggers, the scopes and the defaults              | [Check Schedule](index.md)                                                   |
| What a check costs, why a default sits where it does, and worked configurations | [Check Schedule Trade-Offs](tradeoffs.md)                                    |
| The terms of each ledger record                                                 | [The `local-verifying` Ledger](../../../ai/skills/local-verifying-ledger.md) |
| The check runner's registration and its file set                                | [Hooks](../../../ai/settings/hooks/index.md)                                 |
