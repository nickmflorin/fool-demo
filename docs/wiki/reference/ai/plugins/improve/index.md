# improve

The `improve` Claude Code plugin watches a session for friction and inefficiency inside the focus
areas a developer declares, raises what it noticed at the end of the turn, and keeps a per-developer
ledger of what was noticed, what was decided and what was resolved.

## Sections

1. [The Ledger](./ledger.md): where the ledger lives, every file and field in it, the derived
   status, sightings, and how logging differs from handling
2. [Lifecycle](./lifecycle.md): how a finding, a candidate and an observation move, drawn as one
   flow and three state machines
3. [Focus Areas](./focus-areas.md): the four sources an area is read from, their precedence, the
   per-developer opt-in for a committed area, and how an area is created
4. [Settings](./settings.md): the three `userConfig` toggles, how they reach the CLI, and the
   repository wiring in the ledger's `config.yaml`
5. [Hooks](./hooks.md): `SessionStart`, `Stop`, `SessionEnd`, `PostToolUse` and `UserPromptSubmit`,
   the protocol injected at session start, the trigger notes, and when a turn is blocked
6. [Skills](./skills.md): the `/improve:*` skills, what each writes, the `handle` question tree and
   the configured actions
7. [Research](./research.md): the `research` disposition, the researcher agent, and when findings
   are raised
8. [Repair](./repair.md): how a bad ledger file is recognized, what `doctor` reports and offers, and
   quarantine
9. [Troubleshooting](./troubleshooting.md): symptoms, their causes in the code, and the fix for each
10. [CLI](./cli.md): every command of `bin/improve`, generated from `improve help --markdown`

## Content

The plugin lives at `tooling/agents/src/plugins/improve/`, inside the `@tooling/agents` workspace,
and the `larder` marketplace declared in `tooling/agents/.claude-plugin/marketplace.json` serves it.
Its pages sit side by side, one per subject of the plugin; a new subject is a page here, never a
child directory.

### What Belongs Here

This module describes what the plugin records, how it moves a finding from a session to a
resolution, and how each of its parts (the ledger, the hooks, the skills and the CLI) behaves. Where
a page and the code under `tooling/agents/src/plugins/improve/` disagree, the code is right and the
page is corrected.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                      | It goes here instead                           |
| ------------------------------------------------------------- | ---------------------------------------------- |
| When a plugin is the right tool, and what a plugin may import | [Plugins](../../../../practices/ai/plugins.md) |
| Every plugin the repository ships                             | [Plugins](../index.md)                         |
| How the marketplace is registered and the plugin enabled      | [Claude Settings](../../settings/index.md)     |

## Vocabulary

Every page in this module uses six terms in one sense:

- **Focus area**: a theme sessions watch for, such as build speed. It has a `watch` paragraph (what
  counts), a `not` paragraph (the nearest things that do not count) and examples.
- **Observation**: one distinct problem, stored as one ledger file with its description, options,
  notes, sightings, decision and resolution. Two sightings of one problem are one observation.
- **Candidate**: something a session staged in its session file. Under the default `log: auto` it is
  written to the ledger at once, as a new observation or as a sighting of an existing one.
- **Disposition**: what the developer decided about an observation, one of the kinds
  `ObservationKinds` in `lib/schema/constants.mts` declares and the `handle` row of [CLI](./cli.md)
  lists.
- **Resolution**: what happened to the problem, one of the kinds `ResolutionKinds` in
  `lib/schema/constants.mts` declares and the `resolve` row of [CLI](./cli.md) lists. It is stored
  apart from the disposition, so a decision is never read as a fix.
- **Action**: a skill named in the ledger's `config.yaml` that `/improve:handle` invokes for an
  `address` decision. The plugin passes it the observations and never interprets what it does.

## How the Parts Fit

Skills, hooks and the researcher agent reach the ledger only through `bin/improve` and the library
under it, which validates every document before it writes. The ledger, `.store/.data.local/improve`
in the main checkout, is the plugin's only state:

```text
 Claude Code ─────────▶ bin/improve hook <name> ──▶ hooks/*.mts ──┐
 /improve:* skills ───▶ bin/improve <command> ──▶ lib/commands/ ──┼──▶ lib/ ──▶ the ledger
 researcher agent ────▶ bin/improve research findings ────────────┘    │
                                                                       │ reads focus areas
                                                                       ▼
                   .claude/settings.json, .claude/settings.local.json,
                   .claude/improve/focus-areas/<id>.yaml
```

An arrow points the way a call runs. Only `Stop` blocks a turn, once, to raise what was noticed, and
no skill edits a ledger file.

The pages write a command as `improve <command>`, short for the call a skill makes:

```bash
# Written on these pages as `improve list --status all`.
node "${CLAUDE_PLUGIN_ROOT}/bin/improve" list --status all
```

The runtime under `lib/` and `bin/` is provider-neutral apart from the hook input and output that
`lib/hook-runtime/` and `lib/triggers/` read and write, and the `CLAUDE_PLUGIN_OPTION_*` variables
`lib/session/` reads the toggles from. The other parts that belong to Claude Code are the manifest
(`.claude-plugin/plugin.json`), the hooks, the skills, the researcher agent and the `userConfig`
toggles.

<!-- illustrative-paths: .store/.data.local/improve .claude/improve/focus-areas .claude/settings.local.json -->
