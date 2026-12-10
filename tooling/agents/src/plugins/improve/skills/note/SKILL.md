---
name: note
description: >-
  Stages an observation the developer names as a candidate, matching it against existing
  observations first. Use when the developer says "note that ...", "log this as an observation",
  "add this to the improvement list", or invokes /improve:note, with --log to write it to the ledger
  at once.
argument-hint: <what was noticed> [--log]
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *)
---

# Note

This skill runs the capture steps of the injected protocol on request. It never raises anything
mid-task and never edits a ledger file.

1. Take the developer's text as the observation. Run
   `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" focus list` and pick the focus area whose `watch`
   paragraph the text fits. Read its `not` paragraph and examples with `focus show <id>`. If no
   active area fits, say so in one sentence and stop.
2. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" list --focus <id> --brief --status all` and decide
   whether an existing observation, in any status, describes the same problem. Two sightings of one
   problem are one observation.
3. State the choice in one line, either the matching id or a new kebab-case slug, and continue
   unless the developer objects.
4. Run
   `node "${CLAUDE_PLUGIN_ROOT}/bin/improve" candidate add --session ${CLAUDE_SESSION_ID} --focus <id> [--match <existing-id>] --title "<one line>" --description "<two to five sentences>" --details '<json of the measurements and paths in the text>'`.
5. Under the default `log: auto`, the command has already written the candidate to the ledger and
   printed the observation id, so nothing more is needed. If the `log` setting is `manual` and the
   arguments include `--log`, run `candidate promote` on the candidate key the command printed, so
   the observation enters the ledger at once.
6. Report the candidate key and, when promoted, the observation id.
