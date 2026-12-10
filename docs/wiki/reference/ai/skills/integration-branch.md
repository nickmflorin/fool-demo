# The `integration-branch` Skill

`integration-branch` manages the developer's one integration branch that stands between `main` and a
set of pull requests while `main` cannot take merges. It finds the branch, creates it, repoints pull
requests at it, names the base for new work and retires it. It never commits to or pushes to `main`,
never merges a pull request, and never deletes a branch without the developer's yes. Merging pull
requests into the branch, syncing it and landing it belong to
[integration-batch](./integration-batch.md), and the rule that bases new work on the branch is
[Integration Branch](../../../practices/workflow/integration-branch.md).

## When to Use the Skill

The skill is invoked as `/integration-branch`, or by a request such as "create an integration
branch" or "repoint my PRs at the integration branch". Its argument picks what it does, and every
mode first finds the active branch:

| Argument                          | What the skill does                                                                            |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| `status`, or none                 | Reports the active branch, its distance from `main`, its pull requests and stale branches      |
| `create <slug> [--from <branch>]` | Pushes `integration/<slug>` from its seed and opens its draft pull request to `main`           |
| `repoint [PRs]`                   | Changes the base of the developer's open pull requests from `main` to the active branch        |
| `base`                            | Names the base for new work: the developer's active branch, or `main` where none is active     |
| `retire [<branch>]`               | Moves the remaining pull requests back to `main` and deletes the branch on the developer's yes |

## Which Branch Is the Active Integration Branch

The skill writes the branch's name nowhere and finds it on every run. It lists the remote branches
under `integration/` and reads the open pull requests of each, drafts included, and an active branch
belongs to whoever opened its pull request into `main`. The developer is the signed-in GitHub user.
The diagram shows the test a listed branch takes:

```text
origin/integration/<slug>  ->  an open or draft pull request has it as head or base?
                                   no  -> stale: reported, never a base, never repointed at
                                   yes -> who opened its pull request into main?
                                              the developer -> the developer's active branch
                                              another login -> another developer's: reported
                                              no such pull request -> no owner: reported
```

Another developer's branch, or one with no owner, is never a default base and is never counted. A
run uses it only where the request names it. The count of the developer's active branches decides
what a run may do otherwise:

| The developer's active branches | What the skill does                                               |
| ------------------------------- | ----------------------------------------------------------------- |
| None                            | Runs `status`, `base`, `create` or a named `retire`, nothing else |
| One                             | Runs the requested mode against that branch                       |
| Two or more                     | Stops and names each branch with its pull requests                |

A stale branch, another developer's branch and a branch with no owner are named in every report.
Only `retire` acts on one, and only where the developer names it.

## How a New Integration Branch Becomes Active

A branch becomes active only once its draft pull request to `main` exists, and GitHub opens no pull
request from a branch level with its base. `create` therefore pushes the branch from a seed that
puts a commit on it before the draft opens, and pushes it without a checkout. Pushing the branch and
opening the draft are two halves that [integration-batch](./integration-batch.md) can call apart.
The seed decides what the branch carries and who starts it:

| Seed                   | What the branch carries                                         | Started by                             |
| ---------------------- | --------------------------------------------------------------- | -------------------------------------- |
| None                   | One empty commit on top of `origin/main`                        | `create <slug>`                        |
| `--from <branch>`      | The commits a branch of the developer's carries ahead of `main` | `create <slug> --from <branch>`        |
| A batch's first member | That member's squash, onto a branch pushed level with `main`    | The `integration-batch` skill's step 2 |

The `--from` seed refuses a branch that is level with or behind `origin/main`, another author's
branch, and a branch with an open pull request. The first-member seed opens the draft at once after
the squash, before any other pull request is retargeted, because until the draft exists another
session reads the branch as stale and bases its work on `main`. Where the branch carries the empty
commit, [integration-batch](./integration-batch.md) drops it before the branch lands.

## What a Repoint Changes

A repoint changes a pull request's base and nothing else: no branch is rebased and nothing is
pushed. The developer is the signed-in GitHub user, and the skill handles each kind of pull request
it meets as the table shows:

| Pull request                              | What happens to it                                         |
| ----------------------------------------- | ---------------------------------------------------------- |
| The developer's, based on `main`          | Repointed, a draft included                                |
| Stacked on another pull request           | Skipped, because it keeps its parent and the parent moves  |
| Held by another live session              | Handed to that session by message, under the session claim |
| Opened by another author                  | Repointed only where the developer names it                |
| The integration branch's own pull request | Skipped                                                    |

The session claim is the one [PR Session Claims](../../../practices/workflow/pr-session-claims.md)
sets, taken with the `pr-rebasing:streams` command that [pr-rebasing](./pr-rebasing.md) documents.
The report says whether the `pull_request.branches` list of `.github/workflows/ci.yml` holds the
integration branch, because CI starts no run for a pull request whose base is outside that list.

## How the Integration Branch Is Retired

`retire` runs after the branch's pull request to `main` has merged, or when the developer abandons
the branch. It repoints the pull requests still based on the branch back to `main`, asks before it
closes the branch's own pull request or deletes the remote branch, and removes the branch's
worktrees through the `worktrees-pruning` skill.
