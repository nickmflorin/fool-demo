---
name: backlog-working
description: >-
  Work the whole backlog in one session: plan every open issue carrying a label through
  issue-planning, implement each one as a draft pull request once the developer says proceed, then
  run pr-managing over the developer's open pull requests, the new drafts included, until no unit is
  queued or running. With --autopilot the request itself is the word to proceed, and the run asks
  the developer nothing. Use when the developer says "work the backlog", "implement the ready
  issues", "work every ready issue and my open PRs", "run the backlog unattended", or invokes
  /backlog-working. It never merges unless the request names the land action, never marks a draft
  ready on its own, and never starts or stops the run recorder.
argument-hint:
  '[--autopilot] [--label <label>] [--takeover <n> ...] [<actions>] [--parallel <mode>]
  [--max-subagents <count>] [--approve-fixes] [--fall-back] [--no-verify]'
---

<!-- <--- DEMO ONLY ---> backlog-working: conducts an unattended run over the backlog -->

# Work the Backlog

This skill is the conductor of a run over the backlog. It turns the labeled issues into draft pull
requests through `issue-planning`, one after another, and then runs `pr-managing` over the
developer's open pull requests and the new drafts, all from this one session, which owns every pull
request it touches. It merges only where the request names the land action, through `pr-merging`'s
gate, never marks a draft ready on its own, and never starts or stops the run recorder: a recorded
run is recorded by a separate `yarn workspace @larder/demo record run` process the operator starts.

The diagram shows the skill's steps, each arrow pointing from a step to the step that runs after it:

```text
/backlog-working [--autopilot] [--label] [pr-managing flags]
  Step 1   autopilot start, under --autopilot
  Step 2   list the issues ──▶ plan each one ──▶ proceed, from the developer or the --autopilot request
           ──▶ carry out one plan at a time, each ending in a draft pull request
  Step 3   pr-managing over the developer's open pull requests and the new drafts,
           until nothing is queued or running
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

## 2. Plan and Implement the Issues

List the open issues carrying the label, and drop every entry that carries a `pull_request` key,
since the endpoint returns pull requests too:

```bash
gh api --paginate 'repos/{owner}/{repo}/issues?state=open&labels=<label>&per_page=100'
```

Take an issue only where nobody is assigned or the signed-in user is among its assignees, and skip
one an open pull request already closes. The report names each issue left out, with the reason.

Plan each issue by steps 1 to 3 of `.claude/skills/issue-planning/SKILL.md`, all in one reply, and
wait for the developer to say proceed. Under `--autopilot` the request is that word, so post the
plans and go on. An **Open question** in a plan then goes through `AskUserQuestion`, per step 4.

Carry the plans out by step 4 of that skill, one issue at a time, because this session enters each
issue's worktree and never switches worktrees while an agent runs. Record each issue on the status
board as it is queued, as its code is being written and as its pull request opens, keyed by the
issue's number until then:

```bash
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <issue> --issue <issue> --title "<issue title>" --operation implement \
  --step <queued | writing> --event "<queued | writing>"
```

Once the issue's pull request `<n>` opens, drop the issue's entry and record the pull request:

```bash
yarn workspace @tooling/agents pr-managing:status drop --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <issue>
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <n> --issue <issue> --title "<title>" --operation implement --step done \
  --event "draft pull request opened"
```

## 3. Manage the Pull Requests

Leave the last issue's worktree, then run `.claude/skills/pr-managing/SKILL.md` over the developer's
open pull requests with the request's actions and flags: review, address, fix CI and rebase as
named, and land only where the request names land. Each new draft takes a `review` unit whatever the
request named, and its self-review is addressed as that of any of the developer's own pull requests.

A draft stays a draft: a step that would mark one ready runs only where the request names it.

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
