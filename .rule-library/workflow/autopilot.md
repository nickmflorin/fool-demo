---
description:
  'Under autopilot the autopilot-answers hook takes the recommended option of a question that passes
  the test for asking, never one with no recommended option or one that deletes data, merges or
  writes to a branch of another author that no takeover names; a refused question parks its pull
  request, and every choice is recorded as chosen by autopilot'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run -->

<!-- Parity: keep in sync with docs/wiki/practices/workflow/autopilot.md -->

# Autopilot

Under autopilot, a session's questions are answered by the `autopilot-answers` hook with their
recommended option, and a question the hook will not answer parks the pull request it concerns
rather than waiting for the developer.

## When Autopilot Is Active

- **Autopilot is active for a session while its state file exists**, at
  `<main checkout>/.store/.data.local/autopilot/<session id>.json`.
- **A session starts it only where the request names `--autopilot`**, through a skill such as
  `backlog-working` or `issues-implementing`:

  ```bash
  yarn workspace @tooling/agents autopilot start --session "$CLAUDE_CODE_SESSION_ID" [--takeover <pull request>]...
  ```

- **`--takeover` names each pull request the developer took over**, in the developer's own words in
  the request, per `.rule-library/workflow/agent-behavior.md`. Autopilot never adds one.
- **`autopilot show` prints the decisions made and the questions parked, and `autopilot stop` ends
  autopilot.** The session runs both at its final report.
- **Without the state file, the hook does nothing**, and every other rule on questions applies
  unchanged.

## What the Hook Answers

- **For each question of an `AskUserQuestion` call, the hook takes the option whose label carries
  `(Recommended)`**, and every such option of a multi-select question, and answers the dialog
  itself. The call returns with those answers, and no person is asked.
- **Every answer the hook gives is recorded in the state file**, and, while a run is recorded, as a
  `decision` event by `autopilot`.
- **The test for asking still applies.** A question goes to `AskUserQuestion` only where
  `.rule-library/workflow/questions-to-the-developer.md` would put it to the developer, so the hook
  answers only questions that pass that test. Autopilot is never a reason to ask a question that
  rule settles without one.
- **The recommended option is marked as that rule and `.rule-library/workflow/agent-behavior.md`
  require**: the correct option, listed first. Under autopilot the mark decides the outcome, so an
  option is never marked to make the hook take it.

## What the Hook Never Answers

The hook denies the whole call where any question in it is one of these:

- **A question with no option marked `(Recommended)`**
- **A question whose recommended answer deletes data**: a file's uncommitted content, a branch, a
  worktree, a stored record or a comment
- **A question whose recommended answer merges a pull request**
- **A question whose recommended answer writes to a branch of another author that no `--takeover`
  names**

- **The denial names, per question, the option the hook would have taken or why it did not answer,
  and the pull requests the question names.** The hook logs the refusal in the state file as parked.
- **No local rule, skill, flag or fallback lifts this list.**

## What the Session Does With a Denial

The session parks each pull request the denial names:

- **Drop its queued units**, and start nothing the question would decide.
- **Record one status-board line whose `--event` starts with `parked:` and carries the question.**
- **Carry on with every other pull request.**
- **Never ask the same question again in another form.**
- **List every parked item in the final reply**, with its question and its recommended answer.

```text
Correct: the refused question parks its pull request, and the rest of the run goes on.
  pr-managing:status record ... --pull-request 4802 --event "parked: delete the stale branch feat/old-export? (Recommended: delete it)"
  (every other pull request's units keep running; the final reply lists 4802's question)

Disallowed: the refused question is reworded so the hook answers it.
  AskUserQuestion: "Tidy up feat/old-export?"   1. Yes (Recommended)   2. No
```

## How a Choice Is Recorded

- **A choice autopilot made is recorded everywhere it lands, as chosen by autopilot**: a pull
  request body, a commit message, a plan's decisions page and the reply.
- **It is never recorded as the developer's decision.**
- **The developer's later word on the item outranks it**, and the session then changes what the
  choice started.

```text
Correct: the record names who chose.
  "Fixture format: YAML, chosen by autopilot as the recommended option."

Disallowed: the record turns the hook's answer into the developer's.
  "Fixture format: YAML, as the developer decided."
```

## What Autopilot Leaves in Force

- **Every guard hook stays at `deny` under autopilot**: `checkout-selection`, `pr-claim-gate`,
  `worktree-isolation`, `review-write-gate`, `merge-feedback-gate`, `agent-tier`,
  `commit-attribution` and the write gate. Autopilot answers questions, and lifts no gate.
- **A merge still runs only under the land action the request named, through `pr-merging`'s gate.**
- **A naming, a permission or a confirmation another rule requires of the developer comes from the
  request alone**, such as a takeover or the land action, and the hook's answer is never it.

## Relation to the Rules on Questions

- **`.rule-library/workflow/unanswered-questions.md` governs a question that closes with no
  answer.** An autopilot answer is not a timeout: the call returns with the answer, and the result
  names who chose.
- **A question autopilot refuses is held as that rule holds an unanswered one**, so nothing it would
  decide starts, and the item is listed again in the final reply.
- **`.rule-library/workflow/questions-to-the-developer.md` still decides whether a question is asked
  and how its options are ordered.**
