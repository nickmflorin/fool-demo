<!-- Rule-sync: fa21de5a3da5 -->

<!-- <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run -->

# Autopilot

Under autopilot, a session's questions are answered by the `autopilot-answers` hook with their
recommended option, and a question the hook will not answer parks the pull request it concerns
rather than waiting for the developer.

## Content

An unattended run, such as `backlog-working --autopilot` working every ready issue and every open
pull request, stops at the first `AskUserQuestion` call if nobody is there to answer it. The skills
it runs ask in many places: `pr-managing` for a missing axis, `pr-peer-reviewing` for an event,
`pr-addressing` on an item it cannot settle, `pr-rebasing` on a hunk it cannot resolve. Autopilot
makes the request the standing answer, and the option each question already marks as recommended the
answer to each question, while keeping the decisions that cannot be undone with the developer.

### What Belongs Here

This page sets when autopilot is active, which questions its hook answers and which it refuses, what
a session does with a refusal, and how a choice autopilot made is recorded.

### What Does Not

Three neighboring subjects have pages of their own:

- **When a question reaches the developer at all, and how its options are ordered**:
  [Questions to the Developer](./questions-to-the-developer.md)
- **A question that closes with no answer**: [Unanswered Questions](./unanswered-questions.md)
- **What a takeover authorizes**: [Agent Behavior](./agent-behavior.md)

## Turning Autopilot On

Autopilot is active for a session while its state file exists, at
`<main checkout>/.store/.data.local/autopilot/<session id>.json`. A skill starts it only where the
request names `--autopilot`, and the start records every pull request the request takes over:

```bash
yarn workspace @tooling/agents autopilot start --session "$CLAUDE_CODE_SESSION_ID" [--takeover <pull request>]...
yarn workspace @tooling/agents autopilot show --session "$CLAUDE_CODE_SESSION_ID"
yarn workspace @tooling/agents autopilot stop --session "$CLAUDE_CODE_SESSION_ID"
```

A file, rather than an environment variable or a hook mode, is what turns it on, because the
decision belongs to one run of one session. An environment variable would reach every session on the
machine, and a mode would outlive the run that needed it. Without the file the hook does nothing, so
a session that never asked for autopilot meets every other rule on questions unchanged. `show`
prints the decisions made and the questions parked, and the session runs it and `stop` at its final
report.

The takeovers come from the request alone. Pushing to another author's branch needs the developer's
permission in their own words, per [Agent Behavior](./agent-behavior.md), so autopilot reads the
takeovers the request named and never adds one.

## The Questions the Hook Answers

For each question of an `AskUserQuestion` call, the hook takes the option whose label carries
`(Recommended)`, every such option of a multi-select question, and answers the dialog itself. The
call returns with those answers and no person is asked. Each answer is recorded in the state file,
and as a `decision` event by `autopilot` while a run is recorded, so the run can be audited
afterwards.

The recommended option is the right default because the rules already require it to be the correct
one. [Questions to the Developer](./questions-to-the-developer.md) and
[Agent Behavior](./agent-behavior.md) list the correct option first and mark it, whatever its cost,
so the mark carries the session's best judgment rather than its convenience. Under autopilot the
mark decides the outcome, which raises the stakes of marking it honestly: an option is never marked
to make the hook take it.

The test for asking still applies. A question goes to `AskUserQuestion` only where it would have
gone to the developer, so autopilot answers only questions that pass that test, and it is never a
reason to put a question that rule settles without one.

## The Questions the Hook Refuses

The hook refuses four kinds of question, and denies the whole call where any question in it is one:

| Question                                                                           | Why the hook refuses it                                                |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| No option is marked `(Recommended)`                                                | The session has no judgment for the hook to carry                      |
| The recommended answer deletes data                                                | Undoing it takes more than a revert, and may not be possible           |
| The recommended answer merges a pull request                                       | A merge lands on a shared base, and the request is what authorizes one |
| The recommended answer writes to a branch of another author that no takeover names | A push to another author's branch needs the developer's own permission |

These are the decisions a revert does not undo, or the ones another rule reserves to the developer's
own words. A local rule, a skill, a flag or a fallback that could lift the list would make an
unattended run the one place those decisions are taken without anyone, so none can.

The denial names, per question, the option the hook would have taken or why it did not answer, and
the pull requests the question names, and the hook logs the refusal in the state file as parked.

### Parking the Pull Request a Refusal Names

A refusal stops one pull request and not the run. The session drops that pull request's queued
units, starts nothing the question would decide, records one status-board line whose event starts
with `parked:` and carries the question, and carries on with every other pull request. It lists
every parked item in its final reply, with the question and the recommended answer, so the developer
can decide each one on return.

The session never asks the same question again in another form. A rewording that drops the deletion
from the label, or marks an option it did not mark before, gets the hook to answer a question it
refused, which turns the refusal list into a formality:

```text
Correct: the refused question parks its pull request, and the rest of the run goes on.
  pr-managing:status record ... --pull-request 4802 --event "parked: delete the stale branch feat/old-export? (Recommended: delete it)"

Disallowed: the refused question is reworded so the hook answers it.
  AskUserQuestion: "Tidy up feat/old-export?"   1. Yes (Recommended)   2. No
```

## Recording a Choice Autopilot Made

A choice autopilot made is recorded everywhere it lands (a pull request body, a commit message, a
plan's decisions page and the reply) as chosen by autopilot, and never as the developer's decision.
A reader of the pull request later has to be able to tell which choices a person made and which a
hook made, because the second kind is the one to revisit. The developer's later word on the item
outranks the choice, and the session then changes what the choice started.

```text
Correct: the record names who chose.
  "Fixture format: YAML, chosen by autopilot as the recommended option."

Disallowed: the record turns the hook's answer into the developer's.
  "Fixture format: YAML, as the developer decided."
```

## What Autopilot Leaves in Force

Autopilot answers questions and lifts no gate. Every guard hook stays at `deny`:
`checkout-selection`, `pr-claim-gate`, `worktree-isolation`, `review-write-gate`,
`merge-feedback-gate`, `agent-tier`, `commit-attribution` and the write gate. A merge still runs
only under the land action the request named, through the merge gate of `pr-merging`. A naming, a
permission or a confirmation another rule requires of the developer comes from the request alone,
such as a takeover or the land action, and the hook's answer is never it. The gates are what make an
unattended run safe to leave, so a run that needed one lifted would be a run that needed a person.

## Autopilot and the Other Rules on Questions

[Unanswered Questions](./unanswered-questions.md) governs a question that closes with no answer, and
an autopilot answer is not that case: the call returns with an option selected, and the record names
autopilot as the chooser, so the timeout rule's holding default never reaches it. A question
autopilot refuses ends the way an unanswered one does, held, with nothing it would decide started
and the item listed again in the final reply.

[Questions to the Developer](./questions-to-the-developer.md) still decides whether a question is
asked at all and how its options are ordered. Autopilot changes only who answers a question that
passes that test.
