# The `pr-reconciling-reviews` Skill

`pr-reconciling-reviews` brings a pull request's review ledger level with GitHub without starting a
review round. It reads the pull request's reviews, comments and threads, applies what they show to
the ledger, and reports one result per pull request. It never posts to GitHub, never creates a
ledger, never deletes a pending review and never settles a write whose outcome is unknown. The
procedure a session follows is `.claude/skills/pr-reconciling-reviews/SKILL.md`.

## What a Run Covers

The `reconcile-reviews` command takes the pull requests named with a repeatable
`--pull-request <number>`, or every pull request with a local ledger where none is named. The
options are these:

- **`--pull-request <number>`**: a pull request to reconcile, repeatable
- **`--repository <owner/name>`**: the repository, in place of the one the checkout's `origin` names
- **`--stale-after <hours>`**: the ledgers not reconciled for that long, oldest first
- **`--limit <n>`**: how many of those ledgers the run takes

`--stale-after` and `--limit` choose ledgers, so a run refuses them beside `--pull-request`. A pull
request whose head is not fetched locally still reconciles, and its result says the head was not
compared. A pull request that GitHub reports as closed or merged has its ledger closed locally.

## The Outcomes of a Run

The command prints a JSON array with one result per pull request, each carrying an `outcome`. Only
`failed` exits 1:

| Outcome       | Meaning                                                                          |
| ------------- | -------------------------------------------------------------------------------- |
| `reconciled`  | The ledger is level; the result carries the fields listed after this table       |
| `absent`      | No ledger exists, and none is created                                            |
| `quarantined` | The ledger was moved aside as corrupt; the result carries the quarantine path    |
| `read-only`   | The ledger has a newer schema version than the checkout reads                    |
| `busy`        | Another session holds the ledger's lock                                          |
| `failed`      | A GitHub read or a save failed                                                   |
| `skipped`     | The run stopped after two consecutive failed GitHub reads, so this one never ran |

A `reconciled` result carries the status, the findings, the item moves, the pull request state,
whether the ledger is closed, whether the head was compared, and the writes still unsettled. A
`quarantined` result makes no GitHub read.

## The Automatic Triggers

Two hooks run the command without being asked, both under the id `reconcile-review-ledgers`. After a
Bash call or a GitHub review-write tool call that writes a review to a pull request that has a
ledger, such as a post made outside `submit-review` while the review-write gate is off or warning, a
detached worker reconciles that pull request. At session start, a detached worker reconciles up to
10 ledgers not reconciled for 24 hours. Neither hook blocks, posts or waits on GitHub itself.

`REVIEW_LEDGER_RECONCILE_MODE` switches both, with the values `warn`, the default, and `off`. Every
hook's switch is listed in `docs/wiki/reference/ai/settings/hooks/overrides.md`.

## What a Pass Never Decides

A pass lists a write left in the posting or unknown-outcome state as unsettled and settles none.
Only the developer's `--confirmed-absent` on `submit-review`, given once the pull request shows the
earlier post did not land, settles one. A pass also never creates a ledger, never deletes a pending
review and never posts.
