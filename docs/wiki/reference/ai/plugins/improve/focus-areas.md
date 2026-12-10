# Focus Areas

A focus area is a theme sessions watch for. This page covers where an area can be defined, which
definition wins when an id is defined twice, how a committed area is turned on or suppressed for one
developer, and how an area is created, edited and retired. The fields an area holds are on
[The Ledger](./ledger.md#a-focus-area).

## The Four Sources

An area is read from one of four sources, every time a command or a hook loads the ledger; nothing
caches the merged set. The first three sit under the working tree's root
(`git rev-parse --show-toplevel`), and the ledger sits in the main checkout:

1. **`committed`**: an entry under `improve.focusAreas` in `.claude/settings.json`, shared through
   version control
2. **`committed-file`**: one YAML file per area at `.claude/improve/focus-areas/<id>.yaml`, shared
   through version control
3. **`local-settings`**: an entry under `improve.focusAreas` in `.claude/settings.local.json`, on
   this machine alone
4. **`ledger`**: `focus-areas/<id>/config.yaml` in the developer's ledger

The source names are the `FocusSource` type in `lib/focus-areas/types.mts`, and the `focus list` row
of [CLI](./cli.md) lists them as the command prints them beside each area.

### Committed Files

A committed area is one YAML file whose name stem is the area's id, with the same fields as a ledger
area apart from `id` and `created`. `examples` defaults to `[]` and `status` to `active`:

```yaml
# .claude/improve/focus-areas/build-speed.yaml
name: Build speed
watch: |
  Anything that makes a local build, a test run or a docs rebuild slower than it needs to be, with
  a measurement.
not: A flaky test that fails sometimes; that belongs to test reliability.
examples:
  - The docs site rebuilds every page when one page changes, 212 seconds.
```

### Settings Entries

The plugin reads its own top-level `improve` key from the two settings files, because Claude Code
ignores `pluginConfigs` in project and local settings and a `userConfig` toggle cannot hold an
object. An entry carries the same fields as a committed file, keyed by its id:

```json
{
  "improve": {
    "focusAreas": {
      "build-speed": {
        "name": "Build speed",
        "watch": "Anything that makes a local build, a test run or a docs rebuild slower than it needs to be, with a measurement.",
        "not": "A flaky test that fails sometimes; that belongs to test reliability."
      }
    }
  }
}
```

A settings file is read with `JSON.parse`, so it cannot hold comments. In a worktree with no
`.claude/settings.local.json` of its own, the main checkout's copy is read.

### Where an Area's Observations Live

Whatever its source, an area's observations live in the developer's ledger, under
`focus-areas/<id>/observations/`. An area defined outside the ledger needs no `config.yaml` there;
its observations attach by id.

## Precedence

Where one id is defined in more than one source, the highest source replaces the lower ones whole,
with no field merged, and `improve check` reports a `shadowed-focus` warning naming both files. No
constant declares the order: it is the order `readFocusSettings` in
`lib/focus-areas/focus-settings.mts` and `mergeAreas` in `lib/ledger/ledger.mts` merge the sources
in, later over earlier, and the diagram draws it:

```text
 committed  <  committed-file  <  local-settings  <  ledger
 (lowest)                                            (highest)
```

The lower definition stays in its file unchanged. Deleting the higher one lets the lower one apply.

## Turning On a Committed Area

An area from either committed source is off for each developer until that developer lists its id in
`improve.enabledFocusAreas` in their own `.claude/settings.local.json`:

```json
{ "improve": { "enabledFocusAreas": ["build-speed"] } }
```

- An unlisted committed area reads as `retired`: the protocol leaves it out, `candidate add` refuses
  it under `focus: strict`, and `focus list` shows it as retired.
- Only the two committed sources are gated. An area in the ledger or in `settings.local.json` is on
  by being defined there.
- The list is read from `settings.local.json` alone; the key in the committed file is ignored.
- A value that is not an array of strings is a shape finding and turns nothing on.

## Suppressing an Area

A developer quiets a whole area without turning it off by listing its id in
`improve.suppressedFocusAreas` in their own `.claude/settings.local.json`, never in the committed
file. A suppressed area keeps being watched and recorded and is never raised, so a problem it
collects is still in the ledger when `focus unsuppress` removes it. Each area is in one of three
settings:

| Setting                | Where it is set                                                                               | Agent watches for it                | Sightings recorded                               | Raised                                                                                    |
| ---------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Enabled                | A committed area's id in `improve.enabledFocusAreas`; a ledger or local area by being defined | Yes, its `watch` is in the protocol | Yes                                              | Yes, at the end of a turn and by `/improve:handle`                                        |
| Enabled and suppressed | The area's id also in `improve.suppressedFocusAreas`                                          | Yes                                 | Yes                                              | No: `Stop` marks its candidates raised without a word, and `/improve:handle` does not ask |
| Not enabled            | A committed area missing from `improve.enabledFocusAreas`, or a `retired` status              | No                                  | No under `focus: strict`, which refuses the area | No                                                                                        |

Suppressing an area is not turning it off. Stopping the recording of a whole area is enabling it no
longer, which also spares the agent from watching for it; suppressing keeps the agent watching so
the ledger stays complete. `focus suppress` and `focus unsuppress` edit the list:

```bash
improve focus suppress build-speed
improve focus unsuppress build-speed
```

- `focus suppress` adds the id to `improve.suppressedFocusAreas` in `.claude/settings.local.json`,
  creating the key or the file and changing no other byte. It refuses an unknown id and an area that
  is not active, and reports `<id> is already suppressed` where the id is listed.
- `focus unsuppress` removes the id, reports `<id> is not suppressed` where it is not listed, and
  refuses an id that is neither listed nor a focus area.
- `focus list` ends the line of a suppressed area with `suppressed`.
- An entry naming an area that is not active raises the `settings-suppressed-inactive` warning from
  `improve check`, and the entry suppresses nothing until the area is enabled.

Where an area and an observation are both suppressed, the quieter setting wins:

| The area is            | The observation is        | What happens to a new sighting                          |
| ---------------------- | ------------------------- | ------------------------------------------------------- |
| Enabled and suppressed | Open or handled           | Recorded, and not raised                                |
| Enabled                | Suppressed, recording     | Recorded, and not raised                                |
| Enabled and suppressed | Suppressed, recording     | Recorded, and not raised                                |
| Enabled, or suppressed | Suppressed, not recording | Discarded, and `candidate add` says it was not recorded |

## Triggers

A focus area watches for what a session happens to notice, and a trigger adds a prompt at a moment
the area names. An area definition, in any of the four sources including a committed YAML file, may
carry an optional `triggers` list. Each entry names one skill or one MCP tool, and when a session
runs it the plugin injects a note carrying the area's `watch` paragraph and the `candidate add`
command that stages a finding. The motivating case is an area such as `rule-guardrail-gaps`, which
could learn from review rounds by naming the skills that run them and the tools that read a review.
The committed file carries no `triggers` list, so this section's example is an abridged copy of it
with one added:

```yaml
# .claude/improve/focus-areas/rule-guardrail-gaps.yaml
name: Rule and guardrail gaps
watch: |
  A finding a review raised that a rule, a hook or a lint check could have prevented.
triggers:
  - skill: pr-addressing
  - skill: pr-reviewing
  - skill: pr-self-reviewing
  - skill: pr-peer-reviewing
  - tool: mcp__github__pull_request_read
```

An entry holds exactly one of `skill` and `tool`. An entry with both or neither is a `trigger-kind`
finding, which `improve check` reports against the file that holds it. Two hooks detect a firing,
one for each way a skill runs:

| Trigger kind | Names                                    | Fires on                                                                              | Hook event         |
| ------------ | ---------------------------------------- | ------------------------------------------------------------------------------------- | ------------------ |
| `skill`      | A skill, with or without a plugin prefix | The agent calling the Skill tool for it                                               | `PostToolUse`      |
| `skill`      | The same skill name                      | The developer typing `/<name>` as a prompt, which never passes through the Skill tool | `UserPromptSubmit` |
| `tool`       | An `mcp__*` tool                         | The agent calling that MCP tool                                                       | `PostToolUse`      |

A tool trigger names MCP tools only, because a hook's matcher is static and a catch-all matcher
would start a process on every tool call. A skill trigger matches by name, and a name with no plugin
prefix also matches the same skill under any plugin prefix:

| Trigger                                | Invocation                               | Fires |
| -------------------------------------- | ---------------------------------------- | ----- |
| `skill: pr-addressing`                 | `pr-addressing`                          | Yes   |
| `skill: pr-addressing`                 | `larder:pr-addressing`                   | Yes   |
| `skill: larder:pr-addressing`          | `larder:pr-addressing`                   | Yes   |
| `skill: larder:pr-addressing`          | `pr-addressing`                          | No    |
| `skill: larder:pr-addressing`          | `other:pr-addressing`                    | No    |
| `tool: mcp__github__pull_request_read` | `mcp__github__pull_request_read`         | Yes   |
| `tool: mcp__github__pull_request_read` | `mcp__github__pull_request_review_write` | No    |

Only an active area fires, so a committed area its developer has not enabled, and a `retired` one,
never does. A suppressed area still fires, because it still records.

## Creating, Editing and Retiring an Area

`/improve:focus new` runs the overlap check against the existing areas, then `focus new`, whose
`--scope` decides where the area is written, among the scopes the `focus new` row of [CLI](./cli.md)
lists:

```bash
improve focus new build-speed --name "Build speed" --watch "..." --not "..." \
  --example "..." --example "..." --scope committed
```

- **`ledger`** (the default) writes `focus-areas/<id>/config.yaml` in the ledger.
- **`local`** inserts the entry under `improve.focusAreas` of `.claude/settings.local.json`,
  creating the file where it does not exist and changing no other byte. It refuses a file that is
  not a JSON object or already holds the id. An `improve.focusAreas` object that sits on one line
  stays valid JSON, and Prettier reflows it the next time the file is formatted.
- **`committed`** writes `.claude/improve/focus-areas/<id>.yaml`, and refuses an id that already has
  a file or that `.claude/settings.json` defines.

`focus edit`, `focus retire` and `focus merge` act on ledger areas alone, and refuse an area a
settings file or a committed file defines. Such an area is edited in its file by hand, and retired
by setting its `status` to `retired`. `clean` never removes or strands one.

## A Bad Entry

A settings file or committed file that does not parse, a value of the wrong shape, a key that is not
a focus area id, and a field the schema rejects each give an error finding, raised by
`lib/focus-areas/focus-settings.mts` with a `settings-` code for the first three and the schema's
own field code for the last. The plugin skips that file or entry, names it on stderr, and never
blocks a hook over it. `doctor` offers no repair, because the plugin never edits these files to fix
them: the finding's message says to fix the JSON or YAML by hand.

<!-- illustrative-paths: .claude/improve/focus-areas .claude/improve/focus-areas/build-speed.yaml .claude/settings.local.json -->
