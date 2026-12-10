---
name: init
description: >-
  Creates the improvement ledger for this repository and offers to wire its action skills. Use when
  the developer says "set up improve", "create the ledger", "initialize the improvement tracker", or
  invokes /improve:init.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *)
---

# Init

This skill creates the ledger and never edits a ledger file itself. Every write goes through the
command line tool.

1. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" init`.
2. If the command refuses, show its message to the developer, including the line to add to
   `.gitignore` when the path is not ignored, and stop. Do not create the directory by hand.
3. If it succeeds, tell the developer the ledger path it printed and that `/improve:focus new`
   defines the first focus area.
4. Ask whether to wire the action skills now. The keys are `plan`, `handoff`, `issue` and
   `background`. Each takes the name of a skill, and `null` leaves the action unset, which hides it
   from the choices `/improve:handle` offers.
5. For each key the developer names, run
   `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" config set actions.<name> <skill>`. If the developer
   describes where issues or pull requests are tracked, run
   `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" config set tracker "<their text>"`.
6. Finish with `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" config get` and show the result.
