# Settings

The plugin is configured in two layers. Each developer chooses three toggles, which the plugin
declares as `userConfig` in `.claude-plugin/plugin.json`; the repository's wiring, the skills its
actions invoke, its `tracker` paragraph and its sighting window, lives in the ledger's
`config.yaml`. Focus areas are configured apart, on [Focus Areas](./focus-areas.md).

## The Toggles

Each toggle takes one of a closed set of values. `plugin.json` declares each toggle's values, its
default and a description of what every value does, which the plugin manager shows when the toggle
is set; `SettingValues` and `DefaultSettings` in `lib/schema/constants.mts` hold the same sets for
the CLI. A missing or unknown value takes the default, so a bad toggle never fails a hook. A
developer sets them from the plugin manager, or from the command line:

```bash
claude plugin configure improve@larder
```

The three toggles are:

1. **`raise`**: what the `Stop` hook does at the end of a turn that left unraised candidates or
   research findings: show the developer a notice, run the `handle` protocol there and then, or
   leave everything for `/improve:handle`. [Hooks](./hooks.md#stop) gives each outcome's text.
2. **`log`**: when a staged candidate is logged, either as it is staged or only when
   `/improve:handle` or `/improve:note --log` promotes it. Handling stays the developer's either
   way, as [The Ledger](./ledger.md#logging-and-handling) explains.
3. **`focus`**: whether `candidate add` refuses a candidate outside every active focus area, or
   stages it unassigned for `/improve:handle` to place, offering to create an area.

## How the Toggles Reach the CLI

Claude Code passes `userConfig` values to a plugin's hooks as `CLAUDE_PLUGIN_OPTION_RAISE`,
`CLAUDE_PLUGIN_OPTION_LOG` and `CLAUDE_PLUGIN_OPTION_FOCUS`, and not to a command a skill runs
through the Bash tool. The plugin bridges the gap with a snapshot in the session file:

```text
 /plugin configure ──▶ CLAUDE_PLUGIN_OPTION_* ──▶ SessionStart ──▶ sessions/<id>.yaml settings
                                                                          │
                                         candidate add reads focus, log ◀─┤
                                         Stop reads raise ◀───────────────┘
```

- `SessionStart` writes the snapshot, replacing a missing or invalid value with its default. An
  existing session file keeps its candidates and `started`, and only `cwd` and `settings` are
  refreshed and `ended` is cleared.
- `candidate add` reads `focus` and `log` from the snapshot, and the `Stop` hook reads `raise`. With
  no session file, `Stop` falls back to the toggles in the environment it was started with.
- A session the hooks never saw has no snapshot, so its first `candidate add` creates the file with
  the defaults.

A changed toggle therefore takes effect at the session's next start, resume, clear or compaction,
when `SessionStart` runs again. The snapshot can also be written by hand, with an unset option
taking its default and an invalid one refused:

```bash
improve session start --session 5f0c2e1a --cwd "$PWD" --raise prompt
```

## The Repository Wiring

The ledger's `config.yaml` holds three settings that belong to the repository rather than to a
developer. [The Ledger](./ledger.md#the-repository-configuration) shows the file.

- **`actions.<name>`**: the skill `/improve:handle` invokes for that action. A value matches
  `SkillNamePattern` in `lib/schema/constants.mts`, so a plugin skill such as `vendor:skill` is
  valid, and `null` hides the action. [Skills](./skills.md#configured-actions) describes what each
  action is handed and what it records.
- **`tracker`**: a paragraph the `sync` skill follows, verbatim, to read the state of an `issue` or
  `pr` tracking entry that git cannot resolve. It names what to read and how, and nothing more;
  `null` makes `sync` report those references and stop.
- **`sightingWindowMinutes`**: how many minutes a sighting from one session stands for that
  session's later sightings of the same observation, a non-negative whole number whose default of
  `30` is `DefaultSightingWindowMinutes` in `lib/schema/constants.mts`. `init` writes it from the
  template, a `config.yaml` without the key reads as `30` and raises no finding, `0` turns the
  window off, and `null` is refused. Recording and `clean scan`'s collapse read the same value, as
  [The Ledger](./ledger.md#sightings) describes.

A `tracker` paragraph names the tracker and how to read a state from it, as this one does:

```text
Issues are tracked in the team's issue tracker. To read an issue's state, run the tracker skill
with the issue number and take its state. Treat a closed issue as fixed only when the skill names
a merged change.
```

`improve config set` accepts only those three keys, validates the result and refuses an invalid
write; `improve config get` reads the whole file or one dotted key:

```bash
improve config set actions.issue issue-filing
improve config set actions.issue null
improve config set tracker "Issues are tracked in the team's issue tracker. ..."
improve config set sightingWindowMinutes 45
improve config get actions.plan
```

## Every Setting and Where It Lives

The settings sit in four places, and each reaches a different set of sessions:

| Setting                        | File                                                      | Committed or per developer                              | Who it reaches                                                        |
| ------------------------------ | --------------------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------- |
| `raise`, `log`, `focus`        | The plugin's `userConfig`, set from the plugin manager    | Per developer                                           | The developer's sessions, through the session file's snapshot         |
| `improve.enabledFocusAreas`    | `.claude/settings.local.json`                             | Per developer; the key in the committed file is ignored | The developer's sessions: it turns a committed area on                |
| `improve.suppressedFocusAreas` | `.claude/settings.local.json`                             | Per developer; the key in the committed file is ignored | The developer's sessions: the area is still recorded and never raised |
| `improve.focusAreas`           | `.claude/settings.json`, or `.claude/settings.local.json` | Committed in the first, per developer in the second     | Every developer, or the one whose file it is                          |
| `actions.<name>` and `tracker` | The ledger's `config.yaml`                                | Per developer, in a ledger no one else shares           | Every session that uses that ledger                                   |
| `sightingWindowMinutes`        | The ledger's `config.yaml`                                | Per developer, in a ledger no one else shares           | Every session that uses that ledger                                   |
