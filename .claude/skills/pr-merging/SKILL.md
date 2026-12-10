---
name: pr-merging
description: >-
  Merge one pull request by squash, only when the developer names the merge and only through the
  merge gate: ci-success and every other check passed on the current head, every piece of feedback
  answered, no conflict, no standing request for changes, the base's CI not failing, and the merge
  pinned to the head the gate read. Use when the developer says "merge this PR", "merge PR 123",
  "squash and merge it", or invokes /pr-merging; pr-landing calls it for its merge. --admin lets the
  merge through a missing or dismissed approval and never through a failing or pending check. It
  never merges a draft, never fixes, rebases or answers anything to clear the gate, which is
  pr-landing, and never merges several pull requests, which is pr-managing with the land action.
argument-hint: '[<pr-number>] [--admin] [--after <pr-number>]'
---

# Merging a Pull Request

This skill merges one pull request by squash, and only where the merge gate prints `ready`. The
developer's words name the merge. The skill never merges a draft, never fixes, rebases or answers
anything to clear a hold, and never merges several pull requests at once: taking one pull request
from wherever it stands to merged is `.claude/skills/pr-landing/SKILL.md`, and merging a set is
`.claude/skills/pr-managing/SKILL.md` with the `land` action.

## Arguments

The skill takes three arguments:

| Argument              | Meaning                                                             | Default                                |
| --------------------- | ------------------------------------------------------------------- | -------------------------------------- |
| `<pr-number>`         | The pull request to merge                                           | The pull request of the current branch |
| `--admin`             | Lifts the `review-required` hold, and admits the question of step 3 | Off                                    |
| `--after <pr-number>` | Holds the merge until the named pull request has merged or closed   | None                                   |

## 1. Resolve the Pull Request and Record the Ownership

Read the pull request with `mcp__github__pull_request_read` at `method: get`, and stop on a draft or
on a pull request that is not open. The session asked to merge the pull request owns its work, so
run the attention check, which records the ownership and prints the steps and obligations, and
proceed:

```bash
yarn workspace @tooling/agents pr-attention check <pr-number> --session "$CLAUDE_CODE_SESSION_ID"
```

## 2. Read the Merge Gate

Run the command below and read its first two lines, the verdict and the head:

```bash
yarn workspace @tooling/agents pr-merging:gate --pull-request <pr-number> [--admin] [--after <pr-number>]
```

The skill lists no hold. Each hold line says what clears it, and the generated table of
`docs/wiki/reference/workflows/pull-requests/landing-and-merging.md` holds the set.

## 3. Act on the Verdict

On `held`, merge nothing and report each hold line as printed. Fix, rebase and answer nothing.

The one exception is a question to the developer. Where the only hold's step is `ask` and the
invocation carries `--admin`, put the question with `AskUserQuestion`. The question names the
reviewer whose request for changes stands, what changed since, and where each reply sits. A yes
merges, and a no leaves the pull request held.

## 4. Merge Pinned to the Head

On `ready`, with no step between the gate and the call, load `mcp__github__merge_pull_request` with
`ToolSearch` and call it with `merge_method: squash` and `expectedHeadSha` set to the head the gate
printed.

Where the call fails for a reason other than a denial, the reply names the failed call and the
session falls back to `gh pr merge <pr-number> --squash --match-head-commit <head>`, as "A Failed
MCP Call Falls Back to the API, Announced" in `.rule-library/workflow/tool-selection.md` sets out.
The fallback adds `--admin` only where the invocation carried it. A merge refused because the head
moved reads the gate once more and never merges unpinned. A `workflow`-scope refusal is cleared by
`gh auth refresh -s workflow` and a restart of the session, which the reply says once.

## 5. After the Merge

Read the pull request again for its merged state and its squash commit, and confirm with
`mcp__github__issue_read` that each issue the pull request closes is closed. Report the squash
commit and the head the merged branch last had, which a pull request stacked above needs for its
rebase.

## 6. What the Skill Never Does

The skill never does any of the following:

- merges a draft, a held pull request or one the developer did not name
- overrides a pending or failing check
- merges by a method other than squash
- fixes, rebases or answers anything to clear a hold
- approves or dismisses a review
- re-runs a job
- deletes a branch or removes a worktree
