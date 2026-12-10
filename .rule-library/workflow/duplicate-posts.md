---
description:
  "A duplicate of the session account's own post on a pull request is reconciled at once, with no
  question and whatever its cause, only through submit-review or repair-duplicates and never a
  hand-run gh write; a repeated review or a followed comment is rewritten to a pointer, and only a
  failed repair goes to the developer with its facts"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/duplicate-posts.md -->

# Duplicate Posts

A duplicate of the signed-in account's own post on a pull request is reconciled as soon as it is
noticed, through the recorded route, and no question is asked.

## What Counts as a Duplicate

- **A duplicate is a second copy of a post the signed-in account made on the same pull request**: a
  finding row repeated in a review's body, two inline comments with the same anchor and body, two
  replies with the same body in one thread, two conversation comments with the same body, or one
  review submitted twice.
- **Two copies are duplicates only where the review ledger claims at least one of them, or at least
  one carries the agent reply marker.**
- **Two copies are duplicates only where no other account's message sits between them.**
- **An inline comment pair whose kept thread is resolved is not a duplicate.**
- **A review with an empty body whose comments are all replies is never a duplicate review.**
- **A copy that already holds the pointer a repair writes is never a duplicate**, so a rewritten
  copy is not found again.
- **A command comment, such as `/reviewing`, is never a duplicate**, a reply included, since it is
  meant to be posted again.
- **Another account's post is never a duplicate under this rule**, however alike the two are.

## A Duplicate Is Reconciled at Once

- **The session reconciles every duplicate in the turn it learns of it**: one it notices on the pull
  request, and one that `submit-review` or `repair-duplicates` reports.
- **The cause never changes this.** A duplicate the session's own post or push made, a second run of
  a post that had already landed, an earlier session's post and a post from another checkout are
  reconciled alike.
- **A session that posts twice by accident fixes it by default**, with no word from the developer.
- **Removing a duplicate, or rewriting it to a pointer, deletes no content, because the kept copy
  carries everything the repeated one did**, so the question
  `.rule-library/workflow/questions-to-the-developer.md` puts before an action that deletes data
  does not reach it.
- **The reply names each duplicate removed, the copy kept and the command that removed it.**
- **Never ask whether to reconcile a duplicate, never end a turn offering to, never defer it and
  never leave it on the pull request.**

```text
Disallowed: the duplicate is put to the developer as a question, and the turn ends on it.
  "The submitted body lists four findings twice. Do you want me to edit the review body?"

Correct: the duplicate is repaired through the recorded route, and the reply names the repair.
  "submit-review found four findings listed twice in the posted body. It removed the second rows
   and kept the rows the review ledger names."
```

## The Repair Goes Through the Recorded Route

- **`submit-review` folds a finding its round holds twice before it posts, reads the review back
  after the post, and repairs what it finds in the same run.** The session names every entry of its
  report's `foldedDuplicates` and `duplicates` (`repaired` and `reported`) in the reply.
- **Any other duplicate is reconciled with the `repair-duplicates` command, run over the whole pull
  request:**

  ```bash
  yarn workspace @tooling/agents repair-duplicates --pull-request <number>
  ```

- **`--dry-run` prints what the command would do and makes no write.**
- **The command keeps the copy the review ledger names, and otherwise the earlier copy.** It edits a
  review's body to drop the repeated rows, deletes a repeated comment, rewrites a repeated review or
  a followed comment to a pointer, and changes only the signed-in account's own posts.
- **The command repairs each duplicate it can and reports the rest.**
- **Never reconcile a duplicate with a hand-run `gh api` write or an MCP tool.** A refusal by the
  review-write gate is a decision, per `.rule-library/workflow/tool-selection.md`, and is never
  routed around.
- **The review-write gate refuses a hand-run REST delete of a pull request comment**, a review
  comment or a conversation comment, in its `comment-delete` class, and names `repair-duplicates`.

```text
Disallowed: the repeated reply is deleted by hand, outside the recorded route.
  gh api -X DELETE repos/<owner>/<repo>/pulls/comments/<comment id>

Correct: the command finds the repeated reply and deletes it through the recorded route.
  yarn workspace @tooling/agents repair-duplicates --pull-request <number>
```

## A Duplicate That Cannot Be Deleted Is Rewritten to a Pointer

The command deletes nothing in two cases, and rewrites the repeated copy instead:

- **A repeated submitted review**, since GitHub deletes no submitted review
- **A repeated comment that a later message follows in its thread**, since deleting it would orphan
  that message

Each rewrite follows the same terms:

- **The rewritten copy holds one line naming the kept copy**: `Duplicate of <link>; see that copy.`
- **A review's body is rewritten through the review route's body replace, and a comment through the
  recorded comment edit.**
- **The command prints `rewrote <kind> <id> as a pointer (kept <id>)` for each rewrite**, and
  `would rewrite ...` under `--dry-run`.
- **Never put a repeated review or a followed comment to the developer as a question, and never
  leave it only reported.** The rewrite is its repair.

A repair or a rewrite that fails is the one duplicate left for the developer:

- **The command prints `failed to ...` for it and exits 1**, as it does on a failed read.
- **The session puts it to the developer with its facts**: its kind, both copies, the copy kept and
  the error the command printed.
- **The session still repairs every other duplicate on the pull request in the same turn.**
