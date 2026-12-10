<!-- Generated from .rule-library/monorepo/guardrails/ci-superset.md by `yarn rules:build` — edit the library file, never this one. Rule body: 02250cd08609 -->

# CI Runs a Superset of What Runs Locally

A check exists locally wherever one of these runs it:

- **Every check that exists locally also runs in a workflow under `.github/workflows/`.**
- **A check is a checker, never a script.**
- **A step owes the check its verdict, so an advisory step runs nothing for this rule.**
- **A check that runs locally as a `:check` script, a git hook, a check runner step or a Claude Code hook that refuses a call owes CI a step that runs the same checker or reports the same finding.**

## Adding a Check Adds Its CI Step in the Same Change
- **A change that adds a check script, a hook that checks, or a cell of the check schedule adds the workflow step that runs the same checker, in the same change.**

## Local and CI Stay Decoupled
- **CI never runs the local runner, and the local runner never reads a workflow.**
- **A check CI runs is added to the local schedule only where running it locally earns its cost, and never because this rule asks for it.**

## What Enforces It
- **Never add an entry to `PendingCiChecks`, the checks no workflow runs today.**

Full rule: .rule-library/monorepo/guardrails/ci-superset.md
