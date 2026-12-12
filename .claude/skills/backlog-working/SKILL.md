---
name: backlog-working
description: >-
  Work the whole backlog in one session: implement every open issue carrying a label as a draft pull
  request through issues-implementing, and in the same turn run pr-managing over the developer's
  already-open pull requests, feeding each new draft into the operation plan as a review unit, under
  one shared cap on running subagents, until no unit is queued or running and no issue is left. With
  --autopilot the run asks the developer nothing. Use when the developer says "work the backlog",
  "work every ready issue and my open PRs", "run the backlog unattended", or invokes
  /backlog-working. It never merges unless the request names the land action, never marks a draft
  ready on its own, and never starts or stops the run recorder.
argument-hint:
  '[--autopilot] [--label <label>] [--takeover <n> ...] [<actions>] [--parallel <mode>]
  [--max-subagents <count>] [--approve-fixes] [--fall-back] [--no-verify]'
---

<!-- <--- DEMO ONLY ---> backlog-working: conducts an unattended run over the backlog -->

# Work the Backlog

This skill is the conductor of an unattended run. It turns the labeled issues into draft pull
requests through `issues-implementing`, and runs `pr-managing` over the developer's open pull
requests and over each new draft as it opens, all from this one session, which owns every pull
request it touches. It merges only where the request names the land action, through `pr-merging`'s
gate, never marks a draft ready on its own, and never starts or stops the run recorder: a recorded
run is recorded by a separate `yarn workspace @larder/demo record run` process the operator starts.

The diagram shows the skill's steps, each arrow pointing from a step to the step that runs after it:

```text
/backlog-working [--autopilot] [--label] [pr-managing flags]
  Step 1   autopilot start, under --autopilot
  Step 2   in one turn: issues-implementing over the labeled issues
                        pr-managing over the developer's open pull requests
           one shared cap on running subagents across both
  Step 3   each implementer's draft opens ──▶ --unit <n>:review into the next pr-managing:plan
           ──▶ the pr-managing loop, until nothing is queued or running and no issue is left
  Step 4   under autopilot, ask nothing: a question is answered by the hook, or parks its pull request
  Step 5   report ──▶ autopilot show ──▶ autopilot stop
```

## 1. Resolve the Request and Start Autopilot

The skill takes `--autopilot` and `--label <label>` (default `ready`), and passes every other flag
through to `pr-managing` unchanged: the actions, `--takeover`, `--parallel`, `--max-subagents`,
`--max-sessions`, `--approve-fixes`, `--fall-back`, `--no-verify` and the rest of that skill's
flags. The actions are the request's: `land` runs only where the request names it.

Under `--autopilot`, start autopilot for this session, passing every pull request the request takes
over:

```bash
yarn workspace @tooling/agents autopilot start --session "$CLAUDE_CODE_SESSION_ID" [--takeover <pull request>]...
```

## 2. Start Both Halves in One Turn

Start both halves in the same turn, so neither waits for the other:

- **The issues**: run `.claude/skills/issues-implementing/SKILL.md` over the open issues carrying
  the label, unassigned or assigned to the signed-in user as its step 2 selects them, with
  `--max-subagents` and `--autopilot` passed through. Autopilot is already started, so that skill's
  own start is skipped.
- **The open pull requests**: run `.claude/skills/pr-managing/SKILL.md` over the developer's open
  pull requests, with the request's actions and flags: review, address, fix CI and rebase as named,
  and land only where the request names land.

One cap binds both halves: the request's `--max-subagents`, or `review.parallel.maxSubagents` in
`pr-workflow.config.mts` where it names none. Running implementers and running `pr-managing` units
count against it together, so pass `pr-managing:plan` a cap lowered by the implementers running at
each call, and launch an implementer only where a slot is free after the plan's units.

## 3. Feed Each Draft Into the Operation Plan

As each implementer's draft pull request opens, add it to the run:

1. **Record ownership** with `pr-attention check <n>`, as `pr-managing` does for every pull request
   it is asked for.
2. **Add its review unit** as `--unit <n>:review` to the next `pr-managing:plan` call, after the
   units already given, so the plan's queue keeps its order.
3. **Plan again** with every running unit in `--running` and every finished one in `--done`, and
   start what the plan lists as starting now.

The self-review of a new draft is addressed by the plan's `address` unit, as with any of the
developer's own pull requests. A draft stays a draft: this skill marks none ready on its own, and a
step that would mark one ready runs only where the request names it.

Continue the `pr-managing` loop at each event until no unit is queued or running and
`issues-implementing` has no issue queued or running.

## 4. Ask Nothing Under Autopilot

Under autopilot, the developer is not asked. A question a skill needs still goes through
`AskUserQuestion`, worded under `.rule-library/workflow/questions-to-the-developer.md`, with the
recommended option marked `(Recommended)`, and the `autopilot-answers` hook answers it.

Where the hook denies the call, park each pull request the denial names:

- **Drop its queued units** from the next `pr-managing:plan` call, and start nothing the question
  would decide.
- **Record one status-board line** whose `--event` starts with `parked:` and carries the question.
- **Carry on** with every other pull request and issue.
- **Never ask the same question again** in another form.

A choice autopilot made is recorded everywhere it lands (a pull request body, a commit message, a
plan) as chosen by autopilot, never as the developer's decision.

## 5. Report

The report carries, in this order:

1. **Each issue**: its pull request with its number and state, or why none opened
2. **Each pull request**: the units that ran and each one's outcome, in `pr-managing`'s report form
3. **Under autopilot**: the decisions and parked questions `autopilot show` prints, each parked item
   with its question and recommended answer

```bash
yarn workspace @tooling/agents autopilot show --session "$CLAUDE_CODE_SESSION_ID"
```

Then release each pull request with `pr-attention release <n>`, and stop autopilot:

```bash
yarn workspace @tooling/agents autopilot stop --session "$CLAUDE_CODE_SESSION_ID"
```
