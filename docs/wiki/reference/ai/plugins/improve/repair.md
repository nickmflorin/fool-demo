# Repair

Every ledger file is validated each time a command or a hook reads it. A file the plugin cannot use
is skipped and named, never repaired on its own: `improve doctor` lists what is wrong and applies
only the repair the developer chooses, and `/improve:clean` puts that choice to the developer in
conversation. The schema each file is checked against is on [The Ledger](./ledger.md).

## How a Bad File Is Recognized

Four kinds of file are checked, each against its own schema: the ledger's `config.yaml`, a focus
area's `config.yaml`, an observation and a session file. Recognition has three layers, and `check`,
`doctor` and `clean scan` add a fourth that needs git:

1. **Parsing**: the YAML must parse and its top level must be a mapping (`unparseable`, carrying the
   line and column, or `not-a-mapping`).
2. **The schema**: each field's presence, type, enumeration, range, pattern and length; every key
   the schema does not define; a file's own `id`, `focus` or `session` against its file or directory
   name; and consistency within the file, such as history in time order, `count` at least 1,
   `lastSeen` not before `at`, a `fixed` resolution with a `commit`, a `suppress` with an `until`
   and a `record`, a `research` block only beside a `research` disposition, and unique candidate
   keys.
3. **References across files**: an observation id used twice, an observation whose area has no
   definition, a candidate whose `focus`, `match` or `observation` names nothing, a `related` id
   naming no observation, and a `mergedFrom` id whose file still exists.
4. **Git**: a tracked branch that exists neither locally nor on `origin`, and a history `mainCommit`
   not reachable from `origin/main`, checked only where `origin/main` exists.

A file with any `error` finding is unusable. A finding of severity `warning`, as a dangling
`related` id, an unfinished merge, a shadowed focus area, a session file with unhandled candidates,
no `ended` and no write for 24 hours (`session-not-ended`) and the two git checks are, is reported
and leaves the file in use; `check` prints each finding's severity.

## What a Command Does With a Bad File

- **A command that reads the ledger** skips the unusable file, carries on with the rest, and prints
  `improve: skipped <n> corrupted file(s) (<files>); run improve doctor` on stderr, or lists them in
  `data.skipped` under `--json`.
- **A command that targets the file** refuses with
  `<file> is corrupted (<field>: <message>); run improve doctor`.
- **`SessionStart`** prints a line saying how many files are corrupted and that `/improve:clean`
  repairs them, and names each on stderr. **`Stop`** and **`SessionEnd`** name a corrupted session
  file on stderr and leave it untouched.
- **`improve check`** prints every finding, or `ok`, and exits 1 when any finding is an error.

## Running doctor

Without `--apply`, `doctor` writes nothing and prints one line per finding: a stable id (the first
eight hex characters of the SHA-1 of the file, the field path and the code), the severity, the file
relative to the ledger root, the field, the kind and code, the message, and the repairs on offer:

```text
a1b2c3d4  error  focus-areas/build-speed/observations/slow-docs-build.yaml  history[1].lastSeen  inconsistent/last-seen-before-at: history[1].lastSeen is before its at  [repairs: default, set:<value>, quarantine]
```

`--file` narrows the listing to named files, and `--apply <finding-id>=<repair>` repeats. After
applying, `doctor` prints an `applied` or `refused` line per choice and then the findings that
remain, and exits 1 when any choice was refused; `--json` returns `applied`, `refused` and
`remaining`:

```bash
improve doctor --file focus-areas/build-speed/observations/slow-docs-build.yaml
improve doctor --apply a1b2c3d4=default --apply 5e6f7a8b=quarantine
```

## The Repairs

A finding offers some of the four repairs the `doctor` row of [CLI](./cli.md) lists:

- **`default`**: restores the field's schema default. For history order it sorts `history` by `at`,
  for a missing ledger `config.yaml` it writes one with every default, for a focus area with no
  `config.yaml` it recreates one from the template, and for `session-not-ended` it sets `ended` to
  the file's last-write time, which marks it as an ended session whose candidates session start
  counts. It is never offered for a required field with no default.
- **`set:<value>`**: replaces the field with a value coerced to its type (a string, an integer,
  `true` or `false`, `null`, or JSON for a list or mapping), refused where the result would still
  carry an error in that field or the finding it repairs.
- **`drop`**: removes an unknown key, a dangling list entry, an optional field with a bad value, or
  the block the finding names, such as a `fixed` resolution with no commit. On a `config.yaml` that
  carries an `actions.vault` key, the drop is described as removing an action the plugin does not
  have, and it keeps every other action.
- **`quarantine`**: moves the file unmodified to `quarantine/<timestamp>-<path with / as __>`,
  suffixed `-2`, `-3` on a clash. It cannot be combined with another repair to the same file.

Which repairs a finding offers follows from what its field allows, as `offeredRepairs` in
`lib/ledger/repair.mts` decides: a whole-file finding, one of the codes `QuarantineOnly` there
names, offers `quarantine` alone, a field with a default offers `default`, an optional field offers
`drop`, and every repairable finding but a missing ledger `config.yaml` offers `quarantine`. A
choice naming a finding that is gone is refused, a choice naming a repair the finding does not offer
is refused with the offered list, and the other choices still run. Several repairs to one file are
applied together, validated, then written once.

`session-not-ended` offers `default`, `set:<value>` and `quarantine`, and never `drop`. A running
session with unhandled candidates does not show it, because its file is written continuously. The
finding appears only for a file whose last write is 24 hours or more before the scan's clock, which
is a session that crashed or was closed without `SessionEnd`, so `default` is offered only for such
an idle file. `clean` lists the finding and applies nothing automatically.

A `mergedFrom` id whose file still exists needs a decision rather than a default: quarantining the
stale file completes the merge, and dropping the entry abandons it.

### The Disposition Findings

Five findings come from a disposition whose fields do not fit its kind. Each is an error that makes
the observation's file unusable until it is repaired:

| Finding                   | The file has                                              | The repair on offer                                                                |
| ------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `ignore-disposition`      | `kind: ignore`, the kind a ledger written earlier carries | `default`: renames it to `kind: suppress` with `record: true`, recording as before |
| `ignore-without-until`    | A `suppress` (or an `ignore`) with no `until`             | `drop` removes the disposition; `set:<value>` supplies a date or `never`           |
| `suppress-without-record` | A `suppress` with no `record`                             | `drop` removes the disposition; `set:<value>` supplies `true` or `false`           |
| `record-without-suppress` | `record` on a kind that is not `suppress`                 | `drop` removes `record`                                                            |
| `until-without-ignore`    | `until` on a kind that is not `suppress`                  | `default` sets `until` to `null`                                                   |

`quarantine` is offered beside each of them, and `set:<value>` beside each but `ignore-disposition`.
`ignore-disposition` offers no `set:<value>`, because the one correct result is the rename the
`default` writes.

## Findings No Repair Fixes

A problem in a focus area defined in `.claude/settings.json`, `.claude/settings.local.json` or a
committed file under `.claude/improve/focus-areas/` is an error whose `file` is that file, raised by
`lib/focus-areas/focus-settings.mts` with a `settings-` code or one of the schema's field codes.
`doctor` offers no repair for it, because the plugin never edits those files to fix one; it is
corrected by hand. Two warnings are resolved by editing a definition or a list by hand:

| Warning                        | Meaning                                                                             | Resolved by                                                                                                            |
| ------------------------------ | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `shadowed-focus`               | One id is defined in more than one source                                           | Removing one of the two definitions, as [Focus Areas](./focus-areas.md#precedence) describes                           |
| `settings-suppressed-inactive` | `improve.suppressedFocusAreas` names an area that is not active, so it does nothing | Enabling the area, or removing the id with `focus unsuppress`, per [Focus Areas](./focus-areas.md#suppressing-an-area) |

<!-- illustrative-paths: .claude/settings.local.json .claude/improve/focus-areas -->
