<!-- cspell:ignore PRRC PRRT -->

# Pending Reviews

A review submitted the moment it is created cannot be drafted, so the default posting path is a
**pending** review: created without an `event`, its comments exist on the pull request but are
visible only to the review's author until it is submitted.

Every write in this file goes through `submit-review`, `pr-feedback` or a gated `gh api graphql`
mutation, never a GitHub MCP review-write tool, per
`docs/wiki/practices/workflow/tool-selection.md`. The operations that have no tool on the server's
enabled toolsets stay on `gh`, and each is marked below with the reason rather than left to look
like an oversight.

`owner` and `repo` are parameters on every tool (the owner and the name
`gh repo view --json owner,name` prints for this repository). The head SHA comes from
`pull_request_read` with `method: "get"`, which carries it as `head.sha`.

## 0. Inventory the comments you already left

Step 3.6 of the skill audits the reviewing user's own prior comments. They live in two places, and a
pass that reads only one of them will propose deleting something it cannot see.

```text
mcp__github__get_me                                     the login to filter your own comments by
mcp__github__pull_request_read  method: get_review_comments   the review threads, inline on the diff
mcp__github__pull_request_read  method: get_comments          the conversation tab, not anchored to code
```

The `collect-feedback` script (`yarn workspace @tooling/agents collect-feedback --pull-request <n>`)
reads the same surfaces into one JSON inventory, which is the read the skills use; the two calls
above are the tool underneath it.

### Reading Threads and the Outdated Signal

`get_review_comments` returns threads rather than a flat list: each carries its metadata and its
comments, and each comment carries both current and original line coordinates.

**Omitted current coordinates are the outdated signal.** The tool drops `line` and `start_line` when
the line a comment anchored to no longer exists in the diff, keeping `original_line` and
`original_start_line`. That is the mechanical test for "the code moved under this comment", which
needs no judgment and is more reliable than re-reading the file. Never read the original coordinates
alone as evidence the anchor is live.

A thread carrying more than one comment is a conversation the author took part in. Step 3.6's rule
against silently editing submitted comments applies with particular force there.

### Paginating Threads

Threads paginate with `perPage` and `after`, and the default page holds 30. A pull request carrying
more comes back truncated with nothing reporting the total, so pass `perPage: 100`, then follow each
response's `pageInfo.endCursor` through `after` until its `pageInfo.hasNextPage` is `false`.
`hasNextPage` is the only stopping rule the response offers, because a count is not one: no total
comes back to compare against, and a page of exactly 100 may have another behind it, with nothing in
its size saying which. `page` belongs to the other methods and is ignored here, so raising it
returns the first page again.

## 0a. Detect earlier rounds and score their threads

Step 1d of the skill reads review metadata (never comment bodies, the developer's pending notes
excepted, which section 4's query reads) to decide whether this is a re-review round, and Step 3.6
scores the earlier feedback:

```text
mcp__github__pull_request_read  method: get_reviews
```

Each review carries its author, its state and the commit it reviewed, which is what dates a round.

Thread resolution state comes from `get_review_comments`, which reports whether each thread is
resolved and whether it is outdated. The skill scores against the delta rather than the checkbox: a
resolved thread whose code the delta did not change is resolved-without-change.

**Still `gh`**: the delta between the last reviewed head and the current one. No enabled toolset
exposes the compare endpoint, and `get_files` answers a different question: every file the pull
request changed, rather than the files changed since a given SHA.

```bash
gh api repos/{owner}/{repo}/compare/<last_reviewed_sha>...<head_sha> \
  --jq '{files: [.files[].filename], commits: [.commits[].sha]}'
```

## 1. Check the head, then for an existing pending review

Read the head again before creating or adding anything: `pull_request_read` at `method: get`, with
`head.sha` compared against the head Step 1a pinned. A review runs long enough for the author to
push, and every comment is anchored to the pinned commit's lines, so against a moved head each add
in section 3 fails with "The line number doesn't exist in the pull request diff", which reads as an
anchoring mistake rather than a moved head. The check sits ahead of the pending-review lookup below
because creating a review and adding to an existing one both post comments.

Where the head moved, create and add nothing at the old head, and ask the reviewer nothing. Carry
the review to the new head by _Reconcile a Moved Head Before the Presentation_ in Step 4 of
`.claude/skills/pr-reviewing/SKILL.md`: read the delta, drop the findings it applied, reword the
ones it changed, map every anchor to the new head's lines, review the newly changed hunks, and
create the review with `commitID` set to the new head. The report names the commits that landed and
the findings they touched.

GitHub allows one pending review per user per pull request. Always check before creating:

```text
mcp__github__pull_request_read  method: get_reviews     then take the entry whose state is PENDING
```

Where one exists, add to it (section 3) instead of creating a second, because a second create fails.
Read it in full first: its kept body, from the file section 2 names, and every comment body through
section 4's `reviews(states: PENDING).comments` query, since section 0 cannot see a pending comment.
Weave each change into what stands: correct the statements the branch made false, add a new finding
beside the findings that hold, and replace a body or a comment whole only where nothing in it still
holds. Compare its `commit_id` with the pinned head as well: a pending review left at an older
commit anchors its comments there, so a difference counts as a moved head.

A pending review keeps the commit it was created at, so nothing is added to it at the new head. Save
its body and every comment, map each anchor to the new head's lines, discard it as section 5 sets
out, and create it again at the live head. One that holds the developer's own notes follows
`.rule-library/workflow/code-review/re-review-rounds.md` instead.

## 2. Create a pending review

Omitting an event is what keeps a review pending, and `submit-review --post pending` is the route
that does it. The command creates the review at the pinned head with the stored body, so no session
calls a review-write tool: the GitHub MCP server's `pull_request_review_write`,
`add_comment_to_pending_review` and `add_issue_comment` are excluded from the session by the
`X-MCP-Exclude-Tools` header in `.mcp.json`.

```bash
yarn workspace @tooling/agents submit-review --pull-request <n> --mode <draft|peer|self> --post pending --selection-file <path> --items-file <path>
```

`--selection-file` is always passed, and a review whose rules check was off passes the file
`write-review-selection --none` wrote, which records zero loaded rules.

A pending review the command creates carries no body on GitHub, which reads back empty until it is
submitted, so the command renders the body from the findings, stores it in the pull request's review
ledger and passes it at the submit (section 5). A body the developer typed into their own pending
review is read through section 4's query, and is a note like any comment.

A conversation comment publishes immediately and is visible to the author at once, so it is never
the default path for a summary. It goes through `pr-feedback comment`.

## 3. Add a comment to the pending review

The command sends a review's inline comments on the create, in one request, up to the comment
threshold `PacedReviewCommentThreshold` in `tooling/monorepo/src/config/github.mts`. Above the
threshold it creates the pending review with the first comment and adds each further one with a
GraphQL `addPullRequestReviewThread` call, pausing between calls, because GitHub's secondary rate
limit refuses one request that creates many comments. A finding carries its `path`, `line` and
`side` in the items file.

- `line` is a file line number on the side `side` names: `RIGHT` for added or changed code, `LEFT`
  for deleted code. The line must be part of the diff.
- A comment spanning several lines carries a `startLine` and a `startSide` beside them.
- A comment about a file as a whole takes the subject type `FILE`, and one anchored to code takes
  `LINE`.
- The comment lands on the requester's latest pending review, so sections 1 and 2 run first.

## 4. Update or delete a comment

**Still `gh`**: neither operation has a tool on the enabled toolsets. A duplicate of the account's
own write is never deleted or edited through these calls: the `repair-duplicates` command in section
5 of `SKILL.md` repairs it through the recorded route. The review-write gate refuses a hand-run
delete of a posted comment and names that command, so the update is the one call left here:

```bash
gh api --method PATCH repos/{owner}/{repo}/pulls/comments/<comment_id> -f body='new text'
```

Comment ids come from section 0, and section 0 cannot see a pending comment: REST does not return
one, so a pending review's comments are read and deleted through GraphQL, by node id. The query
returns the pending review's node id and body, and each pending comment's `id` (the `PRRC_…` node id
the mutation takes), `databaseId`, `path`, `line`, `outdated` and `body`. A comment is matched to
the note it carries by its recorded path, line and body, and the review's `id` is the node id
section 5's discard takes:

```bash
gh api graphql -F owner='{owner}' -F repo='{repo}' -F number=<n> -f query='query($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { pullRequest(number: $number) { reviews(states: PENDING, first: 10) { nodes { id body comments(first: 100) { nodes { id databaseId path line outdated body } } } } } } }'
gh api graphql -f id=<comment node id> -f query='mutation($id: ID!) { deletePullRequestReviewComment(input: {id: $id}) { clientMutationId } }'
```

Updating an already-submitted comment is the one case where the change is immediately visible to the
author, and it is allowed when the reviewer asked for that update.

Deleting is the disposal path for a Step 3.6 audit proposal, and the two cases are not equivalent. A
**pending** comment has never been seen: deleting it is a draft edit and costs nothing. A
**submitted** comment may have been read, replied to or acted on, and deleting one erases a turn of
a conversation the author took part in, so it is not the default remedy there. Prefer a follow-up
saying the earlier comment no longer applies, and delete only when the user chooses that after being
told which kind it is. The developer's own pending notes are not audit proposals: they are deleted
with no choice put, in self mode once saved and addressed, and on another author's pull request each
on its own, with `deletePullRequestReviewComment`, immediately before `submit-review` runs, as
section 5's _Discarding a Pending Review_ says.

Deleting the last comment of a pending review leaves the review itself in place and empty; discard
the review (section 5) rather than leaving an empty pending review on the pull request.

## 5. Only on the reviewer's explicit instruction

Submitting publishes everything the pending review carries. Read the head once more immediately
before the call, for a push that lands while the comments are being added. The comments are already
attached by then, so where the head moved, submit nothing at the old head: leave the review pending,
reconcile it with the new head as section 1 sets out, and submit against that head.

```bash
yarn workspace @tooling/agents submit-review --pull-request <n> --mode <draft|peer|self> --post submit --event COMMENT --selection-file <path> --items-file <path>
```

### The Body of a Submitted Review

The command passes the stored body on every submit. A submit that omits one publishes the review
with an empty body, and GitHub then refuses to add one afterwards (422, "Could not edit a review
with a missing body"), which leaves a conversation comment as the only place the summary can go.
Where the ledger holds no body for the round, the command refuses rather than submitting an empty
one.

### The Event of a Submitted Review

`--event` is `COMMENT`, `APPROVE` or `REQUEST_CHANGES`, each only when the reviewer names it, either
in conversation or as the intended action at invocation. That naming is the whole authorization: no
further confirmation precedes the call. The `submit-review` command never replaces a named event:
where its plan carries an event, or the pull request is the developer's own, it refuses a `--event`
that disagrees. It submits a review on another author's draft pull request only where the developer
passes `--force`, so without it that review stays pending until the pull request is marked ready for
review. On the developer's own draft, it submits a `COMMENT` review, and only on `--post submit`.

### Discarding a Pending Review

The command deletes our pending review itself when the pull request is merged or closed. To discard
one by hand, delete it through GraphQL by its node id, which the review-write gate classifies as
maintenance:

```bash
gh api graphql -f id=<review node id> -f query='mutation($id: ID!) { deletePullRequestReview(input: {pullRequestReviewId: $id}) { clientMutationId } }'
```

A pending review holding the developer's own notes is discarded this way with no separate
instruction, and what precedes the discard follows whose pull request it is:

- **In self mode**, the review is discarded once every note is saved through section 4's query and
  addressed or carried, per _The Developer's Pending Notes Are Feedback in Self Mode_ in
  `.rule-library/workflow/code-review/re-review-rounds.md`.
- **On another author's pull request**, each note is saved through section 4's query and deleted on
  its own with section 4's `deletePullRequestReviewComment` immediately before `submit-review` runs,
  and the review is discarded once no note is left, per _Pending Notes on Another Author's Pull
  Request_ in the same rule. A note still waiting on the developer's answer stands until they
  answer, and a body note among them keeps the review in place, since the body cannot be deleted
  apart from the review.

In either mode, a review that also holds a comment the ledger claims is not discarded: its notes are
deleted one by one, and the review is left to `submit-review`.

## 6. Resolve a thread the delta answered

A re-review round resolves each of the reviewer's own threads it scored applied, in the same pass
that posts the round. The mutation takes the thread's node id from section 0, the `PRRT_kwDO…` form
rather than a numeric comment id:

```bash
gh api graphql -f id=<thread node id> -f query='mutation($id: ID!) { resolveReviewThread(input: {threadId: $id}) { thread { isResolved } } }'
```

It publishes immediately and is idempotent. Resolve only a thread the reviewing user opened: another
reviewer's thread is theirs to close.

## 7. Reply on an earlier thread, only once no pending review stands

```bash
yarn workspace @tooling/agents pr-feedback reply --pull-request <n> --comment <the numeric id from a #discussion_r<id> anchor> --body-file <path>
```

GitHub creates the reply as a review of its own, and allows one pending review per user per pull
request, so the call fails with "user_id can only have one pending review per pull request" while
the round's pending review stands. A reply that answers an unresolved item, addressed to the
reviewer, that has no reply lands before `submit-review` runs on another author's pull request, or
before a pending post on the viewer's own, because the command refuses that post while such an item
has no reply. A review submitted on the viewer's own pull request posts anyway, and the report lists
those items. Any other reply lands after section 5 submits, and waits with a review that stays
pending. Resolving a thread (section 6) is not a review and is unaffected.
