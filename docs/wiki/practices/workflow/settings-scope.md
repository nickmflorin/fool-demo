<!-- Rule-sync: 7346240a877e -->

# Settings Scope

A change to Claude Code's configuration that a session makes for this repository lands in the
repository's `.claude/settings.local.json`, and never in the user-level settings unless the
developer names the global scope.

## Content

Claude Code reads its settings from three files, and each one reaches a different set of sessions.
This page argues why a session asked to change a permission, an environment variable, a hook, or
whether a skill or a plugin is enabled writes the narrowest of the three by default.

### What Belongs Here

This page sets which settings file a session writes when the developer asks for a configuration
change, and when the other two are written instead.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which checkout a session works in**: [Checkout Selection](./checkout-selection.md)
- **What a hook's mode switch does**: the hook overrides reference,
  `docs/wiki/reference/ai/settings/hooks/overrides.md`

## Whom Each Settings File Reaches

The three files form a ladder of reach, and the request decides which rung it means:

| File                          | A change reaches                          | Written                                         |
| ----------------------------- | ----------------------------------------- | ----------------------------------------------- |
| `.claude/settings.local.json` | This repository's sessions on one machine | By default, for every repository-scoped change  |
| `.claude/settings.json`       | Every contributor's sessions              | In a committed change meant for every machine   |
| `~/.claude/settings.json`     | Every repository's sessions on a machine  | Only where the developer names the global scope |

A request made inside this repository is about this repository unless it says otherwise, so the
local file is the default. It is the conventional per-machine location Claude Code reads beside the
committed file, and git ignores it, so nothing written there reaches another contributor. A session
in a worktree writes it through the `local-editing-files` skill, because the file lives in the main
checkout and Claude Code refuses a worktree session's edit to it.

## The Failure the Default Prevents

The user-level settings file under `~/.claude/` is read by every session on the machine, in every
repository. A permission, a disabled skill or a hook written there for this repository's sake
changes how sessions behave in every other repository too, and nothing in those repositories records
why. The developer meets the change later, in an unrelated project, as a skill that has gone missing
or a command that no longer prompts. Persistent memory, which also lives under `~/.claude/`, is not
a setting and sits outside this rule, so the memory write that
[Self-Improving Skills](./self-improving-skills.md) asks for stays allowed.

The committed `.claude/settings.json` fails in the other direction. A setting tuned for one machine
reaches every contributor through the next commit that carries it, so it changes only as a
deliberate committed change on a branch, where a reviewer sees it.

```text
Correct: the request to disable a skill writes the override to the repository's local settings.
  "Disable the report-drafting skill." -> .claude/settings.local.json

Disallowed: the same request writes the user-level file, and every other repository loses the skill.
  "Disable the report-drafting skill." -> ~/.claude/settings.json
```

## Alternatives Rejected

Two other defaults were weighed and rejected:

- **Ask which file every time**: a request that means the global scope already says so, so the
  question costs a turn and decides nothing the request did not.
- **Write the user-level file by default**: it saves repeating a setting across repositories, and
  that saving is the cost, because a change made for one repository silently reaches all of them.
