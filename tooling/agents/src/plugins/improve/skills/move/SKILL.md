---
name: move
description: >-
  Moves an observation to another focus area, or to a new one it creates first, defaulting to the
  observation this session staged last. Use when the developer says "move that to <area>", "that
  belongs in <area>", "put it under a new focus area", or invokes /improve:move.
argument-hint: '[<observation id>] [--focus <area id>]'
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), AskUserQuestion
---

# Move

This skill puts an observation under a different focus area. It calls
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"` and never edits a ledger file itself. The session id is
`${CLAUDE_SESSION_ID}`.

1. Resolve the observation. Take the id the arguments give. Without one, run
   `candidate list --session ${CLAUDE_SESSION_ID} --json` and take the last candidate, promoted or
   not: its `observation`, or its `match` where it was not promoted. Where the last candidate has
   neither, run nothing, and say that the observation's id must be passed, as
   `/improve:move <observation id>`. An older candidate is never the fallback.
2. Resolve the destination. Take `--focus` where the arguments give it. Otherwise run `focus list`,
   show each active area on one line with "a new area" as the last choice, and ask which one the
   observation moves to.
3. For a new area, create it with the `new` steps of the focus skill (`/improve:focus new`), then
   continue with its id.
4. Run `move <id> --focus <area>` and report the result line it printed. Say that the move also
   repointed the `focus` of every session candidate that names the observation.
