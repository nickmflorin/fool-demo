---
name: pr-reconciling-reviews
description: >-
  Bring a pull request's review ledger level with GitHub without starting a review round. Use when
  the developer says "reconcile the ledgers", "reconcile the review ledger for a pull request",
  "sync the review ledger", "the ledger looks out of sync after a review was posted outside the
  pipeline", or invokes /pr-reconciling-reviews. A named pull request is that one pull request, and
  no argument covers every pull request with a local ledger. It never posts to GitHub, never creates
  a ledger, never deletes a pending review and never settles a write whose outcome is unknown, which
  is the developer's call through /pr-submitting-review.
argument-hint: >-
  [--pull-request <number>]... [--repository <owner/name>] [--stale-after <hours>] [--limit <n>]
---

# Reconciling Review Ledgers

The `reconcile-reviews` command brings a pull request's review ledger level with GitHub without
starting a review round. It reads the pull request's reviews, comments and threads, applies what
they show to the ledger, and prints one result per pull request. The command never posts to GitHub,
never creates a ledger, never deletes a pending review, and never settles a write left in the
posting or unknown-outcome state: it lists those as unsettled.

## 1. Run the Command

```bash
yarn workspace @tooling/agents reconcile-reviews --pull-request 12 --pull-request 15
```

`--pull-request <number>` is repeatable and names each pull request to reconcile. With none named,
the command reconciles every pull request that has a local ledger. Three more options narrow or
redirect the run:

- **`--repository <owner/name>`** overrides the repository the checkout's `origin` remote names.
- **`--stale-after <hours>`** chooses the ledgers not reconciled for that long, oldest first.
- **`--limit <n>`** caps how many of those ledgers the run takes.

`--stale-after` and `--limit` are refused beside `--pull-request`, because a named pull request is
reconciled whatever its age. A pull request whose head is not fetched locally still reconciles, and
its result says the head was not compared.

## 2. Read the Report

The command prints a JSON array with one result per pull request. Each result carries an `outcome`,
and `failed` is the only outcome that exits 1:

| Outcome       | Meaning                                                   | What to do                                              |
| ------------- | --------------------------------------------------------- | ------------------------------------------------------- |
| `reconciled`  | The ledger is level with GitHub                           | Read the unsettled writes and tell the developer        |
| `absent`      | No ledger exists, and none was created                    | Nothing; a review round creates the ledger              |
| `quarantined` | The ledger is corrupt, and no GitHub read was made        | Report the quarantine path to the developer             |
| `read-only`   | The ledger has a newer schema version than this checkout  | Update the checkout, then run again                     |
| `busy`        | Another session holds the ledger's lock                   | Run again once that session finishes                    |
| `failed`      | A GitHub read or a save failed                            | Report the error, then run again for that pull request  |
| `skipped`     | The run stopped after two consecutive failed GitHub reads | Run again for the pull requests listed as skipped later |

A `reconciled` result carries the status, the findings, the item moves, the pull request state,
whether the ledger is closed, whether the head was compared, and the writes still unsettled. A
closed or merged pull request has its ledger closed locally. Where a reconciled pull request carries
a duplicate of the account's own write, repair it with `repair-duplicates` before the turn ends, as
section 3 sets out. A `quarantined` result carries the quarantine path, which
`clear-ledger-quarantine` in `/pr-submitting-review` acts on once the developer has checked the pull
request.

## 3. What the Command Never Decides

The command makes the one judgment the ledger can prove from GitHub's state, and leaves every other
to the developer or to another command:

- **A write left in the posting or unknown-outcome state** is listed as unsettled. Only the
  developer's `--confirmed-absent` on `submit-review`, once the pull request shows the earlier post
  did not land, settles one.
- **A pending review** is never deleted, whatever the ledger holds.
- **A missing ledger** is never created. A review round through `/pr-submitting-review` does that.
- **A review** is never posted. A post made outside `submit-review` is only recorded.
- **A duplicate of the account's own write** is never removed or reported. A session finds one
  through the report of `submit-review` and through `repair-duplicates --dry-run`, and repairs it in
  the same turn without asking, through `repair-duplicates` in `/pr-submitting-review`, per
  `.rule-library/workflow/duplicate-posts.md`, and never through a hand-run `gh` call or an MCP
  tool.

Hooks run the command without being asked, under the one id `reconcile-review-ledgers`: after a Bash
or GitHub review-write call that writes a review to a pull request with a ledger, and at session
start for up to 10 ledgers not reconciled for 24 hours. The switch is
`REVIEW_LEDGER_RECONCILE_MODE`, with the values `warn` (the default) and `off`.
