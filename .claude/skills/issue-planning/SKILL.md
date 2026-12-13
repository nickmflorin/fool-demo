---
name: issue-planning
description: >-
  Plan the implementation of an open issue in the conversation, then carry it out on the developer's
  word: read the issue and the code it touches, reply with a short plan (the change, the files and
  why, the tests, what is out of scope and the agent that takes each piece), revise it on each
  suggestion, and start nothing until the developer says to proceed. The session then launches the
  code and spec agents, sweeps the doc debt, commits, pushes and opens the draft pull request. Use
  when the developer says "read issue 1 and plan the implementation", "plan issue 12", "how would
  you implement this issue", "implement issue 12", or invokes /issue-planning. It writes no plan
  document, and "open a draft PR with a plan" is docs-writing-plan. It never reviews, marks ready or
  merges the pull request, which the pull request skills do.
argument-hint: '<issue number>'
---

# Plan an Issue, Then Implement It

The plan is a reply in the conversation, never a file or a comment on the issue. A request for a
draft pull request with a plan is `docs-writing-plan`'s. This session reads, plans, commits and
opens the pull request, and the agents the plan names write the code, the specs and the doc blocks.

## 1. Read

Read the issue, then the code and the specs it touches, per `.rule-library/discovery.md`:

```bash
gh issue view <number> --json number,title,body,labels,assignees
```

Survey the open pull requests, per `.rule-library/workflow/change-scope.md`. Where one already
closes the issue, say so in place of a plan. Change no file, create no branch and launch no writing
agent.

## 2. Reply With the Plan

End the turn on the plan, in this shape and short enough to read at a glance:

```markdown
**Plan for #12: <issue title>** (branch `feat/12-<slug>`, base `main`)

**Change**: <one or two sentences: what behaves differently afterwards>

**Files**

- `<path>`: <what changes and why, naming each export it adds or renames>

**Tests**

- `<spec path>`: <each behavior it pins>

**Out of scope**: <what the code seems to need and the issue does not ask for, or "nothing noticed">

**Agents**

- `planned-code-writer`: <the source files>
- `test-writer`: <the spec files>, at the same time
- `prose-writer`, through `ai-sweeping-doc-debt`: the doc blocks the code leaves owing
- `code-fixer`: a finding handed back, if there is one

Say what to change, or say proceed.
```

- **Branch**: the prefix is the commit type the change will carry, per
  `.rule-library/workflow/work-attribution.md`, and the slug is at most five words of the title.
- **Base**: the branch `.rule-library/workflow/integration-branch.md` finds, or the lower issue's
  branch where the developer asked for a stack.
- **Agents**: list only those the change needs. Where a spec cannot be written until the code
  exists, write "after the code" in place of "at the same time".
- **A design decision the issue leaves open** goes under an **Open question** heading above the last
  line, with a recommendation.

## 3. Revise Until the Developer Says Proceed

Answer a suggestion with the whole plan again, under a **Changed** heading that gives each change
one line, and mark each changed line `(changed)` or `(new)`. Where a suggestion would break
something, say so beside it.

Start nothing until the developer says to proceed. A suggestion is not that word. A request that
already said to carry the plan out is: post the plan, then go on in the same turn.

## 4. Carry the Plan Out

1. **Branch**: with no agent running, cut the branch in a worktree of its own and enter it, per
   `.rule-library/workflow/checkout-selection.md`. A stacked issue waits until the branch below it
   is pushed.
2. **Code and specs**: launch `planned-code-writer` and `test-writer` in one message where their
   files are disjoint. Brief each with its files and its part of the plan, per
   `.rule-library/workflow/subagent-dispatch.md`.
3. **Read the diff against the plan.** Send an existing spec the code made false to `test-writer`.
   Send a finding that an agent, the background judge or a stop check hands back to `code-fixer`,
   and make a fix of a few lines here.
4. **Doc debt**: run `ai-sweeping-doc-debt`, which starts the `prose-writer`.
5. **Commit and push**: commit by path with every check on, then push. No test suite runs before the
   push unless the developer asked for one.
6. **Pull request**: open a draft from `.github/pull_request_template.md` with
   `Closes #<number> (<what it is>)`, per `.rule-library/workflow/pr-descriptions.md`.

Work the plan did not name goes back to the developer as a change to the plan before it is written.

## 5. Report and Hand On

Reply with the pull request, each departure from the plan and each declaration left without a doc
block. Then run the pull request skills the developer asked for, such as `pr-self-reviewing`, and
none they did not.
