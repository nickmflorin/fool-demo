<!-- Rule-sync: 7d9bfc8e4258 -->

# Open Work Is Recorded

A task that finishes with work still open records every open item where that work is tracked before
its final reply, and never leaves an item only in the reply.

## Scope of This Page

A task can end with its pull request still red, a review thread unanswered or a follow-up it found
along the way. This page argues where each of those goes before the session ends, and why a sentence
in the closing reply is not enough.

### What Belongs Here

This page sets what counts as open work when a task finishes, where each kind of open item is
recorded, and when a session also writes a handoff.

### What Does Not

Four neighboring subjects have pages or skills of their own:

- **Whether a finding is raised at all, and the answers offered for it**:
  [Questions to the Developer](./questions-to-the-developer.md)
- **How an issue is filed and attributed**: [Work Attribution](./work-attribution.md)
- **What a pull request body carries**: [PR Descriptions](./pr-descriptions.md)
- **How a handoff is written, copied and picked up**: the `handoff`, `copy-handoff` and
  `pickup-handoff` skills under `.claude/skills/`

## Why a Reply Cannot Hold Open Work

The conversation is the one place a session's state lives, and it is lost when the session ends. A
closing reply that lists what is left reads as a record, but nothing carries it forward: the next
session starts with none of it, and finding the old session again means searching transcripts by
hand. An item that lives only there is an item nobody picks up.

Each item therefore goes to a place a later session already reads, before the reply that ends the
task, and the reply names where each one went. The reply stays useful as a pointer, and stops being
the only copy:

```text
Correct: the follow-up is filed, and the reply names where.
  "The CSV export ignores the sort order; filed as #424."

Disallowed: the follow-up exists only in the reply, which the next session never reads.
  "The CSV export still ignores the sort order; worth fixing next time."
```

A subagent's report is not a final reply, because it goes to the session that dispatched it, which
is still running and reads it. The dispatching session carries what the report leaves open to its
own record before it ends.

## Open Work and Where It Is Tracked

Open work is whatever the task leaves unfinished as it ends, and it takes four forms:

- **An unfinished item**: a step of the requested work that has not landed
- **A follow-up**: work the task showed is needed and did not do
- **An unresolved review thread**: a thread on the pull request that is still unresolved
- **A pull request not yet green**: one whose checks are failing, pending or not yet run

Each form already has a home that a later session reads, so recording it adds no new place to look:

| Open item                                  | Recorded in                                                        |
| ------------------------------------------ | ------------------------------------------------------------------ |
| An unresolved review thread                | The pull request, where the thread stays open                      |
| A pull request not yet green               | The pull request's own checks, which show the state to any session |
| An unfinished item or a follow-up, planned | A step of a phase in the work's committed plan document            |
| An unfinished item or a follow-up, no plan | A GitHub issue                                                     |

### A Plan Step Before an Issue

Where the work has a committed plan document under `docs/engineering-journal/plans/`, an open item
becomes a step of its phase rather than an issue. The plan is where the work's order and decisions
already live, so an item there is read in context by whoever takes the next phase. An issue for the
same item would split the work's state between two places that drift. An issue filed where there is
no plan is held to [Work Attribution](./work-attribution.md), which gives it a template and a
milestone.

### A Red Check Stays on the Checks

A pull request that is not yet green records that state in its checks, which every session opening
the pull request sees. Writing it into the body as well would add a section listing what was not
verified, which [PR Descriptions](./pr-descriptions.md) bars, and the body would go stale the moment
the next run finishes.

### A Finding Goes Through the Developer First

A follow-up the session noticed on its own, outside the request, is an adjacent finding or a piece
of friction, and [Questions to the Developer](./questions-to-the-developer.md) puts it to the
developer before anything is written. This page then records it where the answer puts it: a GitHub
issue wherever "File an issue and do it in a new background session", "File an issue and do it
later" or the typed "Do it in this PR with an issue it closes" is answered, or "Do it now in this
PR" is picked with no branch yet, the current work for "Do it now in this PR", the improve ledger
for "Log it to the improve ledger only", and nowhere for "Ignore it" or, until it is decided,
"Research it further". Recording an item never substitutes for asking about it.

## Handoffs for Work Spanning Several Pull Requests

Work spread across several pull requests has state that no single pull request carries: which one is
red and which checkout holds which branch. The session therefore also writes a handoff with the
`handoff` skill, which keeps it outside version control for the next session to pick up. The handoff
names, for each pull request, its number, its branch, its worktree path and its CI state, and it
lists the remaining steps as checkboxes. The skill's frontmatter names one branch and one pull
request, so the per-pull-request entries go in its body:

```text
Correct: each pull request's state is named, and the remaining steps are checkboxes.
  - #101, feat/export-csv, /srv/checkouts/export-csv: CI failing on lint
  - #102, feat/export-xlsx, /srv/checkouts/export-xlsx: CI green
  - [ ] Fix the lint finding on #101 and push.
  - [ ] Answer the open thread on #102.

Disallowed: the handoff names the work but not where each pull request stands.
  - Export work is mostly done; finish the two pull requests.
```

A handoff is session state and never a task. The session that picks it up deletes it, so an item
recorded only in a handoff is lost the moment it is claimed, and a handoff filed as an issue or a
plan step would carry branch and checkout details that go stale within the day. The handoff
therefore sits beside the tracked records and never replaces one.

## Alternatives Rejected

Three other ways to carry open work were weighed and rejected:

- **The closing reply alone**: nothing reads it after the session ends, which is the failure this
  rule exists to prevent.
- **A handoff for every task**: a single pull request already carries its threads and checks, so a
  handoff there repeats them in a file that is deleted on pickup.
- **One running list of open items outside the repository**: it sits apart from the pull requests,
  issues and plans a contributor reads, so its items go unseen and never get triaged.
