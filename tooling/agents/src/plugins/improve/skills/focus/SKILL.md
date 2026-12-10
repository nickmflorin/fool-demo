---
name: focus
description: >-
  Creates, lists, shows, edits, retires, splits and merges focus areas, the themes sessions watch
  for. Use when the developer says "add a focus area", "watch for X", "split this focus area",
  "merge these areas", or invokes /improve:focus with new, list, show, edit, retire, split or merge.
argument-hint: new | list | show <id> | edit <id> | retire <id> | split <id> | merge <a> <b>
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *)
---

# Focus

A focus area is a theme that sessions watch for. Its `watch` paragraph says what counts, its `not`
paragraph names the nearest thing that does not count, and its examples show both. This skill calls
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"` and never edits a ledger file.

## new

1. Ask the developer for a name and a description of what to watch for, unless the arguments already
   carry them. Propose an id in kebab-case from the name.
2. Run `focus list`, then `focus show <id>` for each active area, and read every `watch` and `not`
   paragraph.
3. For each existing area that overlaps the proposed description, state the overlap in one sentence.
   Offer to narrow the new area, widen the existing one, or proceed anyway, and wait for the answer.
4. Ask where the area is defined, and recommend `committed` when the developer wants every developer
   who uses the plugin to share it: `committed` writes it to the file
   `.claude/improve/focus-areas/<id>.yaml`, `local` into `.claude/settings.local.json` for this
   machine only, and `ledger` (the default) keeps it in this machine's ledger.
5. Write a `watch` paragraph, a `not` paragraph and at least two examples. Run
   `focus new <id> --name <text> --watch <text> --not <text> --example <text> --example <text> --scope <committed|local|ledger>`.
6. Report the path the command printed. A `committed` area is a new tracked file,
   `.claude/improve/focus-areas/<id>.yaml`, so tell the developer it is left uncommitted in the
   working tree. A committed area is off by default, so every developer, themselves included,
   enables it by listing its id in `improve.enabledFocusAreas` in `.claude/settings.local.json`.

An area defined in a settings file or a committed YAML file cannot be edited, retired or merged by
this skill. Tell the developer to edit the file by hand, and to set `"status": "retired"` (JSON) or
`status: retired` (YAML) to retire it.

## list, show, edit, retire, merge

Run `focus list`, `focus show <id>`, `focus edit <id> ...`, `focus retire <id>` or
`focus merge <a> <b> --into <id>` with the arguments the developer gave, and show the result. A
retire refused because observations are open is reported as it is. Run it again with `--force` only
if the developer asks.

## split

1. The developer names the parts. Create each with the `new` steps above.
2. Run `list --focus <id> --status all --brief` for the original area and propose which part each
   observation belongs to, one line each.
3. After the developer confirms, apply each with `move <observation> --focus <part>`.
4. Retire the original with `focus retire <id> --force` only when
   `list --focus <id> --status all --brief` shows it empty.

<!-- illustrative-paths: .claude/improve/focus-areas .claude/settings.local.json -->
