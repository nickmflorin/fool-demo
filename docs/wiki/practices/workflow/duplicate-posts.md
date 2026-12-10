<!-- Rule-sync: 42aa27b0fad5 -->

# Duplicate Posts

A duplicate of the signed-in account's own post on a pull request is reconciled as soon as it is
noticed, through the recorded route, and no question is asked.

## Content

A session posts reviews, inline comments, replies and conversation comments on a pull request, and
any of them can land twice: a post whose outcome was unknown is run again after the first one
landed, a round holds one finding under two keys, or a post from another checkout never reached this
checkout's review ledger. This page argues why such a duplicate is removed at once and without a
question, why only the recorded route removes it, and why some duplicates are rewritten to a pointer
rather than deleted.

### What Belongs Here

This page decides what counts as a duplicate post, when a session reconciles one, the route that
reconciles it, and how a duplicate that cannot be deleted is rewritten to a pointer.

### What Does Not

Four neighboring subjects have pages of their own:

- **Folding the same finding from two reviewers into one item before a review posts**:
  [Code Review](./code-review.md)
- **Which questions go to the developer at all**:
  [Questions to the Developer](./questions-to-the-developer.md)
- **Which route a GitHub read or write takes**: [Tool Selection](./tool-selection.md)
- **Which session may change a pull request**: [PR Session Claims](./pr-session-claims.md)

## What Counts as a Duplicate

A duplicate is a second copy of a post the signed-in account made on the same pull request. The rule
names five kinds, because each is a different object on GitHub with a different repair:

| Kind                 | Two copies are                                       |
| -------------------- | ---------------------------------------------------- |
| Review body row      | One finding listed twice in a review's body          |
| Inline comment       | Two thread-opening comments with one anchor and body |
| Reply                | Two replies with the same body in one thread         |
| Conversation comment | Two conversation comments with the same body         |
| Review               | One review submitted twice                           |

Only the signed-in account's own posts are compared. Two reviewers raising the same point is
agreement, and folding a teammate's finding into a review is a decision about content that
[Code Review](./code-review.md) owns, so another account's post is never removed under this rule. A
command comment such as `/reviewing` is excluded too, as a conversation comment or as a reply:
posting it again is how the command is run again, so a second copy is the intended effect rather
than a mistake.

Two of the account's own posts with the same body are still not enough to call one a repeat, so the
rule asks for three more things before it treats a pair as a duplicate:

- **The posting route made one of them**: the review ledger claims at least one copy, or at least
  one carries the agent reply marker. Without that, the pair can be the developer writing the same
  words twice by hand, which is theirs to keep.
- **Nobody spoke between them**: no other account's message sits between the two copies. A copy
  posted after someone else answered is a new turn in the conversation, not a repeat of the old one.
- **The kept thread is still open**: an inline pair whose kept thread is resolved is not a
  duplicate, since removing the other copy would leave the finding only on a thread already closed.

Two kinds of post are never candidates at all. A review with an empty body whose comments are all
replies is how a reply is posted through a review, so two of them are two replies, judged as replies
rather than as one review submitted twice. A copy that already holds the pointer a repair writes has
been repaired, and finding it again would rewrite it on every run.

## Reconciling a Duplicate at Once

A duplicate is removed in the turn the session learns of it, whatever produced it, and nobody is
asked first.

### Why the Repair Is Immediate

A duplicate does damage for as long as it stands. A repeated row in a review body counts a finding
twice in the tally a reader takes from it, and a repeated inline comment opens a second thread that
someone has to answer or resolve. A repeated reply reads as a session that lost track of what it
said. Each copy also notifies the author and every reviewer again. A duplicate left for later
accumulates beside the next round's posts, where it is harder to tell which copy the ledger tracks.

### Why the Cause Does Not Matter

The repair is the same whichever post made the duplicate: the session's own retry, a second push of
the same submission, an earlier session or another checkout. Asking who caused it before acting
would only delay a repair whose shape does not depend on the answer. A session that posts twice by
accident therefore fixes it by default, because the mistake is its own and the fix is fully
determined.

### Why No Question Is Asked

[Questions to the Developer](./questions-to-the-developer.md) asks before an action that deletes
data. Removing a duplicate, or rewriting it to a pointer, deletes no content: the kept copy carries
every word the repeated one did, so nothing the developer could want back is lost. A question would
cost a turn and return the only answer it admits, which is the kind of question that page rules out.
A question put in a dialog would also sit on the timeout, and a duplicate is not a decision worth
handing to a timer.

```text
Disallowed: the repair is put to the developer, and the duplicate stands until they answer.
  "The submitted body lists four findings twice. Do you want me to edit the review body?"

Correct: the repair is made, and the reply names what was removed and what was kept.
  "submit-review found four findings listed twice in the posted body. It removed the second rows
   and kept the rows the review ledger names."
```

The reply still names every removal, the copy kept and the command that made it, so the developer
learns of the repair after the fact and can check it on the pull request.

## Repairing Through the Recorded Route

The recorded route is the one path the tooling's own posts take, and it records each write in the
review ledger. Duplicates are repaired on that route for the same reason posts are made on it: the
ledger has to stay true to what the pull request holds.

### The Two Commands

`submit-review` prevents and repairs in one run. Before it posts, it folds a finding its round holds
under two keys, so the body is rendered without the repeat. After the post it reads the review back,
and a duplicate that still landed is repaired before the run ends. Its report lists both, under
`foldedDuplicates` and `duplicates`, and the session names every entry, because a repair the
developer never hears about is a change on their pull request with no explanation.

Every duplicate noticed any other way goes to `repair-duplicates`, which sweeps the whole pull
request:

```bash
yarn workspace @tooling/agents repair-duplicates --pull-request <number>
```

The command finds every kind the rule names in one run, repairs each one it can, and reports the
rest. With `--dry-run` it prints what it would do and writes nothing, for a session that wants to
see the repair before it runs.

### Which Copy Is Kept

The command keeps the copy the review ledger names, and the earlier copy where the ledger names both
or neither. The ledger's copy wins because the posting route re-posts a recorded reply whose
recorded comment has gone: deleting the ledger's copy would bring it back on the next run, beside
the copy that was kept. Where the ledger cannot decide, the earlier copy keeps its place in the
thread and the time the reader first saw it.

A review body is edited rather than replaced. The edit drops each repeated row, and its id from the
lead lists, and leaves every other byte as it was posted.

### Why a Hand-Run Write Is Ruled Out

A deletion through `gh api` or an MCP tool changes the pull request without the ledger knowing, and
it can take the copy the ledger names, which the posting route then posts again. A hand edit of a
review body can also drop a row the ledger tracks, which the command's edit is built not to do. The
review-write gate refuses a hand-run edit the ledger has not recorded, and refuses every hand-run
REST delete of a pull request comment, naming `repair-duplicates` as the route to take.
[Tool Selection](./tool-selection.md) treats either refusal as a decision, so a session never routes
around it.

```text
Disallowed: the repeated reply is deleted by hand, and the ledger still names it.
  gh api -X DELETE repos/<owner>/<repo>/pulls/comments/<comment id>

Correct: the command deletes the repeated reply through the recorded route.
  yarn workspace @tooling/agents repair-duplicates --pull-request <number>
```

The command changes only the signed-in account's own posts, so it never reaches a teammate's words,
however alike they are.

## Duplicates Rewritten to a Pointer

The command deletes a duplicate only where the deletion loses nothing and breaks nothing. Two cases
fail that test:

- **A repeated submitted review**: GitHub offers no way to delete a submitted review
- **A repeated comment that a later message follows in its thread**: deleting it would leave the
  later message answering a comment that is gone

The command rewrites each of these to a one-line pointer at the kept copy,
`Duplicate of <link>; see that copy.`, through the same recorded edits the route makes elsewhere: a
review's body through the review route's body replace, and a comment through the recorded comment
edit. The pointer removes the repeated words, as a deletion would, while the review or the thread
keeps its place on the pull request. A copy that already holds the pointer is never detected again,
so a second run of the command leaves it alone.

Reporting these instead would put a question to the developer whose answer is already fixed, since
the only repair that loses nothing is to empty the repeat and point at the original. Only a repair
or a rewrite that fails still reaches the developer, with the kind, both copies, the copy kept and
the error the command printed. The command exits 1 on such a failure, and the rest of the pull
request's duplicates are still repaired in the same turn, so one that needs a person never holds
back the ones that do not.

## Alternatives Rejected

Three other approaches were weighed and rejected:

- **Ask before every repair**: each question costs a turn and returns the one answer a duplicate
  admits, and the duplicate stands for as long as the question waits.
- **Leave duplicates for a later cleanup**: every reader of the pull request meets the repeats in
  the meantime, and a later session has to work out which copy the ledger tracks.
- **Let the session repair by hand with `gh api`**: the ledger drifts from the pull request, and the
  next reconcile acts on that drift.
