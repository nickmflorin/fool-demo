---
description:
  'A task that finishes with work still open records every open item where it is tracked (the pull
  request, a GitHub issue or a step of the committed plan) before its final reply, never only in the
  reply, and work spanning several pull requests also gets a handoff'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/open-work-is-recorded.md -->

# Open Work Is Recorded

A task that finishes with work still open records every open item where it is tracked before its
final reply.

- **Record each open item before the final reply, and name in that reply where each one went.**
- **Never leave an open item only in the reply.** The conversation is lost when the session ends,
  and no later session reads it.

```text
Correct: the follow-up is filed, and the reply names where.
  "The CSV export ignores the sort order; filed as #424."

Disallowed: the follow-up exists only in the reply, which the next session never reads.
  "The CSV export still ignores the sort order; worth fixing next time."
```

- **A subagent's report to the session that dispatched it is not a final reply.** The dispatching
  session records what the report leaves open, before its own final reply.

## What Counts as Open Work

Open work is any of these, as the task finishes:

- **An unfinished item**: a step of the requested work that has not landed
- **A follow-up**: work the task showed is needed and did not do
- **An unresolved review thread**: a thread on the pull request that is still unresolved
- **A pull request not yet green**: one whose checks are failing, pending or not yet run

## Where Each Item Is Recorded

An item goes where its work is already tracked:

| Open item                                  | Recorded in                                                        |
| ------------------------------------------ | ------------------------------------------------------------------ |
| An unresolved review thread                | The pull request, where the thread stays open                      |
| A pull request not yet green               | The pull request's own checks, which show the state to any session |
| An unfinished item or a follow-up, planned | A step of a phase in the work's committed plan document            |
| An unfinished item or a follow-up, no plan | A GitHub issue                                                     |

- **Where the work has a committed plan document under `docs/engineering-journal/plans/`, an item
  goes in as a step of its phase rather than as an issue.**
- **An issue filed for open work follows `docs/wiki/practices/workflow/work-attribution.md`**: it is
  filed from a template and carries a milestone.
- **A red or pending check is never recorded as a section of the pull request body.** It would be a
  section listing what was not verified, which `docs/wiki/practices/workflow/pr-descriptions.md`
  bars.
- **An adjacent finding or a piece of friction is put to the developer first**, per
  `docs/wiki/practices/workflow/questions-to-the-developer.md`, and is recorded where the answer
  puts it: a GitHub issue wherever "File an issue and do it in a new background session", "File an
  issue and do it later" or the typed "Do it in this PR with an issue it closes" is answered, or "Do
  it now in this PR" is picked with no branch yet, the current work for "Do it now in this PR", the
  improve ledger for "Log it to the improve ledger only", and nowhere for "Ignore it" or, until it
  is decided, "Research it further".

## Work Spanning Several Pull Requests

- **Where the open work spans several pull requests, also write a handoff with the `handoff` skill
  (`.claude/skills/handoff/SKILL.md`).**
- **The handoff names, for each pull request, its number, its branch, its worktree path and its CI
  state.** The skill's frontmatter names one branch and one pull request, so these facts go in the
  body, one entry per pull request.
- **The handoff lists the remaining steps as checkboxes.**
- **A handoff is session state and never a task.** It is never filed as an issue or a plan step, and
  it never replaces recording an item where it is tracked, because the session that picks it up
  deletes it.

```text
Correct: each pull request's state is named, and the remaining steps are checkboxes.
  - #101, feat/export-csv, /srv/checkouts/export-csv: CI failing on lint
  - #102, feat/export-xlsx, /srv/checkouts/export-xlsx: CI green
  - [ ] Fix the lint finding on #101 and push.
  - [ ] Answer the open thread on #102.

Disallowed: the handoff names the work but not where each pull request stands.
  - Export work is mostly done; finish the two pull requests.
```
