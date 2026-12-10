---
name: unsuppress
description: >-
  Lifts the suppression of an observation or a focus area so it is raised again. Use when the
  developer says "raise this again", "unsuppress this", "unmute this focus area", or invokes
  /improve:unsuppress.
argument-hint: '[<observation id> | <focus area id>]'
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), AskUserQuestion
---

# Unsuppress

This skill undoes `/improve:suppress`. It calls `node "${CLAUDE_PLUGIN_ROOT}/bin/improve"` and never
edits a ledger file or a settings file itself.

## With an id

1. Decide what the id names. Run `show <id>`; if it finds no observation, run `focus show <id>`. If
   neither finds it, say so and stop.
2. For an observation, run `reopen <id>`, which removes the suppression and returns it to the state
   it had before.
3. For a focus area, run `focus unsuppress <id>`, which removes its id from
   `improve.suppressedFocusAreas` in `.claude/settings.local.json`.
4. Report the result line the command printed.

## With no id

1. Run `list --status all --brief` and `focus list`. Keep the observations shown as `[suppressed]`
   or `[suppressed, not recording]`, then the focus areas listed as suppressed.
2. Show them as a numbered markdown checkbox list in the reply, one line each, the numbering running
   on from the observations into the areas:

   ```text
   - [ ] 1. full-rebuild-on-doc-edit — Documentation edits trigger a full rebuild [suppressed]
   - [ ] 2. build-speed — Build speed [suppressed]
   ```

3. Ask which numbers to unsuppress.
4. Act on each pick as in the steps above, and report each result line.

<!-- illustrative-paths: .claude/settings.local.json -->
