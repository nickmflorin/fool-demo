---
description:
  'A question that closes with no answer from the developer is held as undecided and never read as
  their decision; a fallback a local rule or a skill defines is named as chosen by timeout, and a
  timeout never chooses a destructive or outward action or stands in for a permission'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/unanswered-questions.md -->

# Unanswered Questions

A question that closes with no answer from the developer leaves its item undecided, and the result
is never read as the developer's decision.

<!-- only: claude -->

Claude Code's question auto-continue timeout closes an `AskUserQuestion` dialog after the wait a
developer set, and the call then returns a result saying that nobody answered.

## What Counts as an Unanswered Question

- **A question is unanswered where its `AskUserQuestion` result says the developer did not respond
  or may be away, and carries no option selected for that question.** The result's text decides
  this, question by question, and never the time the call took.
- **An option the developer had selected before the dialog closed is their answer to that
  question.** The other questions of the same call stay unanswered.
- **An unanswered result is not an answer.** No rule or skill that makes an answer the instruction
  to start work counts it as one.
- **The harness's advice to proceed on the session's own judgment widens nothing in this rule.**

<!-- /only -->

## An Unanswered Item Is Held Unless a Fallback Applies

With no fallback, the session does all of the following:

- **Treat the item as `Hold for now`**: it stays undecided, and nothing it would decide is started.
- **Continue the work that does not depend on the item.**
- **List the item again at the end of the turn, in the reply's own text, with its context and the
  recommended answer.** The session puts it in a dialog again only on the developer's word, never in
  the turn it timed out in.
- **Say in the reply that the question timed out.**
- **Count the item as waiting where the pending-decision count applies**, or as blocking where the
  session cannot finish without it, per `.rule-library/workflow/pending-decisions.md`.

## A Fallback Is Defined Locally and Named as a Timeout's Choice

- **A local rule may define what a session does with an unanswered question instead of holding it**,
  such as taking the option marked `(Recommended)`, or a marker for a question that always waits.
- **A skill may state the fallback for a prompt of its own.**
- **A choice a fallback takes is the session's, made by timeout.** The reply names it as chosen by
  timeout, and every record of it (a plan's decisions page, an issue, a pull request body, a commit
  message) says the same, never that the developer decided it.
- **The developer's later word on the item outranks the choice**, and the session then changes what
  the choice started.

```text
Correct: no fallback applies, so the item is held, the rest of the work goes on, and the reply says
what happened.
  "The question about where the retry cleanup goes timed out with no answer, so it is held and
   nothing was started on it. I recommend doing it in this PR."

Correct: a local rule takes the recommended option, and the reply and the record name the timeout.
  "The question about the fixture format timed out. YAML was chosen by timeout, as the recommended
   option, and the plan's decisions page records it that way."

Disallowed: the recommended option is taken with no fallback defined, and recorded as an answer.
  "Answered: YAML for the fixtures. Started the conversion."
```

## What a Timeout Never Decides

No local rule and no skill's fallback lifts this section, and an item it reaches is held:

- **A timeout never chooses an action that deletes data.** That covers a file's uncommitted content,
  a branch, a worktree, a stored record and a comment.
- **A timeout never chooses an action that reaches outside the repository**: a post, a reply, a
  review submitted, an approval, a request for changes, a pull request opened, marked ready or
  merged, an issue filed or a message sent.
- **A timeout never chooses a force-push or any other rewrite of pushed history.**
- **A timeout never chooses a change to migrations, auth or the API contract.**
- **A timeout is never the naming, the permission or the confirmation another rule requires of the
  developer.** That covers a review action asked for by name, a push to another author's branch, a
  takeover, the global settings scope, `CHECKS=off`, a tier raise, a checker run under an `ask`
  setting, a fan-out and a plan or a deletion `.rule-library/workflow/change-scope.md` puts to the
  developer first.
- **A commit, and a push without force to the session's own branch, are outside this section**, so a
  fallback may reach work that ends in one.

```text
Disallowed: the question asked whether to submit the review, it timed out, and a fallback posts it.
  "The question timed out, so I took the recommended option and submitted the approval."

Correct: the outward action is held, whatever fallback is defined.
  "The question about submitting the review timed out. The review stays pending, since a timeout
   never submits one. Say which event to submit."
```

<!-- only: claude -->

## The Timeout Is a User-Level Setting

- **The setting is `askUserQuestionTimeout`, which Claude Code reads from user or managed settings
  alone and ignores in `.claude/settings.json` and `.claude/settings.local.json`.**
- **A session asked to set it says so, and writes the user-level file only where the developer names
  that scope**, per `.rule-library/workflow/settings-scope.md`.
- **A question written in the reply's text has no timer**, and neither does a permission prompt or a
  plan approval.

<!-- /only -->
