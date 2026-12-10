<!-- Rule-sync: 5bf620ba71a2 -->

# Integration Branch

An integration branch stands in for `main` while `main` cannot take merges, and a session finds the
active one each time rather than reading its name from a page.

## Content

Merging several pull requests into `main` one at a time rebases, re-checks and re-fixes every
remaining one after each merge, and a `main` under a code freeze or without a reporting CI takes no
merge at all. An integration branch gathers that work on one branch, so the pull requests merge into
it, new work branches from it, and a single pull request lands it on `main` later. This page argues
what makes a branch an integration branch and why only one of the developer's is active at a time.

### What Belongs Here

This page sets how a session finds the active integration branch, which active branch is the
developer's own and so a default base, what it does with a stale one, what it does where none or
several of the developer's are active, and which skills change the branch.

### What Does Not

Three neighboring subjects are covered elsewhere:

- **Which branch new work is cut from and which branch its pull request targets**:
  [Checkout Selection](./checkout-selection.md)
- **The baseline a diff or a rebase is measured against**: [Change Scope](./change-scope.md)
- **The steps that create, fill, sync, land and retire the branch**: the `integration-branch` and
  `integration-batch` skills

## Finding the Active Integration Branch

The branch's name is written nowhere. A name in a rule, a skill or a plan outlives the branch it
names, and the next branch then has to be chased through every page that copied the last one.
Discovery costs one fetch and one listing, and it answers for whichever branch exists today:

```bash
git fetch origin --prune
git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/integration/*'
```

The fetch prunes because a remote-tracking ref survives the deletion of its branch, and a listing
read without it reports branches that are gone.

### An Open or Draft Pull Request Makes a Branch Active

A listed branch is active only while an open or draft pull request has it as its head or its base.
Both directions count: the branch's own pull request to `main` has it as head, and a member waiting
to merge into it has it as base. The check is two calls for each listed branch, where `state: open`
covers drafts:

```bash
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:integration/<slug>&per_page=100' --jq '.[].number'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&base=integration/<slug>&per_page=100' --jq '.[].number'
```

The `head` filter takes the owner before the branch name, and GitHub does not filter on a name
written without one, so a stale branch would then read as active.

The pull request is the test because the listing alone cannot tell a branch in use from one left
behind. A branch that landed and was never deleted still sits under `integration/`, and work cut
from it starts from a tip `main` has since moved past and opens a pull request against a branch
nothing will ever land.

### A Stale Integration Branch

A listed branch with no open or draft pull request is stale and is treated as not existing, whatever
the listing shows. It is reported to the developer, who decides whether to delete it, and it is
never used as a base and never the branch a pull request is repointed at, apart from a batch's first
member.

```text
Correct: the listed branch is the head of a draft pull request, so new work is cut from it.
  origin/integration/consolidation   head of a draft pull request
  git worktree add .claude/worktrees/retry-budget -b feat/retry-budget --no-track origin/integration/consolidation

Disallowed: the listed branch is named by no open or draft pull request, and is used as a base.
  origin/integration/consolidation   no open or draft pull request
  git worktree add .claude/worktrees/retry-budget -b feat/retry-budget --no-track origin/integration/consolidation
```

#### The First Member of a Batch Is Retargeted Before the Draft Exists

One retarget at a stale branch is allowed. The `integration-batch` skill can open a new branch from
its first member: it pushes the branch level with `main`, retargets that member at it, squashes the
member, and opens the branch's draft pull request at once after that squash. No other pull request
is repointed at the branch before the draft exists.

The alternative opens the branch with an empty commit, so that its draft can exist before any member
does, and that commit has to be dropped before the branch lands. Dropping it rewrites a branch other
pull requests are based on, and every session working on one of them then has to replay its work
onto the rewritten tip. Opening the branch from its first member leaves no such commit. The cost is
the short time between the squash and the draft, in which another session that looks reads the
branch as stale and bases its work on `main`, which is why the draft opens before anything else.

### Only the Developer's Own Branch Is a Default Base

An active branch is the developer's where the developer, the signed-in GitHub user, opened its open
or draft pull request into `main`. The author of that pull request is the owner, and the session
compares it with its own login:

```bash
gh api user --jq '.login'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:integration/<slug>&base=main&per_page=100' --jq '.[].user.login'
```

Only an owned branch of the developer's is a default base. A teammate's branch, or an active branch
with pull requests based on it and none into `main`, is reported and never chosen on the session's
own. It becomes the base only where the developer names it in the request; otherwise new work starts
from `origin/main` and its pull request targets `main`.

A teammate's batch is the teammate's to land, and a branch cut from it inherits its fate. When that
batch lands on `main`, GitHub retargets every pull request based on the integration branch at
`main`, and each one then carries the batch's commits as foreign history it never meant to hold. CI
never runs on a pull request based on an integration branch either, so the work goes unchecked until
a batch it does not belong to is marked ready. A branch with no pull request into `main` has no
owner to decide when it lands, so it is nobody's default.

```text
Correct: the active branch's pull request into main is a teammate's, so the work starts from main.
  origin/integration/consolidation   pull request into main opened by another developer
  git worktree add .claude/worktrees/retry-budget -b feat/retry-budget --no-track origin/main

Disallowed: the teammate's branch is taken as the base though the request never named it.
  origin/integration/consolidation   pull request into main opened by another developer
  git worktree add .claude/worktrees/retry-budget -b feat/retry-budget --no-track origin/integration/consolidation
```

### The Branch Is Found Again Before a Pull Request Opens

A session finds the active branch again immediately before it opens a pull request, whatever it
found earlier. A branch can become active, or be retired, while a session works, and a session that
trusts its first look then opens its pull request against `main`, where the work merges around the
batch it belonged in, or against a branch that has since landed.

The `rule-reminder` hook holds a session's first pull request create on this rule, as it does on the
rules for attribution, the trial merge and the description, and the hold names the integration
branches the checkout's last fetch listed. The hook reads no pull request, so a listed branch can be
stale and a branch pushed since the fetch is missing, which is why the hold asks for the fetch and
the calls and never names a base itself. The hold is raised once per session, so a session that
opens a second pull request later re-runs the discovery on the rule's word alone.

### One of the Developer's Integration Branches Is Active at a Time

The count of the developer's own active branches decides what the session does:

| The developer's active branches | What the session does                                                 |
| ------------------------------- | --------------------------------------------------------------------- |
| None                            | Bases work on `main`, as every other rule says                        |
| One                             | Treats that branch as the active one                                  |
| Two or more                     | Stops, changes nothing, and names each active branch to the developer |

One is the supported state because every step that reads the branch reads it by discovery. With two
active, a new pull request has no rule for which one it targets, and a session that picked one would
send work to a branch the developer may not have meant. Stopping costs one reply, and the developer
is the only one who knows which branch is the mistake. A teammate's branch is never counted, since
it is never a default base, so a teammate opening a batch never stops another developer's session.

## What an Active Integration Branch Means

An active integration branch changes four things, and each is owned by the page, the skill or the
file that governs it:

- **Where new work starts**: work that would be cut from `origin/main` is cut from the developer's
  active branch and its pull request targets that branch, which
  [Checkout Selection](./checkout-selection.md) states once so that no second page can drift from
  it.
- **What a diff or a rebase is measured against**: a pull request already based on an integration
  branch, whoever's it is, keeps that base and is compared with and rebased onto it, which is the
  baseline [Change Scope](./change-scope.md) names. Ownership decides only where new work starts,
  and moving an existing pull request's base would carry or drop commits its author never chose.
- **Whether CI checks the work**: CI runs a pull request only where its base is in the
  `pull_request.branches` list of `.github/workflows/ci.yml`, which holds `main` alone by design, so
  a pull request based on an integration branch gets no run, and the first run that judges its work
  is the integration pull request's, once that is marked ready. The rule states it because a session
  that expects a run tells the developer one will follow such a push, and the developer then decides
  on a run that never comes.
- **Who changes the branch**: creating it, repointing pull requests at it and retiring it go through
  `.claude/skills/integration-branch/SKILL.md`, and merging pull requests into it, syncing it with
  `main` and landing it on `main` go through `.claude/skills/integration-batch/SKILL.md`, each on
  the developer's word for that step.

The branch reaches `main` only through the pull request the `integration-batch` skill lands. The
skills own those steps because each one rewrites or merges a branch other pull requests are based
on, and a rebase or a merge run by hand skips the messages that tell the sessions on those pull
requests to follow.
