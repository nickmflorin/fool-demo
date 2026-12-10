---
description:
  "A remark on the session's own wasted tokens, time or rework names a concrete fix in rules, hooks,
  skills, agents or tooling, says what it changes, and asks whether to make it, in the same reply"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/inefficiency-remarks.md -->

# Inefficiency Remarks

A remark that names the session's own inefficiency is a fix proposal, never a lesson left in the
reply. It narrows "Friction Is Put to the Developer at the End of the Turn" in
`.rule-library/workflow/questions-to-the-developer.md` to the remark itself.

## What Counts as an Inefficiency Remark

- **Hindsight wording**: "next time", "would have saved", "in hindsight", "should have started
  from", "a faster route would have been", and any phrasing that describes how the work could have
  gone better.
- **An observed cost**: tokens, wall time, turns or rework the session or one of its agents spent
  past what the step needed, an agent over its budget, a step repeated, or a check run more than
  once.
- **The remark counts wherever it appears in the reply**: a cost line, a report on an agent or a
  closing summary.

## The Remark Carries Three Things in the Same Reply

1. **A concrete fix in the repository's own machinery**: a rule, a hook, a skill, an agent
   definition, a brief template, a script or an error message, named by the file or the mechanism it
   changes. "Brief the next agent better" or "remember to" is no fix, because nothing carries it to
   the next session.
2. **What the fix changes, and what declining it costs**: what the next session does differently,
   and whether the cost recurs or grows without it.
3. **The question whether to make it**: asked at the end of the turn, offering the answers _The
   Answer Set for Where or When Work Goes_ in `.rule-library/workflow/questions-to-the-developer.md`
   lists.

<!-- only: claude -->

- **Ask the question with `AskUserQuestion`.**
- **Where the `improve` plugin is enabled and an active focus area describes the cost, staging it
  with `improve candidate add` is the question**, provided the candidate carries `--options` naming
  the fix.

<!-- /only -->

- **Where the fix lands in code the pull request adds or modifies, it is made in that pull
  request**, per `.rule-library/workflow/defects-in-the-diff.md`, and the reply names it instead of
  asking.
- **Where the developer already approved the fix, the reply says so instead of asking.**
- **Never close a remark on the remark.** A reply that states the cost and stops leaves the lesson
  in a transcript no later session reads.

```text
Disallowed: the lesson is stated and dropped, so the next session pays the same search.
  "The investigating agent spent 9M tokens finding which module opened the socket. Next time,
   starting from the error's stack trace would save most of that."

Correct: the same remark names the fix and what it changes, and the turn ends on the question.
  "The investigating agent spent 9M tokens finding which module opened the socket, because the
   error named no caller. Fix: the socket guard's error carries its first caller frames, and the
   diagnosis brief template tells the agent to start from the first frame in the repository's own
   code. The next such failure then names its source in one read; without the fix, each one costs
   a search."
  AskUserQuestion: "The socket guard's error names no caller, so each such failure costs a search.
  The fix touches the guard and the diagnosis brief template. Pick what to do with it, or type
  'Hold for now'."
    1. Address or file it (Recommended)
    2. Ignore it
    3. I don't understand
    4. Research it further
```

<!-- only: claude -->

## What Enforces the Rule

- **The `hindsight-proposal` `Stop` hook holds a turn whose final reply carries hindsight or
  observed-cost wording when the turn neither called `AskUserQuestion` nor ran
  `improve candidate add` with `--options`.** Its hold names this rule, and a denied or failed call
  does not count.
- **A held reply that owes no question, because the fix is made in the pull request or already
  approved, or because the matched wording is no remark on the session's cost, says which in one
  line.** Such a reply costs one continuation.
- **`HINDSIGHT_PROPOSAL_MODE` takes `hold`, the default, `warn` and `off`**, listed in
  `docs/wiki/reference/ai/settings/hooks/overrides.md`.

<!-- /only -->
