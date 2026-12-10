---
name: integration-branch
description:
  Manage the developer's one active integration branch, the remote branch under integration/ whose
  open pull request into main the developer opened, found each time; another developer's branch is
  used only where the request names it. It reports the branch's status, creates it with a draft pull
  request to main (seeded by an empty commit on origin/main, by a branch the developer already has,
  or by a batch's first member), repoints the developer's open pull requests at it, resolves the
  base for new work and new pull requests, and retires it. Use when the developer says "create an
  integration branch", "repoint my PRs at the integration branch", "which integration branch is
  active", "what do I branch from", "retire the integration branch", or invokes /integration-branch.
  Merging pull requests into the branch, syncing it and landing it are integration-batch. It never
  touches main, never uses a stale branch, never deletes a branch without the developer's yes, and
  never keeps two of the developer's at once.
argument-hint:
  '[status | create <slug> [--from <branch>] | repoint [PRs] | base | retire [<branch>]]'
---

# Integration Branch

An integration branch stands between `main` and a set of pull requests while `main` cannot take
merges, such as during a code freeze or while CI cannot report. Pull requests are repointed at it
and merged into it, new work is cut from it, and one pull request lands it on `main` later. This
skill finds that branch, creates it, repoints pull requests at it, resolves the base for new work
and retires it.

The skill supports one active branch of the developer's at a time and writes its name nowhere. It
never commits to or pushes to `main`, never uses a stale branch as a base, and never deletes a
branch without the developer's yes. The rule that bases new work on the active branch is
`.rule-library/workflow/integration-branch.md`.

The argument picks the step that runs after step 1:

| Argument                          | Step                                                                                          |
| --------------------------------- | --------------------------------------------------------------------------------------------- |
| `status`, or none                 | 2, the report                                                                                 |
| `create <slug> [--from <branch>]` | 3, a new branch, seeded by an empty commit or by the named branch, and its draft pull request |
| `repoint [PRs]`                   | 4, the developer's pull requests moved onto the branch                                        |
| `base`                            | 5, the base for new work and a new pull request                                               |
| `retire [<branch>]`               | 7, the branch's pull requests moved back and it gone                                          |

## 1. Find the Active Integration Branch

Every mode starts by listing the remote branches under `integration/`, then reading the open pull
requests of each listed branch. The API's `state=open` covers drafts:

```bash
git fetch origin --prune
git for-each-ref --format='%(refname:short)' 'refs/remotes/origin/integration/*'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&base=integration/<slug>&per_page=100' --jq '.[].number'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:integration/<slug>&per_page=100' --jq '.[].number'
```

A listed branch is active only while an open or draft pull request has it as its head or its base. A
branch neither call returns a pull request for is stale, whatever the listing shows.

An active branch belongs to whoever opened its open or draft pull request into `main`. The developer
is the signed-in GitHub user, so read the login once and the author of each active branch's pull
request into `main`:

```bash
gh api user --jq '.login'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:integration/<slug>&base=main&per_page=100' --jq '.[].user.login'
```

An active branch with pull requests based on it and none into `main` has no owner. The diagram shows
the test each listed branch takes:

```text
origin/integration/<slug>  ->  an open or draft pull request has it as head or base?
                                   no  -> stale: reported, never a base, never repointed at
                                   yes -> who opened its pull request into main?
                                              the developer -> the developer's active branch
                                              another login -> another developer's: reported
                                              no such pull request -> no owner: reported
```

A branch of another developer's, or one with no owner, is never a default base and is never counted
below. Where the request names such a branch, it is `<integration>` for this run, whatever the
count. The count of the developer's active branches decides what follows otherwise:

- **None**: no integration branch of the developer's is active, so new work bases on `main`, and
  only `status`, `base`, `create` and a `retire` that names a branch proceed.
- **One**: that branch is active. In the steps below, `<integration>` is its name without the
  `origin/` prefix, such as `integration/consolidation`.
- **Two or more**: stop and name each one with its pull requests, because one at a time is the
  supported state.

Report every stale branch, every other developer's branch with its owner and every branch with no
owner by name in each mode. Only step 7 acts on a stale branch.

## 2. Report the Status of the Integration Branch

Report in one short block the active branch and its tip, the commits it is ahead of and behind
`origin/main`, its pull request against `main`, the open pull requests whose base is the branch, the
developer's open pull requests still based on `main`, each other developer's branch with its owner,
each branch with no owner, and each stale branch. The login step 1 read filters the developer's pull
requests:

```bash
git rev-list --left-right --count origin/main...origin/<integration>
gh api user --jq '.login'
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&base=main&per_page=100' --jq '.[] | select(.user.login == "<login>") | "\(.number)\t\(.draft)\t\(.title)"'
```

Where no branch of the developer's is active, the report says so and names `main` as the base for
new work.

## 3. Create the Integration Branch and Its Pull Request

Creating the branch takes two halves, pushing the branch and opening its draft pull request, and the
`integration-batch` skill can call each half on its own. Refuse where step 1 found an active branch
of the developer's, and refuse a slug any listed branch already carries, naming that branch. Both
refusals hold for every seed.

### Push the Branch From Its Seed

Every seed pushes `integration/<slug>` to the remote with no checkout, so `main` and every working
tree stay untouched. The seed decides what the branch carries when it is pushed, and three seeds
exist:

1. **No seed**: one empty commit on `origin/main`, for a `create <slug>` with no flag
2. **`--from <branch>`**: a branch of the developer's that already carries commits ahead of
   `origin/main`
3. **A batch's first member**: a branch level with `origin/main`, which the batch's first squash
   fills

#### No Seed: One Empty Commit

Create the remote branch from `origin/main` with one empty commit:

```bash
git fetch origin main
git commit-tree 'origin/main^{tree}' -p origin/main -m 'chore(tooling): open the <slug> integration branch'
git push origin <sha>:refs/heads/integration/<slug>
```

The empty commit exists because GitHub opens no pull request from a branch level with its base, and
a branch with no pull request is stale by the test in step 1. Open the draft pull request at once.

#### The `--from <branch>` Seed: Adopt a Branch That Carries Commits

The named branch must be the developer's own and have no open pull request, and it must carry
commits `origin/main` lacks. Refuse where it is level with or behind `origin/main`, naming why: a
branch with no commit of its own could open no pull request, which leaves it stale. Refuse too where
it is another author's or has an open pull request, naming which. The commands below read the
branch's distance from `origin/main` and its open pull requests:

```bash
git fetch origin main
git rev-list --left-right --count origin/main...<branch>
gh api --paginate 'repos/{owner}/{repo}/pulls?state=open&head={owner}:<branch>&per_page=100' --jq '.[].number'
```

The second count the first command prints is the commits the branch carries ahead of `origin/main`,
and a zero there is the refusal. Push the branch as `integration/<slug>`, with no empty commit, then
open the draft pull request. A local branch already named `integration/<slug>` is pushed as it is:

```bash
git push origin <branch>:refs/heads/integration/<slug>
```

#### A Batch's First Member

This seed runs only from step 2 of `.claude/skills/integration-batch/SKILL.md`, never from a
developer's argument. Push the branch level with `origin/main`, with no empty commit:

```bash
git fetch origin main
git push origin origin/main:refs/heads/integration/<slug>
```

The batch then retargets its first member at the branch and squashes it, and opens the draft pull
request at once after that squash, before it retargets any other pull request. Between the squash
and the draft, another session that looks reads the branch as stale and bases its work on `main`,
which is why the draft opens before anything else. `.rule-library/workflow/integration-branch.md`
admits that one retarget at a branch with no pull request, and no other.

### Open the Draft Pull Request

Open the pull request as a draft, with the title and body
`.rule-library/workflow/pr-descriptions.md` sets, built from `.github/pull_request_template.md`:

```text
mcp__github__create_pull_request   head: integration/<slug>   base: main   draft: true
```

The branch is active from the moment that pull request exists, whatever its seed, and the step is
not done before then. Where the create call fails, retry it before anything else, and name the
branch in the report as pushed with no pull request where the retry fails too. Until the pull
request opens, every other session reads the branch as stale and bases its work on `main`.

The report says that new work now bases on the branch, per
`.rule-library/workflow/integration-branch.md`. Where the branch carries the empty commit, the
`integration-batch` skill removes it before the branch lands.

## 4. Repoint Pull Requests at the Integration Branch

This step needs an active branch. Repoint every open pull request of the developer whose base is
`main`, drafts included, or only the pull requests named. A pull request another author opened is
repointed only where the developer names it.

Skip each of these, and list it as skipped with its reason:

- **A pull request whose base is not `main`**: a stacked pull request keeps its parent as its base,
  and the parent is repointed instead.
- **A pull request whose head is the integration branch itself.** A base change is a change to the
  pull request, and the session asked to repoint owns it. Before each repoint, run the attention
  check for that pull request, which records the ownership and prints the steps and obligations, and
  proceed:

```bash
yarn workspace @tooling/agents pr-attention check <n> --session "$CLAUDE_CODE_SESSION_ID"
```

Each repoint is one call, loaded with `ToolSearch` first:

```text
mcp__github__update_pull_request   pullNumber: <n>   base: <integration>
```

Nothing is rebased by this step. A pull request whose head conflicts with the branch shows the
conflict on GitHub, and `.claude/skills/pr-rebasing/SKILL.md` rebases it onto the branch on the
developer's request. A local branch with no pull request is repointed only when the developer asks,
from its own worktree:

```bash
git rebase --onto origin/<integration> origin/main <branch>
```

Read the `pull_request.branches` list of `.github/workflows/ci.yml` and say in the report whether it
holds the integration branch, because CI starts no run for a pull request whose base is outside that
list. Report a table of pull request number, title, old base and new base.

## 5. Resolve the Base for New Work

The base for a new branch and a new pull request is `origin/<integration>` while one branch of the
developer's is active or the request names one, and `origin/main` otherwise. A rebase and a review
diff of a pull request that already exists use that pull request's own base. Print the base and the
two commands that use it, and cut nothing unless the developer asked for the branch:

```bash
git worktree add .claude/worktrees/<name> -b <branch> --no-track origin/<integration>
git diff origin/<integration>...HEAD
```

`.rule-library/workflow/integration-branch.md` and `.rule-library/workflow/checkout-selection.md`
hold the requirement, with the `timeout` the cut takes and the `EnterWorktree` call that follows it.
A stacked pull request keeps its parent as its base.

## 6. Merging Into, Syncing and Landing the Integration Branch

Merging pull requests into the integration branch, syncing it with `main`, marking its pull request
ready and landing it on `main` belong to `.claude/skills/integration-batch/SKILL.md`. Run that skill
for each of those requests, and never merge from this one.

## 7. Retire the Integration Branch

Retire runs after the branch's pull request to `main` has merged, or when the developer abandons the
branch. It takes the developer's active branch, or a branch the developer names, and it retires a
stale branch, another developer's branch or a branch with no owner only by name. GitHub may already
have deleted a merged branch and moved the pull requests based on it onto `main`, so read what is
left before each item:

1. Repoint every open pull request still based on the branch back to `main`, by step 4 with the two
   bases swapped, its attention check included.
2. Where the branch's own pull request is still open, ask the developer whether to close it, and
   close it only on a yes.
3. Ask the developer before deleting the remote branch, since the deletion cannot be undone from the
   session, and run the command below only on a yes.
4. Remove the branch's worktrees through `.claude/skills/worktrees-pruning/SKILL.md`.

```bash
git push origin --delete <integration>
```

The report names each pull request moved back to `main`, whether the branch was deleted, and that
new work bases on `main` again.
