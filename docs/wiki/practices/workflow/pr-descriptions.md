<!-- Rule-sync: dfaa97398387 -->

# PR Descriptions

This page sets how the body of a pull request, an issue, or a review comment is written, and argues
why that body is the one place in the repository where wrapping a line by hand is a defect.

## Content

Everything else in this repository is wrapped at 100 columns: Prettier enforces it on Markdown and
source, and the convention of packing comments and docstrings by hand, close to 100 columns before
wrapping, extends it to the text no formatter wraps. GitHub prose is the exception because nothing
renders it at the width it was written. GitHub soft-wraps a paragraph to the reader's viewport, so
an author-inserted break is a second wrap competing with the first, and it lands mid-sentence at
some widths and leaves a ragged short line at others.

The cost that actually bites is churn. Editing one sentence in a hard-wrapped paragraph re-flows
every line below it, so a one-word correction arrives as a rewritten paragraph and a review
suggestion spans lines nobody touched. The one thing a reviewer needs from the diff of a
description, what changed, is the thing reflow hides.

### What Belongs Here

This page sets how pull request, issue and review-comment bodies are wrapped, what a body is for,
and when a push obliges the body to change.

### What Does Not

Two neighboring subjects are covered elsewhere:

- **How the commits inside a pull request are shaped, sequenced and pushed**: "Commit as you go,
  push when the work is done" in `CLAUDE.md`
- **How the files Prettier owns are formatted**: [Prettier](../monorepo/guardrails/prettier.md)

## One Line Per Paragraph

Each paragraph and each bullet is a single line, however long it runs:

<!-- prettier-ignore -->
```markdown
<!-- Correct: one line per paragraph, wrapped by the renderer rather than by the author. -->
The grace period now reads from the plan record instead of the hardcoded seven days, so a plan that sells a longer grace no longer needs a special case in the scheduler.

<!-- Disallowed: author-inserted breaks re-flow badly; later edits churn the whole paragraph. -->
The grace period now reads from the plan record instead of the hardcoded
seven days, so a plan that sells a longer grace no longer needs a special
case in the scheduler.
```

The rule reads as an exception only if the 100-column limit is mistaken for an aesthetic preference.
It is not: it exists because a fixed-width diff, a terminal and a side-by-side review pane all
truncate, and because a formatter can enforce it mechanically. None of those conditions holds for a
rendered GitHub body, so neither does the rule.

## Where It Applies

This rule attaches to no file read, so the `rule-reminder` hook holds the first pull request create
and the first pull request edit carrying a body on its text, and the repeat passes. The hook also
reminds on any other GitHub call that writes a body and on a `git push`, and a reminder never denies
the call (`PR_RULES_MODE` takes `deny`, the default, `warn`, or `off`, which turns off the hold and
nothing else).

The rule applies to anything whose body GitHub renders, each sent by the route
[Tool Selection](./tool-selection.md) sets for it:

- A pull request, through `mcp__github__create_pull_request` and `mcp__github__update_pull_request`
- An issue, through `mcp__github__issue_write`
- Review summaries, inline review comments, and comments on a pull request or an issue, through the
  route for a feedback write, which is never an MCP tool

A body drafted in a file before it is sent is still GitHub prose, so that file belongs outside the
tree Prettier formats. The root `.prettierrc.yaml` sets `proseWrap: always` at `printWidth: 100`,
which means a draft written where a formatting run reaches it comes back hard-wrapped. The failure
is silent, because the file looks correct on disk and only the rendered body shows the damage.

```text
Correct: the draft lives outside the repository, so the body sent is the one written.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <the contents of /tmp/pr-body.md>

Disallowed: the draft sits at the repository root, inside the tree Prettier formats, so the next
formatting run hard-wraps it before it is sent.
  mcp__github__create_pull_request   title: 'feat(dunning): plan-driven grace period'
                                     body: <the contents of pr-body.md>
```

## What the Body Carries

A body starts from `.github/pull_request_template.md`, which lays out the closing lines and the
Purpose, Impact, Evidence and Description sections, with a guidance comment under each that is
deleted before the pull request opens. Starting from it means the shape is already there and only
the content is written.

State the problem, the change, and whatever a reader of the diff would otherwise have to
reconstruct: a constraint that ruled out the obvious approach, a migration that has to run first, a
behavior that deliberately did not change.

Do not restate the commit list. GitHub renders it directly above the body, so a hand-copied version
is duplicated on the day it is written and wrong on the next push.

One obligation lives on this page rather than beside the thing it protects. A held reference
directory is one where new documentation is written only when a request asks for it
([Reference Scope](../documentation/reference-scope.md)). Where a change touches what a held
directory describes, or otherwise introduces a mechanism a reader would need described, and nothing
documents it, the body names what was left undocumented rather than the page gaining a section
unasked. Reference Scope attaches only where a write lands under a held directory, which is
precisely the one case that obligation does not hold, so a rule scoped to that write can never carry
it. This rule is held on a session's first pull request create instead, which is what lets it reach
the gap.

```text
Correct: the change names what it did not document, and the decision stays with the owner.
  "No reference documentation is added. The tokens are read from the components and the
   stylesheet that declares them."

Disallowed: the same body, silent about the page it did not write, so the reviewer never sees the
gap.
  "The tokens are read from the components and the stylesheet that declares them."
```

## A Body Never Lists What Was Not Verified

A pull request body never carries a section listing what was not verified, not run or not tested,
whatever its heading: "Not verified", "Unverified" and "What was not run" alike. The ban holds for a
new body and for every edit to an existing one.

Such a section goes stale on the next push in the way a hand-copied commit list does, because the
checks it names run, or are skipped, on the push that follows. The pull request's own checks report
what ran, so the body carries nothing the checks do not already say better.

```text
Disallowed: the body ends in a section naming the checks that did not run.
  "## Not verified
   The Python suite and the Playwright specs were not run."

Correct: the body describes the change.
  "The retry budget is tracked per session, so a reconnect does not reset it."
```

## The Body Is Written Holistically, From the Top Down

A reviewer reads a body to learn what the change is for before reading how it works, and a body that
opens on mechanics makes the reader assemble the concept from the details. So the Description opens
with a high-level overview of what the change does and why, in plain words, with the impact and the
purpose first and the concept before the mechanics. The overview sits under the existing Description
heading and takes no heading of its own, so a body keeps one shape whatever its size. The mechanics
follow it, and a reader who stops after the overview still holds the change.

Purpose, Impact and the overview carry no identifier. An issue, pull request or phase number, or a
bare code that does not say what it names, sends the reader to look something up before the sentence
means anything, which defeats a part whose job is to be understood at once. An identifier belongs
only in a section that tracks work, such as the line carrying the closing keyword, where it is a
reference a tool reads.

The same order governs the writing. The conceptual parts are written first, so the detail that
follows is chosen to support the concept. Written the other way, the overview becomes a summary of
whatever detail the author happened to read last.

```text
Correct: the overview states the impact and the purpose in plain words, with no identifier.
  "A plan that sells a longer grace period no longer needs a special case, because the scheduler
   reads the grace period from the plan."

Disallowed: the overview opens on mechanics and cites an identifier a reader must look up.
  "Replaces the hardcoded 7 in GraceScheduler.run per #1234."
```

## The Body Stays True After Every Push

A pull request body is written once and read for as long as the pull request is open, and every push
in between can make it false. The reviewer who opens the pull request after the third round of
feedback reads the body first, and a body still describing the approach the first round replaced
sends them into the diff with the wrong model of it. Nothing else catches the drift: the diff is
correct, the commits are correct, and the one document meant to summarize them is the one that lies.

So after every push to a branch with an open or draft pull request, the body is read against what
the push changed, and each statement the push made false is updated: an approach the push replaced,
a piece it added or dropped, a behavior that now differs, a follow-up the push completed. Every true
statement stays as written, which is the correction rule in [Agent Behavior](./agent-behavior.md): a
correction changes what is false and leaves the rest, so the edit that mattered is visible in the
body's history rather than buried in a rewrite.

```text
Correct: the fix moved the retry budget to per session, and the body changes with it.
  - The retry budget is tracked per request.
  + The retry budget is tracked per session, so a reconnect does not reset it.

Disallowed: the same fix, and the body goes on describing the approach the review replaced.
    The retry budget is tracked per request.
```

The update is part of the push rather than a separate ask. The push already published the change;
leaving the body behind it publishes a contradiction, and the author is the only one positioned to
notice it at the moment it is created. That makes answering review feedback the case this binds
hardest, since a fix is the push most likely to change what the body describes. A stale body is a
reminder a reviewer may leave but never a reason to block, per
[Code Review](./code-review.md#what-never-decides-the-verdict), so nothing downstream forces the
update if the author does not make it.

A push that makes nothing in the body false leaves it alone. The body is not a changelog, and
recording the push in it restates the commit list that
[What the Body Carries](#what-the-body-carries) already rules out.

A Done When item of a committed plan is ticked in the commit that completes it, before the push, for
the reason [Plan Content](../documentation/design-documents/plan-content.md) gives: that change
holds the evidence, and the author is the one positioned to tick it. The tick is an edit to a
tracked file, so a read made after the push cannot carry it without a second push.
