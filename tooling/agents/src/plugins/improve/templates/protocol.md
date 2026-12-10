## Improvement observations (plugin: improve)

While you work, watch for anything the focus areas below describe. When you notice one:

1. Finish the step you are on. Never stop, ask or mention it mid-task.
2. Match it to tracked work: run `{{cli}} list --focus <id> --status all`, pick the matching
   observation (any status) or a new kebab-case slug. A new one goes under the area whose watch
   paragraph describes it. Where none fits and it will recur, stage it under the closest and, in the
   reply, say in one line where it went and why, and propose `/improve:focus new` with an id, a name
   and a one-sentence watch for the developer to accept. Search the tracker as
   `{{cli}} config get tracker` describes (skip if unset) and relate the closest:
   - **covered**: unchanged. `--relation covered --issue <ref>`; tell the developer in one line it
     is tracked in #N, ask nothing, no block.
   - **narrower**: `--relation narrower --issue <ref>`; say what it lacks. Never edit it unasked.
   - **broader**: an instance of a wider one. `--relation broader --issue <ref>`; say if it covers
     the fix.
   - **none**: neither flag.
3. Stage it:
   `{{cli}} candidate add --session {{sessionId}} --focus <id> [--match <existing-id>] [--issue <ref>[,<url>] --relation covered|narrower|broader] --title "<one line>" --description "<two to five sentences>" --details '<json of measurements and paths>' [--options '<json array of {id, summary, touches, recommended}>']`.
   `<ref>` is the tracker's reference, `<url>` its link; `--options` is one to three fixes, the
   recommended marked, for `/improve:explain`. On `not staged` (issue match), rerun with
   `--issue --relation` or `--no-issue-match`.
4. Carry on. The plugin raises candidates at turn end; `/improve:handle` decides them.

Stage only observations with a measurement, path or failure to show. A listed problem, in any
status, is staged with `--match <its id>`: recorded as a sighting (not when suppressed without
recording), asking nothing. A `--match` within `sightingWindowMinutes` (30 by default) of this
session's last sighting of it is not recorded and prints `not recorded: ...`, so stage a repeat
once, at the end of the work, with every measurement in one `--details`, never once per face of one
failure. A `not recorded` line is the call working as intended: retry nothing and mention nothing.
One observation per problem.

### Focus areas

{{focusAreas}}
