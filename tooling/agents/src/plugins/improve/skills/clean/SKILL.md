---
name: clean
description: >-
  Cleans the ledger using only local information: repairs corrupted files, lifts a suppress whose
  date has passed, promotes old candidates, merges duplicates, retitles stale entries and flags
  dangling references. Use when the developer says "clean the ledger", "tidy the observations",
  "consolidate duplicates", "repair the improvement files", or invokes /improve:clean.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), AskUserQuestion
---

# Clean

This skill makes the ledger truer and tidier without reading a tracker or the network. It proposes
every change and applies nothing before the developer answers. The command line tool is
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"`.

1. Run `improve doctor`. If it reports findings, present each with the repairs on offer and ask
   which to apply, because a corrupted file cannot be reasoned about. Apply the chosen ones with
   `improve doctor --apply <finding-id>=<repair>`. Never apply a repair the developer did not
   choose.
2. Run `improve clean scan --json`. Its mechanical proposals fall in six groups: reopen, promote,
   collapse, delete-session, remove-focus and strand. A collapse proposal also folds sightings from
   one session that fall closer together than `sightingWindowMinutes`, and the developer can change
   that window with `improve config set sightingWindowMinutes <n>` before applying. Present them as
   a numbered list with the exact command each would run and a recommendation. Eight or more go in
   one markdown table with an empty Override column in the reply. Fewer go as `AskUserQuestion`
   calls of up to four questions.
3. After the developer answers, apply the accepted ones with `improve clean apply <proposal-id>...`.
   For a strand proposal, ask which active focus area the stranded observation moves to, and pass it
   as `<proposal-id>=<focus-id>`.
4. Read the flags the scan printed. These have no mechanical fix:
   - a `related` slug that names no observation
   - a `mergedFrom` id whose observation file still exists (a merge that never finished)
   - a tracked branch that no longer exists
   - a `mainCommit` that is unreachable
   - an observation in `researching` for more than 14 days

   Offer a resolution for each in words and apply the one the developer picks.

5. For each focus area, run `improve list --focus <id> --status all --json` and read the files of
   its open and handled observations. Propose, with a recommendation each, merges of observations
   that describe one problem, retitles and description rewrites for stale wording, moves between
   areas, and a `noop` resolution for a problem that no longer exists. Present them like step 2, and
   apply the accepted ones with `improve merge`, `improve edit`, `improve move` and
   `improve resolve --source clean`.
6. Run `improve check` and report the result, along with what changed.
