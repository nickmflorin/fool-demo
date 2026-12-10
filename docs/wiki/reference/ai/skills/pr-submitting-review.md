# The `pr-submitting-review` Skill

`pr-submitting-review` puts the findings a review formed on a pull request: it reconciles the pull
request's review ledger with GitHub, reads the review state, and creates, holds or submits one
review through the recorded posting route, and it removes a duplicate of the signed-in account's own
write on a pull request. It never forms findings, never posts a reply or a conversation comment, and
never submits a review the state machine refuses. The procedure a session follows is
`.claude/skills/pr-submitting-review/SKILL.md`.

## The Pieces of the Skill

The flow crosses the tooling workspaces, and each one owns the part of it that matches its role:

| Workspace           | What it owns in this flow                                                                                                                             |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@tooling/agents`   | The skill's `submit-review`, `clear-ledger-quarantine` and `repair-duplicates` commands, under `tooling/agents/src/skills/`                           |
| `@tooling/github`   | The client calls to git and GitHub, and the flow that reads the pull request, plans the round and posts it, under `tooling/github/src/`               |
| `@tooling/monorepo` | The review ledger, the feedback inventory and the renderer of a review's body and inline comments, under `tooling/monorepo/src/model/github/reviews/` |

## How a Run Decides

A run reads GitHub once, reconciles the ledger with it, and then asks the state machine what the
round may do. The report's `findings` names what the ledger reconcile found, before the run planned
its step and again after a post. The machine reads five facts: the viewer's latest verdict review,
the viewer's pending review, whether the diff's patch id changed, whether the author is ready, and
the tier of the new findings. A rebase leaves the patch id equal, so it starts no round, and a
changed diff reviews only the files whose patch ids changed.

The plan the machine returns is one of these actions:

| Action                                          | What the run does                                                   |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| First round, re-review round, extend pending    | Starts or extends a round, renders it and posts it by the post mode |
| Request changes, supersede approval, supplement | Posts the blocking finding as `REQUEST_CHANGES`, or as confirmed    |
| Withhold, ledger only                           | Stores the items in the ledger with the reason and posts nothing    |
| Ask, approve or ask                             | Reports the question, and posts only with `--confirmed-event`       |
| Refuse                                          | Posts nothing and reports why                                       |
| Route to an issue or a reply                    | Posts no review on a merged or closed pull request                  |

## Comment Anchors

Before it plans a post, every submission run re-anchors to the current head each drafted or withheld
item, and each item on a pending review, in any round, whose right-side anchor was taken at an
earlier head and is not outdated. An item whose line or file can no longer be found is marked
outdated. A diff from an item's earlier head that cannot be read fails the run, whether or not the
push was a rebase.

A new inline comment is posted only on a line that the pull request's diff holds at its head. A
finding whose stored anchor is outdated or outside the diff is listed in the review body instead,
and the report's `unplacedItems` names it.

### The Commit an Anchor Records

A line number means something only at one commit, so each anchor records its own:

| Anchor                                            | Commit it records                            |
| ------------------------------------------------- | -------------------------------------------- |
| A finding the run adds                            | The pull request's head                      |
| A comment read from GitHub                        | The commit the comment was written on        |
| A stored anchor that predates the recorded commit | The reviewed head of the round that added it |

A stored anchor that predates the recorded commit is marked outdated where the ledger cannot prove
that head: a person's comment, an item added after its round saw the head move, or an item held by a
round that was rebased. A comment that is still pending on GitHub takes its anchor back from GitHub
when the ledger is reconciled.

## The Quarantine Marker on a Ledger

A corrupt ledger file is moved aside, and the ledger that replaces it carries a quarantine marker. A
review write that the new ledger records nothing of is refused until the caller confirms it is
absent from GitHub. Once the developer has checked on the pull request what is already posted, the
`clear-ledger-quarantine` command removes the marker. It keeps the writes recorded since the
quarantine and leaves the corrupt file where it was moved. Where the command's own read is what
finds the file corrupt, it keeps the marker and fails, since the developer's check came before that
corruption was known.

## The Order of a Post

A post is recorded around the call so that a crash is found on the next run:

1. **Fold the round's repeated items.** A pending item that repeats an earlier item of the round as
   the same feedback item is dropped before the answered check runs and the body is rendered, the
   earlier key is kept, and the report's `foldedDuplicates` lists the dropped keys.
2. **Write the answered check's result.** The count of active items with no reply goes into the
   round's composition, and what it does to the post depends on whose pull request it is:
   - **On another author's pull request**, a round with an unanswered item posts nothing, whether it
     is a first round or a later one.
   - **On the viewer's own pull request**, a submitted round posts, and so does a pending post over
     a pending review already standing, each listing the items still owed a reply in the report's
     `unanswered` field. A post that would create a pending review is refused over them, because
     GitHub refuses a thread reply while the viewer's pending review stands.
   - **A review body by which Copilot only reports that it could not review** is never an active
     item.
3. **Write the items' `posting` state with the payload hash.** The route derives the hash through
   the review-write gate's own recognizer, so the gate and the route agree on what was posted.
4. **Make the call.** Up to `PacedReviewCommentThreshold` inline comments, the route sends one REST
   request with the stored body. Past it, it creates a pending review with the first comment, adds
   each further comment as a thread a pause apart, submits the review where it has an event, and
   deletes the pending review where a step fails.
5. **Record the outcome.** A submitted review closes its items as posted, a failure returns them to
   drafts, and an outcome nobody knows leaves them in `posting` until a run checks GitHub. A finding
   that a pending review carries only in its body stays in `posting` while that review stands, and
   returns to drafts at the first run that finds the review gone.
6. **Read GitHub again, repair the review's duplicates and reconcile.** The duplicates the posted
   review left are repaired as [Repairing a Duplicate Post](#repairing-a-duplicate-post) describes,
   GitHub is read once more where one was repaired, and the report's `duplicates` field lists what
   was repaired and what is reported: a failed repair, or a duplicate elsewhere whose kept copy is
   the posted review or one of its comments. The comments the call created are then adopted by
   content hash and anchor, so none is mistaken for a note the developer wrote by hand.

Where that second read fails after a repair, the error carries the repaired report, and
`submit-review` prints it on stderr as
`submit-review: duplicates repaired before the failure: <JSON>`.

## A Finding a Run Offers Again

A run can store its findings in the round and then stop without submitting them, as a refusal for
unanswered items does. A later run that offers a finding the round already holds, equal in every
field, adds no second copy. A field left unset and a field set to undefined count as equal, and the
order of the sources does not matter. A finding whose wording or any other field has changed is
added as a new item, and so is a finding whose stored copy is in `posting`, since its write may
never have reached GitHub.

A finding already adopted from a comment posted outside the recorded route, into the round or into a
round folded into it, is not added again. A run whose findings are all adopted still submits, with a
body that names the findings already on the pull request.

## Repairing a Duplicate Post

A duplicate is a second copy of a write the signed-in account already made on the same pull request.
`submit-review` repairs the ones the review it posted left, and the `repair-duplicates` command
repairs every one on a pull request, for a duplicate noticed any other way:

```bash
yarn workspace @tooling/agents repair-duplicates --pull-request 12 --dry-run
```

Only the account's own writes are compared, by exact body and by ledger item, and neither a command
comment nor a pointer an earlier repair left is ever a duplicate. Two comments, replies or
conversation comments pair only where the ledger claims one of them or one carries the agent-reply
marker, and no other author's message falls between them, and two inline comments in a resolved
thread never pair. The copy repaired is the one no ledger write records, or the later one where the
ledger records both or neither.

Each kind takes one repair, through the recorded posting route. The table of the kinds, with what
each pairs and how each is repaired, is in the skill's section
[Repair a Duplicate Post](../../../../../.claude/skills/pr-submitting-review/SKILL.md), so that a
new kind is added in one table. A body edit and a pointer rewrite record their write in the ledger,
a deleted inline comment or reply closes the items that claimed it, and a deleted conversation
comment records nothing.

A pointer is the one line `Duplicate of <link>; see that copy.`, whose link opens the copy kept, and
every line the command prints ends with that kept copy. A body edit is refused where the review is
not the account's own or its body changed on GitHub after this tooling posted it, and the refusal is
reported as a failed repair rather than overwriting that change. The command exits 1 where a read, a
repair or a rewrite failed, 2 for a usage error, and 0 otherwise. The review-write gate refuses a
hand-run REST delete of a pull request comment and names this command, and the claim gate refuses
the command, its `--dry-run` included, to a session that does not own the pull request.
