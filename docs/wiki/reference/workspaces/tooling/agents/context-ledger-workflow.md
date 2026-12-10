# Context Ledger Workflow

This page describes how the context budget's figures reach `main` and pull requests: the
`Context Ledger` workflow, which is the ledger's one writer, and the comment CI's `static` job posts
on every pull request that moves the rule corpus. The files the workflow writes are
[Context Budget Files](./context-budget-files.md).

## How the Ledger Reaches `main`

The ledger has one writer: the `Context Ledger` workflow in `.github/workflows/context-ledger.yml`.
Branches never commit it. A generated file re-recorded on two branches conflicts at the merge, and a
conflicting pull request has no merge ref for CI to build, so the only way for two branches never to
conflict on it is for neither of them to write it.

The workflow runs on each weekday `main` moved, and opens a pull request rather than pushing to
`main`. Its run is described by when it starts, what it records, the pull request it keeps, and the
identity it acts as.

### When the Workflow Runs

The workflow runs every weekday at 17:00 in New York, once `main` has moved. The schedule entry
carries a `timezone` key holding an IANA zone, so Actions applies daylight saving itself and the
hour written in the cron is the local hour. A gate job counts the commits that landed on `main`
since the previous run, over the weekend on a Monday, and skips the record job when there are none,
running it anyway when the count cannot be read. A `workflow_dispatch` run skips the gate, and is
the way to force a record without waiting. A push to `main` that moves the corpus does not start a
run, and the next scheduled one picks it up.

### What a Run Records

The run checks out `main`'s tip, runs `yarn context-budget:record`, and compares the result with the
committed ledger. Where the committed ledger already carries what the corpus measures, the run
records nothing, and closes any ledger pull request still open, as
[The Ledger Pull Request](#the-ledger-pull-request) sets out.

### The Ledger Pull Request

The workflow keeps one pull request and refreshes it in place:

- **The branch**: a rewrite is committed to the `ci/context-ledger` branch, rebuilt from `main`'s
  tip on every run so it never needs a rebase of its own, and a pull request is opened from it if
  none is open.
- **An unchanged rewrite**: a run whose rewrite matches what the branch already holds pushes
  nothing, so an unchanged pull request does not re-run CI on every run.
- **A `main` that caught up**: where `main` has caught up on its own (a rule reverted, a corpus cut
  back), the run closes the pull request and deletes the branch instead.

### Acting as a GitHub App

The workflow opens the pull request as a GitHub App, never with `GITHUB_TOKEN`, because a pull
request that token opens starts no workflow run, so `ci-success` would never report on it and the
ruleset would never let it merge. The app's installation token is minted at the top of the run and
used for the checkout, the push and the pull request alike, so CI runs on the pull request as it
does on any other. The pull request still takes the ruleset's required review: the workflow proposes
the figures, and a person merges them.

#### Setting Up the App

The workflow needs a GitHub App installed on the repository with **Contents: read and write** and
**Pull requests: read and write**, and nothing else. Two repository settings carry its identity:

| Setting                      | Holds                               |
| ---------------------------- | ----------------------------------- |
| Variable `BOT_APP_ID`        | The app's numeric id                |
| Secret `BOT_APP_PRIVATE_KEY` | A private key generated for the app |

Both are read by `actions/create-github-app-token` at the top of the `record` job, and the job fails
at that step until both exist. The commits the workflow makes are authored as the app's bot user, so
they are attributable to the app rather than to whoever installed it.

## The Pull Request Comment

CI's `static` job measures what every pull request whose commits touch the rule corpus does to the
budget and posts the answer as a comment. What it measures is the pull request's own change and
nothing else, which two choices secure:

- **The baseline is the commit the pull request forked from**, never the committed ledger and never
  the base branch's tip. The ledger records at most once a weekday, so a branch's copy is routinely
  a day behind, and the base tip moves under a pull request that has not been rebased. The fork
  point, the merge base of the two, is the one commit whose corpus the pull request changed, so
  measuring it against the head answers "what does this pull request move" exactly, whether or not
  the branch is up to date with `main`.
- **Both sides are measured from their trees.** The job fetches the fork point and the head as two
  single commits, extracts each with `git archive` into a throwaway directory, and runs
  `yarn context-budget:compare` across them. Neither tree needs an install, because the comparison
  reads `CLAUDE.md`, the `.claude/rules/` index and the `.rule-library/**` files it links, plus the
  head's `context-budget.config.yaml` for whether the budget is enabled, and nothing else.

### How the Comment Is Kept Current

The comment is one per pull request, found by its marker and rewritten on every push, so a push that
takes the drift back out replaces the table with a sentence saying the pull request no longer moves
the corpus. A pull request that never moved the corpus gets no comment at all.

Because the comment is rewritten in place, it closes on a line naming the head it measured, the fork
point it measured against, and when, in UTC. A head sha that is not the current tip means a later
push replaced the figures.

### What the Comment Carries

The comment carries a row per figure that moved, written by
`yarn context-budget:compare --markdown-out`, above the key to the squares grading it:

```markdown
| Figure            | Before |  After | Δ tokens | Δ %       |
| ----------------- | -----: | -----: | -------: | --------- |
| `per-file-type`   | 89,313 | 90,104 |     +791 | ⬜ +0.9%  |
| `module.spec.tsx` | 71,617 | 79,408 |   +7,791 | 🟥 +10.9% |

⬜ under 2% either way · 🟨 up 2–5% · 🟧 up 5–10% · 🟥 up 10%+ · 🟩 down 2–10% · 🟢 down 10%+
```

Each row carries a square grading the proportion of the move, because a reader scanning the comment
reads a color before a number. The table and its key are rendered by `deltaTable` and `bandLegend`
in `src/context-budget/ledger/markdown.mts`. A file type only one side measures reads `new` or
`gone` where a proportion would go.

`yarn context-budget:compare` prints the same deltas to stdout as aligned text, the form a terminal
and the step's log read:

```text
  per-file-type                           89313 →  90104
  module.spec.tsx                         71617 →  79408
```

### Stacked and Forked Pull Requests

A stacked pull request (`main → A → B`) is measured against its own fork point, which is where `B`
left `A`, so its comment reports `B`'s change alone. The one moment that stops holding is after `A`
merges: GitHub retargets `B` at `main`, and if `A` was squashed, `B`'s merge base with `main` now
predates `A`, so `B`'s comment carries `A`'s figures until `B` is rebased. The gap is accepted
rather than worked around, because the rebase is the fix and it is one `B` needs anyway.

A pull request from a fork gets a read-only token, so its deltas are printed in the step's log and
no comment is posted.
