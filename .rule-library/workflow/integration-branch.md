---
description:
  "An integration branch is a remote branch under integration/ that an open or draft pull request
  has as its head or base; a session finds it each time, takes as its default base only a branch
  whose pull request into main the developer opened, treats a branch with no such pull request as
  not existing, and stops where two or more of the developer's are active"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.commits']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/integration-branch.md -->

# Integration Branch

An integration branch stands in for `main` while `main` cannot take merges. Find it each time it is
needed, and never write its name into a rule, a skill or a plan.

## Finding the Active Integration Branch

- **List the remote branches under `integration/` after a fetch that prunes.**

```bash
git fetch origin --prune
git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/integration/*'
```

- **A listed branch is active only while an open or draft pull request has it as its head or its
  base.** Check each listed branch with both calls, where `state: open` covers drafts:

```bash
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:integration/<slug>&per_page=100' --jq '.[].number'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&base=integration/<slug>&per_page=100' --jq '.[].number'
```

- **A listed branch with no such pull request is stale and is treated as not existing, whatever the
  listing shows.** It is reported to the developer, is never used as a base, and is never the branch
  a pull request is repointed at.
- **The one exception is a batch's first member**, which is retargeted at the branch the same step
  of `.claude/skills/integration-batch/SKILL.md` pushed. That skill opens the branch's draft pull
  request at once after the member merges, and no other pull request is repointed at the branch
  before the draft exists.

```text
Correct: the listed branch is the head of a draft pull request, so new work is cut from it.
  origin/integration/consolidation   head of a draft pull request
  git worktree add .claude/worktrees/retry-budget -b feat/retry-budget --no-track origin/integration/consolidation

Disallowed: the listed branch is named by no open or draft pull request, and is used as a base.
  origin/integration/consolidation   no open or draft pull request
  git worktree add .claude/worktrees/retry-budget -b feat/retry-budget --no-track origin/integration/consolidation
```

- **An active branch is the developer's where the developer, the signed-in GitHub user, opened its
  open or draft pull request into `main`.** Read the login and that pull request's author:

```bash
gh api user --jq '.login'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:integration/<slug>&base=main&per_page=100' --jq '.[].user.login'
```

- **An active branch with pull requests based on it and none into `main` has no owner.** It is
  nobody's default base, and is reported to the developer.
- **Another developer's branch, or one with no owner, is never a default base.** It is reported, it
  is `<integration>` only where the developer names it in the request, and otherwise new work starts
  from `origin/main` and its pull request targets `main`.
- **Find the branch again immediately before opening a pull request**, with the fetch and the calls
  above, whatever the session found earlier.
- **The `rule-reminder` hook holds a session's first pull request create on this rule and names the
  integration branches the checkout's last fetch listed.** The repeat passes, and `PR_RULES_MODE`
  takes `deny`, the default, `warn` or `off`.
- **One of the developer's integration branches is active at a time.** The count of the developer's
  active branches decides what the session does, and no other developer's branch is counted:

| The developer's active branches | What the session does                                                 |
| ------------------------------- | --------------------------------------------------------------------- |
| None                            | Bases work on `main`, as every other rule says                        |
| One                             | Treats that branch, `<integration>` in this rule, as the active one   |
| Two or more                     | Stops, changes nothing, and names each active branch to the developer |

## What an Active Integration Branch Means

- **Where new work is cut from, and which branch its pull request targets, while an integration
  branch is active is `docs/wiki/practices/workflow/checkout-selection.md`'s.**
- **A pull request already based on an integration branch, whoever's it is, keeps that base**, and a
  review diff or a rebase of it uses that base, which is the baseline
  `docs/wiki/practices/workflow/change-scope.md` names.
- **CI runs no check on a pull request based on an integration branch.** CI runs a pull request only
  where its base is in the `pull_request.branches` list of `.github/workflows/ci.yml`, which holds
  `main` alone by design.
- **A session that opens or pushes to a pull request based on an integration branch never tells the
  developer that CI will check it.** The first run that judges that work is the integration pull
  request's, once it is marked ready.
- **Creating the branch, repointing pull requests at it and retiring it go through
  `.claude/skills/integration-branch/SKILL.md`.**
- **Merging pull requests into it, syncing it with `main` and landing it on `main` go through
  `.claude/skills/integration-batch/SKILL.md`**, each on the developer's word for that step.
- **The branch reaches `main` only through the pull request that skill lands.**
