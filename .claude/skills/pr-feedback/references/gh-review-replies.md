<!-- cspell:ignore PRRT -->

# Replying to and Resolving Review Threads

Reading a pull request's feedback is the `collect-feedback` script of `pr-addressing`, and what the
thread metadata means is section 0 of
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`; this file repeats neither.
What it adds is the author's calls: the reply that answers a thread, the conversation comment that
answers a review summary or a pull request comment, the edit of a comment already posted, and the
resolve that closes an automated reviewer's thread.

## The Route Each Call Takes

The reply, the comment and the edit go through the `pr-feedback` posting route, never through
`mcp__github__add_reply_to_pull_request_comment`, `add_issue_comment`, `update_issue_comment` or
`pull_request_review_write`, which the session does not have. The route records each write in the
pull request's review ledger before the call and its outcome after it, so a second attempt at the
same write is refused rather than posted twice. The resolve is not a post, and it goes through a
`gh api graphql` mutation that the review-write gate classifies as maintenance, per
`docs/wiki/practices/workflow/tool-selection.md`.

## The Ids a Write Takes

Every write is posted against an id, and a read returns three kinds, which are not interchangeable:

| Id                                                                    | Looks like   | Taken by                                      |
| --------------------------------------------------------------------- | ------------ | --------------------------------------------- |
| A thread's node id, the `id` of a `thread` item in `collect-feedback` | `PRRT_kwDO…` | A resolve or an unresolve                     |
| A review comment's numeric id, the number in a `#discussion_r…` link  | `2214370011` | `pr-feedback reply`, and `edit --kind review` |
| A conversation comment's numeric id, the number in `#issuecomment-…`  | `5751636066` | `pr-feedback edit --kind issue`               |

Passing one where another belongs fails rather than doing the wrong thing. The ids of a
`review-body` and a `conversation-comment` item carry a `review:` or `comment:` prefix, which is
stripped before the number is passed to `--comment`. An id that fell back to a node id, as in
`comment:IC_kwDO…`, carries no numeric id, so the route cannot take it.

### The Numeric Id Behind a Thread Item

A reply needs the numeric id of the thread's first comment. `collect-feedback` prints it beside the
thread's node id as `reply-to=<id>`, and carries it as `replyCommentId` on the thread item of its
JSON output. A thread whose first comment has no numeric id prints no `reply-to=`, and such a thread
is named in the report rather than answered by another route.

## Reply to a Thread

A reply is posted against the thread's **first** comment, by that comment's numeric id:

```bash
yarn workspace @tooling/agents pr-feedback reply --pull-request <n> --comment <first comment id> --body-file -
```

Several threads are answered in one call with `reply-batch`, whose file is a JSON array of one
`{ "commentId": <first comment id>, "body": "<reply>" }` per thread:

```bash
yarn workspace @tooling/agents pr-feedback reply-batch --pull-request <n> --batch-file replies.json
```

Each entry posts through the same recorded route as a single reply, in the file's order. The batch
stops at the first refusal or failure, prints the line of each reply that landed, and names the
entry that stopped it, so only the entries from that one on are sent again once the refusal is read.

This publishes immediately. There is no pending state for a reply, which is why the skill's approval
gate sits before this call rather than after it.

Write the body as one line per paragraph. `docs/wiki/practices/workflow/pr-descriptions.md` makes a
hard wrap a rendering defect in anything GitHub renders, and a reply is rendered exactly as a
description is. `--body-file -` reads the body from standard input, which keeps a multi-line body
out of the shell's quoting.

## Comment on the Conversation

A review summary body has no thread to reply on, and neither does a pull request comment, so each is
answered with a conversation comment:

```bash
yarn workspace @tooling/agents pr-feedback comment --pull-request <n> --body-file -
```

A pending review does not block a conversation comment, so one may go out while the author's own
pending review still stands.

## Edit a Posted Comment

An edit changes the body of one comment already posted. `--kind` says which numbering the id belongs
to, since review comments and conversation comments are numbered separately:

```bash
yarn workspace @tooling/agents pr-feedback edit --pull-request <n> --comment <review comment id> --kind review --body-file -
yarn workspace @tooling/agents pr-feedback edit --pull-request <n> --comment <conversation comment id> --kind issue --body-file -
```

What each refusal of the route means, the already-posted write and the unknown outcome that only
`--confirmed-absent` retries included, is section 2 of `.claude/skills/pr-feedback/SKILL.md`.

## Resolve an Automated Reviewer's Thread

Only for a thread an automated reviewer opened (Copilot, or another bot or agent) that this pass
actually addressed, and only after the reply that says how. A human reviewer's thread is never
resolved by the author, fixed or not:

```bash
gh api graphql -f id=<thread node id> -f query='mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { isResolved } } }'
```

The inverse, for a thread resolved in error:

```bash
gh api graphql -f id=<thread node id> -f query='mutation($id: ID!) { unresolveReviewThread(input: {threadId: $id}) { thread { isResolved } } }'
```

Both are idempotent: resolving an already-resolved thread changes nothing rather than failing.

Resolving a human reviewer's thread is that reviewer's judgment that the reply answers the point,
and an author who resolves it has made the judgment for them, so the author's side ends at the
reply. An automated reviewer never comes back to judge, which is why its addressed threads are the
author's to close. A declined thread stays open either way, so the decline can still be argued with.

## The Commit a Reply Names

The reply names the commit that carries the change, which is the short SHA after the push rather
than before it: a rebase or an amend between the two makes the earlier SHA name nothing. Git is the
local checkout's, not the server's, so this stays a git command:

```bash
git rev-parse --short HEAD
```

Push first, read the SHA, then reply.
