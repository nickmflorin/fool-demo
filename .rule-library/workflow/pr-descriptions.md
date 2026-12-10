---
description:
  'PR and issue body prose is never hard-wrapped; one line per paragraph; and a push that makes an
  open pull request body false updates it'
select: {}
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.commits']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/pr-descriptions.md -->

# PR Descriptions

Never hard-wrap the body of a pull request, an issue, or a review comment. Write each paragraph and
each bullet as one line, however long it runs, and let GitHub soft-wrap it at render time. The
100-character packing rule governs code, comments and docstrings, and does not reach GitHub prose.

This rule attaches to no file read, so the `rule-reminder` hook holds the first pull request create
and the first pull request edit carrying a body on its text, and the repeat passes. The hook also
reminds on any other GitHub call that writes a body and on a `git push`, and a reminder never denies
the call (`PR_RULES_MODE` takes `deny`, the default, `warn`, or `off`, which turns off the hold and
nothing else).

<!-- prettier-ignore -->
```markdown
<!-- Correct: one line per paragraph, wrapped by the renderer rather than by the author. -->
The grace period now reads from the plan record instead of the hardcoded seven days, so a plan that sells a longer grace no longer needs a special case in the scheduler.

<!-- Disallowed: author-inserted breaks re-flow badly; later edits churn the whole paragraph. -->
The grace period now reads from the plan record instead of the hardcoded
seven days, so a plan that sells a longer grace no longer needs a special
case in the scheduler.
```

## Where It Applies

The rule reaches anything whose body GitHub renders:

- A pull request, through `mcp__github__create_pull_request` and `mcp__github__update_pull_request`.
- An issue, through `mcp__github__issue_write`.
- Review summaries, inline review comments, and comments on a PR or an issue, through the route
  `.rule-library/workflow/tool-selection.md` sets for a feedback write.

A body drafted in a file before it is sent is still GitHub prose, so write that file outside the
tree Prettier formats. `.prettierrc.yaml` sets `proseWrap: always` at `printWidth: 100`, so a draft
written anywhere a formatting run reaches comes back hard-wrapped, and the wrapped text is what gets
sent.

```text
Correct: the draft lives outside the repository, so the body sent is the one written.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <the contents of /tmp/pr-body.md>

Disallowed: the draft sits at the repository root, so a formatting run rewraps it before it is sent.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <the contents of pr-body.md>
```

## What the Body Carries

- Start the body from `.github/pull_request_template.md`, which lays out the closing lines and the
  Purpose, Impact, Evidence and Description sections, and delete its guidance comments before the
  pull request opens.
- State the problem, the change, and whatever a reader of the diff would otherwise have to
  reconstruct: a constraint that ruled out the obvious approach, a migration that has to run first,
  a behavior that deliberately did not change.
- Do not restate the commit list. GitHub renders it directly above the body, and a hand-copied
  version goes stale on the next push.
- Where a change touches what a held reference directory describes
  (`docs/wiki/practices/documentation/reference-scope.md`) or otherwise introduces a mechanism a
  reader would need described, and nothing documents it, name what was left undocumented rather than
  writing the section unasked. This rule is held on a session's first pull request create, so it is
  where that obligation lives.

```text
Correct: the change names what it did not document, and the decision stays with the owner.
  "No reference documentation is added. The tokens are read from the components and the
   stylesheet that declares them."

Disallowed: the same body, silent about the page it did not write, so the reviewer never sees the
gap.
  "The tokens are read from the components and the stylesheet that declares them."
```

How the commits themselves are shaped, sequenced and pushed is "Commit as you go, push when the work
is done" in `CLAUDE.md`, not this rule.

## A Body Never Lists What Was Not Verified

- A pull request body never carries a section listing what was not verified, not run or not tested,
  whatever its heading: "Not verified", "Unverified" and "What was not run" alike.
- The ban holds for a new body and for every edit to an existing one.

```text
Disallowed: the body ends in a section naming the checks that did not run.
  "## Not verified
   The Python suite and the Playwright specs were not run."

Correct: the body describes the change.
  "The retry budget is tracked per session, so a reconnect does not reset it."
```

## The Body Is Written Holistically, From the Top Down

- The Description opens with a high-level overview of what the change does and why, in plain words:
  the impact and the purpose first, then the concept, before any mechanics. It sits under the
  existing Description heading and takes no heading of its own.
- The mechanics follow the overview, and a reader who stops after the overview still holds the
  change.
- Purpose, Impact and the overview carry no identifier: no issue, pull request or phase number, and
  no bare code that does not say what it names.
- An identifier belongs only in a section that tracks work, such as the line carrying the closing
  keyword.
- The conceptual parts are written before the detail, so the detail is chosen to support the concept
  and never the reverse.

```text
Correct: the overview states the impact and the purpose in plain words, with no identifier.
  "A plan that sells a longer grace period no longer needs a special case, because the scheduler
   reads the grace period from the plan."

Disallowed: the overview opens on mechanics and cites an identifier a reader must look up.
  "Replaces the hardcoded 7 in GraceScheduler.run per #1234."
```

## The Body Stays True After Every Push

After every push to a branch with an open or draft pull request, read the body against what the push
changed and update each statement it made false: an approach the push replaced, a piece it added or
dropped, a behavior that now differs, a follow-up the push completed. Leave every true statement as
it stands, per the correction rule in `docs/wiki/practices/workflow/agent-behavior.md`.

<!-- only: claude -->

```text
mcp__github__pull_request_read     method: get    pullNumber: <n>    then read `body`
mcp__github__update_pull_request   pullNumber: <n>   body: <the corrected body>
```

<!-- /only -->

- The update is part of the push, never a separate ask.
- It binds hardest while answering review feedback, where a fix is most likely to change what the
  body describes.
- A push that makes nothing in the body false leaves it alone. The commit list is never restated to
  record the push.
- A Done When item of a committed plan is ticked in the commit that completes it, before the push,
  per `docs/wiki/practices/documentation/design-documents/plan-content.md`.

```text
Correct: the fix changed the approach, and the body changes with it.
  - The retry budget is tracked per request.
  + The retry budget is tracked per session, so a reconnect does not reset it.

Disallowed: the push answers the review, and the body goes on describing what the review replaced.
  "Fixed in 4f2c1ab, the budget is per session now." (the body still says per request)
```
