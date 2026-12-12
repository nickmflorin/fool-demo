---
name: issues-implementing
description: >-
  Turn open issues into draft pull requests: list the issues by number or by label, launch one
  isolated issue-implementer agent per issue under a shared cap, and open a draft pull request that
  closes each issue from the branch its implementer pushed, recording every step on the status
  board. Use when the developer says "implement these issues", "implement the ready issues", "turn
  the backlog into pull requests", "open draft PRs for issues", or invokes /issues-implementing; the
  backlog-working skill runs it beside pr-managing. It never marks a pull request ready, never
  reviews, addresses or merges one, which is pr-managing, and never comments on an issue.
argument-hint: '[numbers] [--label <label>] [--max-subagents <count>] [--autopilot]'
---

<!-- <--- DEMO ONLY ---> issues-implementing: implements labeled issues for an unattended run -->

# Implement Issues as Draft Pull Requests

This skill takes open issues and opens one draft pull request per issue. Each issue is implemented
by an `issue-implementer` agent in a worktree of its own, which commits and pushes a new branch, and
this session opens the draft pull request from that branch. The skill never marks a pull request
ready, never reviews, addresses, rebases or merges one, and never comments on an issue: what happens
to a draft once it opens is `pr-managing`'s.

The diagram shows the skill's steps, each arrow pointing from a step to the step that runs after it:

```text
/issues-implementing <numbers | --label> [--max-subagents] [--autopilot]
  Step 1   autopilot start, under --autopilot
  Step 2   list the issues, drop each one an open pull request already closes, find the base
  Step 3   record each issue queued ──▶ launch one issue-implementer per issue, up to the cap
  Step 4   on each report: pushed ──▶ open the draft pull request ──▶ record it
                           not pushed ──▶ record it parked
  Step 5   launch the next queued issue as each slot frees
  Step 6   report
```

## 1. Resolve the Request

The skill takes these arguments:

| Argument                  | What it sets                                      | Default                                                    |
| ------------------------- | ------------------------------------------------- | ---------------------------------------------------------- |
| `numbers`                 | The issues to implement                           | The label's open issues, unassigned or the user's          |
| `--label <label>`         | The label that selects issues where none is named | `ready`                                                    |
| `--max-subagents <count>` | The cap on running implementers                   | `review.parallel.maxSubagents` in `pr-workflow.config.mts` |
| `--autopilot`             | The run answers its own questions                 | Off                                                        |

Under `--autopilot`, start autopilot for this session unless this session already started it, as
`backlog-working` does before it runs this skill:

```bash
yarn workspace @tooling/agents autopilot start --session "$CLAUDE_CODE_SESSION_ID"
```

What autopilot answers and what it refuses is `.rule-library/workflow/autopilot.md`.

## 2. List the Issues and Find the Base

List the open issues with one read, and drop every entry that carries a `pull_request` key, since
the issues endpoint returns pull requests too:

```bash
gh api --paginate 'repos/{owner}/{repo}/issues?state=open&labels=<label>&per_page=100'
```

Which of the issues are taken depends on how the request selected them:

- **By label**: take an issue only where nobody is assigned or the signed-in user is among its
  assignees. `gh api user --jq '.login'` prints the signed-in user's login. Name each issue left out
  in the report, with its assignees.
- **By number**: read those issues instead, and drop any that is closed or is a pull request. An
  issue the request named is taken whoever is assigned to it.
- **Either way**: skip each issue that an open pull request already closes, and name it in the
  report with that pull request's number.

Find the base each branch is cut from and each pull request targets, per
`.rule-library/workflow/integration-branch.md`: the developer's one active integration branch where
there is one, and `main` otherwise. Where the developer has two or more active integration branches,
stop, change nothing, and name each one to the developer.

Stack one issue on another only where the request asks for it, as in "stack 10 on 9":

- **Its base is the other issue's branch**: the head branch of the open pull request that closes
  that issue, or the branch this run's implementer pushes for it.
- **It waits for that branch.** Where this run implements both issues, the stacked one stays queued
  until the other's report says it was pushed, and is parked where it was not.
- **A dependency an issue's text states, such as "Depends on #9", stacks nothing.** Name it in the
  report as a hint, so the developer can ask for the stack.

Each issue's branch is `feat/<issue>-<slug>`, where the slug is the issue's title in hyphen-case,
lowercase letters and digits only, cut to at most five words.

## 3. Launch the Implementers

Record each issue as queued on the status board. An issue has no pull request yet, so its entry is
keyed by the issue's number, which GitHub never reuses for a pull request:

```bash
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <issue> --issue <issue> --title "<issue title>" --operation implement \
  --step queued --queue <position> --event "queued"
```

Launch one `issue-implementer` per issue up to the cap, all in one message, each with worktree
isolation. The brief carries the issue's number, title and body with its acceptance criteria, the
base and the branch name:

```text
Agent(subagent_type="issue-implementer", isolation="worktree",
      prompt="Issue 424, 'Seat ordering'. Base: main. Branch: feat/424-seat-ordering.
              <the issue's body, acceptance criteria included, verbatim>")
```

As each one starts, record it as writing, with the agent's name as `--writer` and no `--queue`:

```bash
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <issue> --issue <issue> --operation implement --step writing \
  --writer <agent id or name> --event "implementer started"
```

`pr-managing:plan` refuses an `implement` unit, since an implement unit is an issue's and this skill
starts it. Keep the queue here, and give it no plan.

## 4. Open a Draft Pull Request From Each Report

Each implementer ends with one JSON object,
`{ issue, branch, head, pushed, left, specsMadeFalse, whys }`. Read it before anything else runs for
that issue.

### A Branch That Was Pushed

Where `pushed` is true, record the issue as pushing, then open the draft pull request through
`mcp__github__create_pull_request`. Load it with `ToolSearch` before the first call. Where the call
fails, fall back to `gh api` and say so in the same reply, per
`.rule-library/workflow/tool-selection.md`:

- **`draft`**: `true`
- **`base`**: the base step 2 found, which for a stacked issue is the other issue's branch
- **`head`**: the branch the report names
- **`title`**: a conventional commit, whose type states what the change did, such as
  `feat(roster): seat ordering`
- **`body`**: started from `.github/pull_request_template.md`, with `Closes #<issue>` as its first
  line, its guidance comments deleted, and each paragraph on one line, per
  `.rule-library/workflow/pr-descriptions.md`

A closing keyword links only where the base is the default branch, so a pull request based on an
integration branch or on another issue's branch keeps the `Closes` line and is linked from the
issue's Development panel as well.

Once it opens as pull request `<n>`, drop the issue's entry and record the pull request in its
place:

```bash
yarn workspace @tooling/agents pr-managing:status drop --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <issue>
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <n> --issue <issue> --title "<title>" --operation implement --step done \
  --event "draft pull request opened"
```

The implementer wrote no comment and no JSDoc block, and it committed its own work, so no doc-debt
sweep runs here. The report says that the prose is left to the pull request's review, and names each
declaration whose why the implementer reported.

### A Branch That Was Not Pushed

Where `pushed` is false, record the issue parked, with what the report's `left` list says, and open
nothing:

```bash
yarn workspace @tooling/agents pr-managing:status record --session "$CLAUDE_CODE_SESSION_ID" \
  --pull-request <issue> --issue <issue> --operation implement --step writing \
  --event "parked: <what the report left>"
```

A decision the report left goes in the final report. Under autopilot, a question about it goes
through `AskUserQuestion` with its recommended option marked, and a denial parks the issue as
`.rule-library/workflow/autopilot.md` sets out.

## 5. Launch the Next Queued Issue

As each implementer reports, its slot frees. Launch the first queued issue whose base exists, record
it as writing, and keep the queue in the order step 3 gave it until no issue is queued or running.

## 6. Report

The report is one line per issue: the pull request it opened with its number and base, or why none
opened (skipped because pull request `<n>` already closes it or because it is assigned to someone
else, or parked with the report's reason). It also names:

- **Each dependency an issue's text states**: with the issue it names, where the request asked for
  no stack
- **Each item an implementer left**: every entry of its `left` list
- **Each spec an implementer made false**: with the assertion and the behavior that replaces it
- **The prose left to review**: each declaration an implementer left bare, with its reported why
- **Under autopilot**: the choices `autopilot show` lists for this run, each as chosen by autopilot
