---
name: suppress
description: >-
  Suppresses an observation or a whole focus area so it is no longer raised, optionally still
  recording new sightings. Use when the developer says "stop raising this", "suppress this
  observation", "mute this focus area", "quiet this", or invokes /improve:suppress.
argument-hint: '[<observation id> | <focus area id>] [--no-record] [--until <YYYY-MM-DD|never>]'
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), AskUserQuestion
---

# Suppress

A suppressed observation is never raised at the end of a turn, never asked about by
`/improve:handle`, and never reported as "noticed another occurrence". It suppresses in one of two
modes: recording, where new sightings are still counted in the ledger, and not recording, where new
sightings are discarded. A suppressed focus area is listed in `improve.suppressedFocusAreas` in
`.claude/settings.local.json`; it still records and only stops being raised. The quieter of an
area's and an observation's setting wins. This skill calls
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"` and never edits a ledger file or a settings file itself.
The session id is `${CLAUDE_SESSION_ID}`.

## With an id

1. Decide what the id names. Run `show <id>`; if it finds no observation, run `focus show <id>`. If
   neither finds it, say so and stop.
2. For an observation, run
   `handle <id> --kind suppress --session ${CLAUDE_SESSION_ID} --until <date>|never [--no-record]`.
   The default is `--until never` and recording; add `--no-record` only when the arguments carry it.
3. For a focus area, run `focus suppress <id>`. Given `--no-record`, refuse and run nothing: not
   recording a whole area is turning it off, by removing its id from `improve.enabledFocusAreas` in
   `.claude/settings.local.json`. `--until` does not apply to an area either, so say it was ignored.
4. Report the result line the command printed.

## With no id

1. Run `list --status all --brief` and `focus list`. Keep the observations not already suppressed,
   then the enabled focus areas not already suppressed.
2. Show them as a numbered markdown checkbox list in the reply, one line each, the numbering running
   on from the observations into the areas:

   ```text
   - [ ] 1. full-rebuild-on-doc-edit — Documentation edits trigger a full rebuild [open]
   - [ ] 2. build-speed — Build speed [enabled]
   ```

3. Ask which numbers to suppress and whether the observations among them should keep recording.
   Recording is the default.
4. Act on each pick as in the steps above, using `--no-record` for the observations the developer
   asked to stop recording and never for an area. Report each result line.

<!-- illustrative-paths: .claude/settings.local.json -->
