<!-- Rule-sync: 02250cd08609 -->

# CI Runs a Superset of What Runs Locally

Every check that exists locally also runs in CI, by checker and never necessarily by script, and CI
never depends on the check runner, the agent hook that runs the checkers locally.

## Content

A repository checks its code in two places for two different reasons. The local checks exist to be
fast: they run on the files that changed, they prefer the variant that needs no type program, and
they fix what has a fixer, so a finding reaches its author while the edit is still in front of them.
CI exists to be complete: it is the last check before `main`, it runs for every contributor and
every tool, and nothing after it catches what it missed.

Those two purposes fix the relation between them. A check that runs only locally is a check some
pull requests never meet. These are some of the cases that skip it:

- A commit made with `--no-verify`
- A change written in an editor with no agent hooks
- A contributor on a machine whose
  [check schedule](../../../reference/workflows/checks/schedule/index.md) (the per-machine table of
  which checker the check runner runs at each trigger) has a cell turned off

Each of these reaches `main` unchecked, and the check then fails for the next person who runs it
locally, on code they did not write. So CI is the superset. Everything local is in it, and it may
hold more.

### What Belongs Here

This page sets which checks CI owes a step to, how the local and CI sides stay independent of one
another, and which check holds CI to the rule.

### What Does Not

Two neighboring subjects have pages of their own:

- **When each checker runs locally, and what a finding does to a turn**:
  [Verification Commands](../../workflow/verification-commands.md)
- **Where a checker's configuration lives**: [ESLint](./eslint.md) and [Prettier](./prettier.md)

## Every Check That Exists Locally Runs in CI

Every check that exists locally also runs in a workflow under `.github/workflows/`. The relation
runs one way: a check CI runs need not run locally, and a check that runs locally always runs in CI.

A check is a **checker**, never a script. ESLint runs locally in three ways:

- As `eslint:changed`
- As the fixer at the end of an agent turn, the hook event named `Stop`
- Through the check runner at a commit

CI satisfies this rule by running ESLint in a command of its own. The script names are free to
differ, and usually should. What may not happen is a checker that runs locally and nowhere in CI.

A check exists locally wherever one of these runs it:

| Where the check runs locally                          | What CI owes it                             |
| ----------------------------------------------------- | ------------------------------------------- |
| A `:check` script in the root or a workspace manifest | A step that runs the script, or its checker |
| A git hook under `.husky/`                            | A step that runs the same checker           |
| The check runner, after an edit, at `Stop` or commit  | A step that runs the same checker           |
| A Claude Code hook that refuses a call on a finding   | A step that reports the same finding        |

### An Advisory Step Runs Nothing

A step owes the check its verdict, so an advisory step runs nothing for this rule. A step or a job
whose `continue-on-error` is anything but `false`, and a command ending `|| true`, pass whatever the
checker found. A step like that is a reasonable thing to have, since it annotates a pull request
without blocking someone else's unrelated change while a backlog is worked down, but it leaves the
check failing locally and passing the pull request, and that is the gap this page closes. Where a
checker's backlog is what kept its step advisory, the step can block on the lines a pull request
changed instead, as CI's CSpell step does.

```yaml
# Correct: a finding fails the job, so the pull request is asked what the developer is asked.
- run: yarn exec cspell lint . --no-progress

# Disallowed: the step annotates the findings and passes, so the pull request is never asked.
- continue-on-error: true
  run: yarn exec cspell lint . --no-progress --no-exit-code
```

## Adding a Check Adds Its CI Step in the Same Change

A change that adds a check script, a hook that checks, or a cell of the check schedule adds the
workflow step that runs the same checker, in the same change. A step added later is a step that
depends on someone remembering, and the script reads as finished without it: it has a name, it
passes, and nothing about it says no pull request runs it.

```text
Correct: the script and the step that runs it arrive together.
  tooling/monorepo/package.json     "slots:check": "node src/scripts/validate-slots.mts"
  package.json                      "slots:check": "yarn workspace @tooling/monorepo slots:check"
  .github/workflows/ci.yml          - run: yarn slots:check

Disallowed: the script exists, a developer runs it when they think to, and no pull request does.
  tooling/monorepo/package.json     "slots:check": "node src/scripts/validate-slots.mts"
  package.json                      "slots:check": "yarn workspace @tooling/monorepo slots:check"
```

## Local and CI Stay Decoupled

CI never runs the check runner, and the check runner never reads a workflow. The two share checkers
and nothing else: the local side narrows to what changed, prefers the fast variant and fixes what
has a fixer, and CI runs the whole scope at full fidelity and fixes nothing.

One checker narrows in CI without giving that up. Where a step's verdict reads only the lines a pull
request changed, as CSpell's publisher does with `--fail-on-changed-lines`, a finding in any other
file can never fail the pull request, so scanning the rest of the tree buys no verdict. That step
runs over the pull request's changed files, and over the whole tree on a dispatch. The narrowing is
CI's own, decided from what the verdict reads, and never one inherited from the local schedule, and
it cuts the step's time on a pull request to a small fraction of a whole-tree scan.

The tempting shortcut is to satisfy the superset by having CI call whatever runs locally. That makes
the superset true by construction and gives up what CI is for. The local schedule is tuned per
machine and narrowed for speed, so a CI that calls it inherits each narrowing, and a change made to
speed up a developer's commit quietly changes what every pull request is held to.

```yaml
# Correct: CI runs the checker itself, over the whole workspace.
- run: yarn workspace api eslint

# Disallowed: CI calls the script the local schedule uses, so its scope is whatever that script
# narrows to and a change to the local schedule changes what a pull request is held to.
- run: yarn workspace api eslint:changed
```

The superset runs one way because the local schedule is tuned for speed rather than completeness. A
check CI runs is added to the local schedule only where running it locally earns its cost, and never
because this page asks for it.

## What Enforces It

`yarn ci:check` reads every script whose name ends in `:check`, in the root manifest and in every
workspace's, and fails on one no workflow runs. A workflow runs a script by naming it, by running a
root script that runs it, or by running its entry point by path, in a step whose failure fails its
job. Two lists in `tooling/monorepo/src/config/ci.mts` cover the rest:

- **`EquivalentCiCommands`**: the command CI runs a check's checker under, where that is not the
  check's own script
- **`PendingCiChecks`**: the checks no workflow runs today. The list only shrinks: never add an
  entry, and an entry a workflow now runs fails the check until it is removed.

The check reads script names alone. A checker that runs locally from a hook or from the check
runner, with no `:check` script of its own, is held to this rule by review, the half of the rule a
manifest cannot show.
