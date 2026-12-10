---
name: pr-submitting-review
description: >-
  Reconcile a pull request's review ledger with GitHub, read the review state, and create, hold or
  submit one review through the recorded posting route, always with the stored review body, folding
  and repairing the duplicates that review would carry. Its `repair-duplicates` command repairs any
  other duplicate of the account's own write on a pull request, as soon as one is noticed. Use when
  a review skill or the developer says "submit the review", "post the review", "hold the review
  pending", "post this review as pending", "repair the duplicates", or invokes
  /pr-submitting-review. It never forms or renders findings, never posts a reply or a conversation
  comment (that is /pr-feedback), and never submits a review on another author's draft pull request
  unless the developer passes `--force`, or with an event the state machine refuses.
argument-hint: >-
  --pull-request <number> [--post <submit|pending|none>] [--event <event>] [--confirmed-event
  <event>]
---

# Submitting a Review

The `submit-review` command takes the findings a review formed and puts them on a pull request the
way the review ledger allows. It reads GitHub once, reconciles the pull request's ledger with it,
reads the review state, decides whether a round may start and what it may post, and posts through
the same recorded route as `pr-feedback`, so the review-write gate can tell a review the pipeline
posted from any other. The command never writes a finding, never renders a body, and never answers a
thread: replies go through `pr-feedback`.

## 1. Run the Command

```bash
yarn workspace @tooling/agents submit-review --pull-request 12 --mode peer --selection-file selection.json --items-file items.json
```

Run the command with the Bash tool's `run_in_background` where the review carries more inline
comments than `PacedReviewCommentThreshold`. Such a review posts a comment at a time with a pause
between comments, so it can outlive the foreground default of 120s, and a run killed partway leaves
a partial pending review on GitHub.

The caller hands the command the findings as `--items-file`, either a JSON list of typed feedback
items or an object `{ items, lead }` that adds a direction-setting lead section, and the command
renders the review body and each inline comment from them. It stores the lead with the round and
posts it at the top of the review body, followed by "Moot if adopted" and "Hold either way" lines of
item ids, and it ends the inline comment of each item marked `moot-if-adopted` with "Moot if the
lead ask is adopted." An item whose optional `questionable` field is set, to one line saying why the
review doubts it, renders a `**Questionable:** <reason>` line directly under its badge line, and on
its row where it posts in the review body.

`--mode <draft|peer|self>` is required, because the ledger records the kind of round. So is
`--selection-file`, because the ledger records the rules it was selected against and the file names
them. A review whose rules check was off passes the file `write-review-selection --none` wrote: the
ledger then records a selection of zero loaded rules. Never pass an approval or a request for
changes the developer did not name and the findings did not derive. Four choices are the caller's to
name:

- **`--post <submit|pending|none>` chooses the outcome.** It defaults to `pending` on a draft pull
  request and to `submit` on an open one, and `none` stores the review in the ledger and posts
  nothing.
- **`--event <APPROVE|REQUEST_CHANGES|COMMENT>` names the review event.** Without it, the event the
  findings derive is used, and on the developer's own pull request that event is `COMMENT`. A named
  event is never replaced: where it disagrees with the event the state machine plans, the command
  refuses the run, and the session asks the developer whether to approve anyway, request changes
  instead or post nothing.
- **`--confirmed-event <APPROVE|REQUEST_CHANGES|COMMENT>` carries the developer's answer to an
  ask.** The section on confirming an event, below the list, sets when the command accepts it.
- **`--force` overrides the author's readiness**: it starts a re-review round over a moved head, and
  over an unmoved one it posts a request-changes round for fix and nit findings in place of the
  withhold. On another author's draft it also lifts two refusals: a later round where the viewer's
  verdict already stands, and `--post submit`, which submits the named or derived event. It never
  skips the replies the **Check for unanswered items** step of section 3 asks for, and lifts no
  other refusal.

`--repository <owner>/<name>` overrides the repository the checkout's `origin` remote names. A run
with no `--items-file` still reconciles the ledger and publishes the items an earlier session left
unposted.

### Confirming an Event After an Ask

The session asks the developer for an event in two cases: the command refuses a named event that
disagrees with the plan, or it reports the outcome `ask` on an `ask` or `approve-or-ask` plan. Where
the answer is an approval or a request for changes, run the command again with it as
`--confirmed-event`, without `--event`. The command submits that event over the one the plan
derives, an approval over a planned `REQUEST_CHANGES` included, and only `--confirmed-event` gets an
`ask` or `approve-or-ask` plan posted. Where the answer is to post nothing, do not run the command
again.

The flag lifts no other limit:

- **Usage error**: `--confirmed-event` beside `--event`, or beside `--post none` or `--post pending`
- **Refusal**: a post mode that defaults to `pending`, an `APPROVE` or `REQUEST_CHANGES` on the
  developer's own pull request, a `COMMENT` on another author's, or a submit on another author's
  draft

## 2. Read the Report

The command prints one JSON report. It exits 0 for every outcome that leaves the pull request in a
known state, 1 for a refusal or a failure, and 2 for a usage error. The `outcome` names what
happened:

| Outcome       | Meaning                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------- |
| `posted`      | The review was submitted with the event the report names                                                             |
| `pending`     | The review stands pending on GitHub, visible to its author alone                                                     |
| `ledger-only` | The items are stored in the ledger and nothing was posted                                                            |
| `withheld`    | The state machine withheld the items, and the report names the reason                                                |
| `rebased`     | A rebase, so no round started; `anchors` lists every round's re-anchored items under `holds`, `moved` and `outdated` |
| `empty-diff`  | The pull request changes nothing, so no round started                                                                |
| `ask`         | Needs the developer's answer, which a rerun takes as `--confirmed-event`                                             |
| `routed`      | The pull request is merged or closed, so its items go to an issue or a reply                                         |
| `refused`     | The command refused the run, and the report names the reason                                                         |

A submitted review's report states the event it carried, and the reply to the developer names it.
Withheld items are formed findings that did not post, so the reply names each one by `file:line` and
claim, and the review skill that called the command puts them to the developer before it runs, per
_A Review Posts Every Finding It Formed_ in `.rule-library/workflow/code-review.md`. A run can also
end with the review posted but not recorded in the ledger, where the re-read or the save after the
post failed. That report names the review's id, and the review is never posted again. Where the run
repaired duplicates before that failure, it also prints them on stderr as
`submit-review: duplicates repaired before the failure: <JSON>`, in the shape of the `duplicates`
field below, and the reply relays them as it relays that field.

The report also carries these fields:

- **`findings`**: what the ledger reconcile found, before the plan and then after a post, such as a
  comment missing from GitHub or a moved head. Name every one of them in the reply.
- **`quarantinedPath`**: the path a corrupt ledger was moved to, or `null`
- **`unplacedItems`**: the keys of the stored items whose anchor the pull request's diff does not
  hold at its head. A post carries each such finding in the review body or leaves it pending, and
  never as a new line comment. Name every one of them in the reply.
- **`unanswered`**: the ids of the unresolved items addressed to the viewer that have no reply,
  where each unanswered row of a review's Other feedback table is listed by its own row id. On the
  viewer's own pull request, a submitted review and a pending post over a review already standing
  carry them, and each still needs a reply through `pr-feedback`. On another author's pull request,
  and on a post that would create a pending review on the viewer's own, they are the items a refusal
  lists.
- **`foldedDuplicates`**: the keys of the pending items the run dropped before the post, because
  each repeated another item of the round. Name every one of them in the reply.
- **`duplicates`**: what the read-back of the posted review found, as `repaired` and `reported`,
  each entry ending with the copy kept. Name every `repaired` entry in the reply, and put each
  `reported` entry to the developer with the facts it names: the kind, the id and the reason.
  - **`repaired`**: each repeated body row the run removed, each repeated inline comment of the
    review it wrote that the run deleted or rewrote to a pointer, and the review itself where the
    run rewrote it to a pointer because it repeats an earlier submitted review. The run never
    repairs a reply or a conversation comment.
  - **`reported`**: each repair that failed, with the reason, and each duplicate elsewhere on the
    pull request whose kept copy is the posted review or one of its comments, which the read-back
    leaves for `repair-duplicates`.

## 3. What the Command Decides

The command applies the judgment the review-write gate cannot make, in this order:

1. **Reconcile the ledger.** The command settles what the ledger holds against GitHub:
   - A comment that copies a drafted finding by text and line is adopted as that finding, even where
     an earlier reconcile stored it as the author's own.
   - Any other comment the ledger lacks is stored as the author's own (origin `human`), and a
     comment gone from GitHub is dropped.
   - An item an earlier session saved and never posted joins the round as a finding already formed.
   - A run that offers a finding the round already holds, equal in every field, adds no second copy.
2. **Read the state.** The viewer's latest verdict review, the viewer's pending review, whether the
   pull request diff's patch id changed, whether the author is ready and the tier of the findings
   select one row of the review state machine's action table. The viewer's verdict shapes that row:
   - **A standing approval** meets a `blocking` finding with `REQUEST_CHANGES`, a `fix` finding with
     a question, nits alone with a review that posts them and approves again, and no finding by
     posting nothing.
   - **A dismissed verdict** reads as stale, so the review runs again once the author is ready or
     `--force` is passed.
3. **Decide whether a round starts.** An equal whole-diff patch id means a rebase, so no round
   starts. A changed diff reviews only the files whose patch ids changed, and an empty diff starts
   no round.
4. **Re-anchor the items.** Before it plans a post, every submission run re-anchors to the current
   head each drafted or withheld item, and each item on a pending review, in any round, whose
   right-side anchor was taken at an earlier head and is not outdated.
   - **An item whose line or file can no longer be found** is marked outdated.
   - **A finding whose anchor is outdated or outside the pull request's diff** posts as a file-level
     thread where its file is changed, and as a row of the review body's Other feedback table where
     the pull request does not change its file.
   - **A diff from an item's earlier head that cannot be read** fails the run, whether or not the
     push was a rebase.
5. **Fold the round's repeated items.** Before it checks for unanswered items and renders the body,
   the command drops each pending item of the round that repeats an earlier one as the same feedback
   item, keeps the earlier key, and lists the dropped keys under `foldedDuplicates`. It refuses
   nothing and asks nothing.
6. **Check for unanswered items.** What an unresolved item addressed to the viewer with no reply
   does depends on whose pull request it is:
   - **On another author's pull request** every round, a first round included, refuses to post, and
     the refusal lists the items to answer through `pr-feedback` before the command runs again. Only
     a thread holding a message of the viewer's is addressed to them there.
   - **On the viewer's own pull request**, where every thread, review summary body and conversation
     comment is addressed to them, a submitted review posts anyway. The report's `unanswered` field
     lists those items, which still need replies.
   - **A post that would create a pending review on the viewer's own pull request** is refused as on
     another author's, because GitHub refuses a thread reply while the viewer's pending review
     stands. Where such a review already stands there, the pending post goes ahead and lists the
     items, since refusing it would reopen no reply.
7. **Post.** The command writes each item's `posting` state with the payload hash before the call,
   records the outcome after it, and passes the stored body on every create and submit, because
   GitHub drops a pending review's body when the review is submitted without one. A round with no
   finding renders a one-line body saying the review found nothing to raise, so a review of no
   findings posts, or stands pending on a draft, like any other.
8. **Repair the posted review's duplicates.** On the read of GitHub it makes after the post, the
   command finds the duplicates the review it wrote left, repairs them as `repair-duplicates` does
   (section 5), and reads GitHub again before the reconcile where it repaired one. The report's
   `duplicates` field lists what it repaired and what it reports.

Four limits hold in every run:

- **Another author's draft pull request keeps its review pending.** `--post submit` on it is refused
  unless the developer passes `--force`, which submits the named or derived event. The developer's
  own draft is the other exception, where `--post submit` submits the `COMMENT` review and the
  default stays pending.
- **`COMMENT` is never submitted on another author's pull request.** It is the one event allowed on
  the developer's own pull request, where the command derives it and refuses a named `APPROVE` or
  `REQUEST_CHANGES`.
- **A pending review that holds the developer's own notes, a hand-written one with only a body
  included, is never absorbed, submitted, edited or deleted.** What the command does instead follows
  whose pull request it is:
  - On another author's pull request it refuses the run with `human-notes-pending` whatever `--post`
    says. The refusal is the calling session's signal to weave the standing notes into the review
    and delete each immediately before the command runs, by the steps of _Pending Notes on Another
    Author's Pull Request_ in `.rule-library/workflow/code-review/re-review-rounds.md`, and to run
    the command again. The session never leaves the notes standing and never asks whether to delete
    them.
  - On the developer's own pull request it stores the items, reports `ledger-only` with the reason
    `own-notes-stand` and exits 0. The calling session then clears the notes and runs the command
    again: a self-review that addresses by the steps of _The Developer's Pending Notes Are Feedback
    in Self Mode_ in `.rule-library/workflow/code-review/re-review-rounds.md`, and one that does not
    address by weaving the notes in and deleting each, per _A Self-Review That Does Not Address_ in
    the same rule, never stopping or asking over them.
- **A merged or closed pull request gets no review.** The command deletes our pending review,
  returns its items to drafts and withholds them with the reason `merged` or `closed`, as the pull
  request concluded. A pull request closed unmerged and then reopened can start a new review round.

## 4. Handle a Refusal

| Refusal                            | Next step                                                                                                                                                                                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unanswered items                   | Reply to each listed item through `pr-feedback`, then run again. Where your own pending review already stands, see the paragraph below this table                                                                                                       |
| Head moved, author not ready       | Wait for the author, or pass `--force` where the developer asked                                                                                                                                                                                        |
| Dismissed review, author not ready | `dismissed-not-ready`, head unmoved: wait for the author, or pass `--force` where the developer asked                                                                                                                                                   |
| `COMMENT` on a peer's pull request | Name `APPROVE` or `REQUEST_CHANGES`, or let the findings derive one                                                                                                                                                                                     |
| A verdict on your own pull request | Drop `--event`, or name `COMMENT`, the one event GitHub accepts there                                                                                                                                                                                   |
| Named event disagrees with plan    | Ask: approve anyway, request changes or post nothing; rerun a verdict as `--confirmed-event`, no `--event`                                                                                                                                              |
| `--event` where nothing submits    | Drop `--event` or `--confirmed-event`, or pass `--post submit` where submitting is allowed                                                                                                                                                              |
| Submit on another author's draft   | Leave the review pending until the pull request is marked ready, or pass `--force` where the developer asked                                                                                                                                            |
| Empty body                         | Every finding of the round is still in flight from an earlier post: reconcile with `reconcile-reviews`, then run again                                                                                                                                  |
| Human notes pending                | On a peer's, weave the notes into the review and delete each just before the run, then run again. On the developer's own, `own-notes-stand`: clear them (address them, or in a self-review that does not address weave and delete them), then run again |
| Verdict on a draft                 | Wait until the pull request is marked ready for review, or pass `--force` where the developer asked                                                                                                                                                     |
| Outcome unknown                    | Inspect the ledger with `reconcile-reviews` and check the pull request for the earlier post, then pass `--confirmed-absent` if it is not there                                                                                                          |
| Duplicate of an earlier post       | Pass `--confirmed-absent` for a pending review gone from GitHub; a submitted review is never posted again                                                                                                                                               |
| Quarantine marker on the ledger    | Every review write with no recorded state (pending create, new submit, submit of a standing pending review): check the pull request, then pass `--confirmed-absent`                                                                                     |
| GitHub's secondary rate limit      | Nothing was posted, and no earlier pending review was deleted: run it again after the time the message names, never sooner, and never post by hand, which lengthens it                                                                                  |

While your own pending review stands, GitHub refuses a thread reply, and a conversation comment
through `pr-feedback comment` still posts, so send those first. Where a thread reply is still owed,
the way to it follows whose pull request it is:

- **Your own pull request**: ask the developer whether to submit that review. On their yes, run the
  command with `--post submit`, which posts it as a `COMMENT` review over the unanswered items, then
  send the replies.
- **Another author's**: submitting is refused over the same items, so the pending review is cleared
  in these steps:
  1. Where that review holds the developer's notes, weave them into the review and delete each once
     just before the run, by the steps of _Pending Notes on Another Author's Pull Request_, which
     discard the review once no note is left and ask nothing about the deletion.
  2. Where the review still stands after that, holding only comments the ledger claims, ask the
     developer whether to discard it, by the call in `references/gh-pending-reviews.md`.
  3. Once no pending review stands, send the replies and run the command again with the same items
     file, adding `--confirmed-absent` where it refuses the run as a duplicate of an earlier post.

Run the command only where the developer or the calling skill asked for a review, and submit only
with an event the developer named or the findings derived. The GitHub calls the command makes, and
what a pending review needs, are in `references/gh-pending-reviews.md`.

### Clearing the Quarantine Marker

A corrupt ledger leaves a quarantine marker, and every review write with no recorded state is
refused while it stands. Clear it only after the developer has checked on the pull request which
reviews, replies and comments are already posted, and has said so:

```bash
yarn workspace @tooling/agents clear-ledger-quarantine --pull-request 12 --confirmed-on-github
```

The command prints the path the marker named, or `null` where there was none. It keeps the writes
recorded since the quarantine and leaves the corrupt file where it was moved. Where the command's
own read finds the ledger file corrupt, it keeps the marker and fails, naming the path: the
developer checks the pull request again before the command is run a second time. Never pass
`--confirmed-on-github` on your own judgement.

## 5. Repair a Duplicate Post

The `repair-duplicates` command finds the repeated copy of a write the signed-in account made twice
on a pull request, repairs each one it can and reports the rest. A session that notices such a
duplicate any way other than the report of its own `submit-review` run (a read of the pull request,
or a post of its own or an earlier session's) reconciles it in the same turn, without asking, per
`.rule-library/workflow/duplicate-posts.md`. Run it first with `--dry-run`, which prints what it
would do and changes nothing, then without:

```bash
yarn workspace @tooling/agents repair-duplicates --pull-request 12 --dry-run
yarn workspace @tooling/agents repair-duplicates --pull-request 12
```

`--repository <owner>/<name>` overrides the repository the checkout's `origin` remote names. Only
the signed-in account's own writes are compared, and neither a command comment such as `/reviewing`
nor a pointer an earlier repair left is ever a duplicate. Two comments, replies or conversation
comments pair only where the ledger claims one of them or one carries the agent-reply marker, and no
other author's message falls between them; two inline comments in a resolved thread never pair. The
repeated copy is the one no ledger write records, or the later one where the ledger records both or
neither. Each kind of duplicate takes one repair:

| Kind                   | Duplicate                                                      | Repair                                                                                  |
| ---------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `body-row`             | A finding listed twice in one review's body                    | Rewrites the body without the repeated rows and their ids, and closes those items       |
| `inline-comment`       | Two thread-opening comments with the same anchor and body      | Deletes the repeated copy, or rewrites it to a pointer where a message follows it       |
| `reply`                | Two replies with the same body in one thread                   | Deletes the repeated copy, or rewrites it to a pointer where a message follows it       |
| `conversation-comment` | Two conversation comments with the same body                   | Deletes the repeated copy                                                               |
| `review`               | Two submitted reviews with the same body and the same comments | Rewrites the repeated review's body to a pointer, because GitHub deletes no such review |

A pointer is the one line `Duplicate of <link>; see that copy.`, where the link opens the copy kept.
It keeps a repeated copy that cannot be deleted, so the thread or the review around it still reads.

Every repair goes through the recorded route. A body edit records its write in the ledger, and so
does a pointer rewrite, which is a comment edit. A deleted inline comment or reply closes the items
that claimed it, and a deleted conversation comment records nothing. Never repair a duplicate with a
hand-run `gh` call or an MCP tool: the review-write gate refuses a hand-run `gh api -X DELETE` of a
pull request comment and names this command. Before a repair other than the one this command makes
of its own post, run
`yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"`, which
records the ownership and prints the steps and obligations, and proceed.

The command prints one line per repair, or `no duplicates` where it found none, and `--dry-run`
prints the same lines as `would edit review …`, `would delete …` and `would rewrite …`. Each line
ends with the copy kept, as `(kept <id>)`, and a body row's as
`(kept <id>, <ledger-named|earlier>)`, which says whether the ledger named the kept row or it was
the earlier one. The reply relays every line: what was repaired, and which copy was kept. The
session acts on each line by its form:

- **`edited review <id>, removed <items>`, `deleted <kind> <id>` and
  `rewrote <kind> <id> as a pointer`**: name each in the reply. Each removed body row names the
  source that found it, `ledger` or the body's own text (`body`).
- **`failed to edit review …`, `failed to delete …` or `failed to rewrite …`**: the repair was
  refused or failed, and the line names why. Put it to the developer with that reason, and never
  route around it.

The command exits with one of three statuses:

- **0**: every repair succeeded or was only reported
- **1**: the repository could not be resolved, a read of GitHub or the ledger failed, or a repair or
  a rewrite failed
- **2**: a usage error
