---
description:
  'CI runs a superset of what runs locally: every check that exists locally runs in a workflow, by
  checker and never necessarily by script, and CI never depends on the local runner'
paths:
  - '.github/workflows/*.yml'
  - '**/package.json'
  - '.husky/*'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.ci']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/guardrails/ci-superset.md -->

# CI Runs a Superset of What Runs Locally

- **Every check that exists locally also runs in a workflow under `.github/workflows/`.** The
  relation runs one way: a check CI runs need not run locally, and a check that runs locally always
  runs in CI.
- **A check is a checker, never a script.** ESLint runs locally as `eslint:changed`, and CI
  satisfies the rule by running ESLint in a command of its own. Script names are free to differ, and
  a checker that runs locally and nowhere in CI is the failure.
- **A step owes the check its verdict, so an advisory step runs nothing for this rule.** A step or
  job whose `continue-on-error` is anything but `false`, and a command ending `|| true`, pass
  whatever the checker found. Where a checker's backlog kept its step advisory, the step can block
  on the lines a pull request changed instead, as CI's CSpell step does.

A check exists locally wherever one of these runs it:

| Where the check runs locally                          | What CI owes it                             |
| ----------------------------------------------------- | ------------------------------------------- |
| A `:check` script in the root or a workspace manifest | A step that runs the script, or its checker |
| A git hook under `.husky/`                            | A step that runs the same checker           |
| The check runner, after an edit, at `Stop` or commit  | A step that runs the same checker           |
| A Claude Code hook that refuses a call on a finding   | A step that reports the same finding        |

- **A check that runs locally as a `:check` script, a git hook, a check runner step or a Claude Code
  hook that refuses a call owes CI a step that runs the same checker or reports the same finding.**

```yaml
# Correct: a finding fails the job, so the pull request is asked what the developer is asked.
- run: yarn exec cspell lint . --no-progress

# Disallowed: the step annotates the findings and passes, so the pull request is never asked.
- continue-on-error: true
  run: yarn exec cspell lint . --no-progress --no-exit-code
```

## Adding a Check Adds Its CI Step in the Same Change

- **A change that adds a check script, a hook that checks, or a cell of the check schedule adds the
  workflow step that runs the same checker, in the same change.**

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

- **CI never runs the local runner, and the local runner never reads a workflow.** They share
  checkers and nothing else. CI runs the whole scope at full fidelity and fixes nothing, except a
  checker whose verdict reads only the lines a pull request changed, which runs over the pull
  request's changed files and over the whole tree on a dispatch, as CI's CSpell step does.
- **A check CI runs is added to the local schedule only where running it locally earns its cost, and
  never because this rule asks for it.**

```yaml
# Correct: CI runs the checker itself, over the whole workspace.
- run: yarn workspace api eslint

# Disallowed: CI calls the script the local schedule uses, so its scope is whatever that script
# narrows to and a change to the local schedule changes what a pull request is held to.
- run: yarn workspace api eslint:changed
```

## What Enforces It

`yarn ci:check` fails on any script named `*:check`, in the root manifest or any workspace's, that
no workflow runs. A workflow runs a script by naming it, by running a root script that runs it, or
by running its entry point by path, in a step whose failure fails its job. `yarn ci:check` reads
script names alone, so a checker that runs locally from a hook or the check runner with no `:check`
script of its own is held to this rule by review. Two lists in `tooling/monorepo/src/config/ci.mts`
cover the rest:

- `EquivalentCiCommands`: the command CI runs a check's checker under, where that is not the check's
  own script
- **Never add an entry to `PendingCiChecks`, the checks no workflow runs today.** The list only
  shrinks, and an entry a workflow now runs fails the check until it is removed.
