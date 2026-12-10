---
description:
  "A change to Claude Code's permissions, environment variables, hooks or enabled skills and plugins
  lands in the repository's .claude/settings.local.json, never the user-level settings, unless the
  developer names the global scope"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/settings-scope.md -->

# Settings Scope

A change to Claude Code's configuration that a session makes for this repository lands in the
repository's `.claude/settings.local.json`.

- **A worktree session writes that file through the `local-editing-files` skill**, because Claude
  Code refuses a worktree session's edit to a file in the main checkout.
- **The change this rule places covers permissions, environment variables, hooks, and enabling or
  disabling a skill or a plugin.**
- **Never write `~/.claude/settings.json` or another user-level settings file unless the developer
  names the global scope in the request.** Persistent memory is outside this rule.
- **Change the committed `.claude/settings.json` only as a committed change on a branch, where the
  setting is meant for every contributor, never as a side effect of tuning one machine.**

The three settings files differ in whom a change reaches:

| File                          | A change reaches                          | Written                                         |
| ----------------------------- | ----------------------------------------- | ----------------------------------------------- |
| `.claude/settings.local.json` | This repository's sessions on one machine | By default, for every repository-scoped change  |
| `.claude/settings.json`       | Every contributor's sessions              | In a committed change meant for every machine   |
| `~/.claude/settings.json`     | Every repository's sessions on a machine  | Only where the developer names the global scope |

```text
Correct: the request to disable a skill writes the override to the repository's local settings.
  "Disable the report-drafting skill." -> .claude/settings.local.json

Disallowed: the same request writes the user-level file, and every other repository loses the skill.
  "Disable the report-drafting skill." -> ~/.claude/settings.json
```
