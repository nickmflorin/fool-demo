# Skills

The plugin ships a set of skills, each exposed as `/improve:<name>`. A skill carries the judgment
the CLI leaves out: which focus area something fits, whether it repeats an observation, what to ask
the developer and which configured skill to invoke. Each one's steps are in
`tooling/agents/src/plugins/improve/skills/<name>/SKILL.md`, and this page describes what the set
does together.

## What Every Skill Shares

Every skill's `allowed-tools` grants the CLI and little else, so no skill can edit a ledger file and
`bin/improve` is the only writer a skill has:

```yaml
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), AskUserQuestion
```

The skills that act on the current session read its id from `${CLAUDE_SESSION_ID}`.

## What Each Skill Does

Each skill takes the arguments its `argument-hint` declares and writes what the list names:

1. **`/improve:init`**: creates the ledger, then offers to set each action and the `tracker`
   paragraph with `config set`.
2. **`/improve:focus`**: creates, lists, shows, edits, retires, splits and merges focus areas. `new`
   reads every active area's `watch` and `not` first and names any overlap before writing;
   [Focus Areas](./focus-areas.md#creating-editing-and-retiring-an-area) covers where it writes.
3. **`/improve:note`**: stages what the developer names as a candidate, matched against the existing
   observations first, and with `--log` promotes it at once. Under `log: auto` the add has already
   promoted it, so `--log` adds nothing.
4. **`/improve:handle`**: decides candidates and observations through
   [the handle question tree](#the-handle-question-tree), records each decision, then runs the
   actions. Its extra tools are `AskUserQuestion` and `Agent`.
5. **`/improve:explain`**: says what each item is before it is decided: what was noticed, how often
   and since when, where it stands, why it matters and the ways to fix it. It reads files and runs
   `git log` and `git diff` to check the evidence, and writes only options it proposed, after the
   developer agrees.
6. **`/improve:list`**: shows the ledger through `list`, `focus list` or `status`, and changes
   nothing.
7. **`/improve:sync`**: records what has landed, first from git through `improve sync`, then for the
   `issue` and `pr` references git cannot resolve, by following the `tracker` paragraph.
8. **`/improve:clean`**: makes the ledger truer from local information alone. It offers each
   `doctor` repair, presents the `clean scan` proposals, and proposes merges, retitles, moves and
   `noop` resolutions per focus area, applying only what the developer accepts. Its extra tool is
   `AskUserQuestion`.
9. **`/improve:suppress`**: stops an observation or a whole focus area being raised. An observation
   goes through `handle --kind suppress`, which keeps recording sightings unless the developer asks
   for `--no-record`, and an area goes through `focus suppress`, which never stops recording.
10. **`/improve:unsuppress`**: undoes the suppress of an observation with `reopen`, and of a focus
    area with `focus unsuppress`.
11. **`/improve:move`**: moves an observation to another focus area, or to a new one it creates
    first through the `focus` skill's `new` steps, with `move <id> --focus <area>`, which also sets
    that area as the `focus` of every session candidate whose `match` or `observation` names it.
    With no id it moves the observation this session staged last, and with no `--focus` it asks for
    the destination. Its extra tool is `AskUserQuestion`.

### Choosing What a Suppress Skill Acts On

Both suppress skills take an observation id or a focus area id, and decide which one an id names by
running `show <id>`, then `focus show <id>`. Run with no id, each lists what it could act on and
asks which to act on:

| Skill                 | Lists                                                                                              | Each line names          | Then it                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------ |
| `/improve:suppress`   | Observations not already suppressed, then enabled focus areas not already suppressed               | Its id, title and status | Asks which to suppress, and whether the observations among them keep recording |
| `/improve:unsuppress` | Observations shown as `[suppressed]` or `[suppressed, not recording]`, then suppressed focus areas | Its id, title and status | Asks which to unsuppress, and acts on each one picked                          |

The list is a numbered markdown checkbox list in the reply, the numbering running on from the
observations into the areas. A suppress given `--no-record` for a focus area is refused, because not
recording a whole area is turning it off, by removing its id from `improve.enabledFocusAreas`.

## The Handle Question Tree

`/improve:handle` first builds its set from the argument (free-text instruction, ids, `focus <id>`,
`session [<id>]` by default, or `all`) after `sync --no-fetch` drops what git has resolved. It
numbers the set `c1` to `cn`, candidates first and observations in `findings` first among the
observations, and asks about each item in two levels, built around the limits of `AskUserQuestion`:
at most four questions per call, at most four options per question, and a free-text "Other" the tool
always adds. Every decision is collected before any action runs:

```text
 level 1: what should happen?          level 2
 ├── Fix now ───────────────────────▶  where: same as cK, here, another worktree,
 │                                            with a handoff*, background session*
 ├── Track ─────────────────────────▶  where: Widen #N†, Add a line to #N‡,
 │                                            Already covered by #N‡, same as cK,
 │                                            issue*, plan*, handoff*
 ├── Suppress ──────────────────────▶  how long: two weeks, permanently, wrong focus area,
 │                                            until a date, then keep recording?
 ├── Log it to the ledger only         (none): logged, no issue and no fix
 └── Other: same as cK, research this first, explain cK, or a decision in words
```

The diagram names every option, the actions among them, because the options are its point; the
skill's `references/question-tree.md` declares them, and a change there is drawn in this diagram in
the same change. An option marked `*` appears only where its action is configured. An option marked
`†` or `‡` appears only for a candidate staged against an issue in the tracker, with the issue's
reference as `#N`:

| Mark | The candidate's `relation` | Answer                  | What the session does                         |
| ---- | -------------------------- | ----------------------- | --------------------------------------------- |
| `†`  | `narrower`                 | `Widen #N`              | Widens the issue to cover the observation     |
| `‡`  | `broader`                  | `Add a line to #N`      | Adds the observation to the issue             |
| `‡`  | `broader`                  | `Already covered by #N` | Nothing, because the issue already carries it |

Each records `--track issue=<ref>` on the observation, after the edit to the issue lands where there
is one. A level-2 list past four keeps these answers first, then the `same as` options, and names
the rest for "Other". `same as cK` joins an earlier item's target, so related items share one
handoff, issue or plan. `explain cK` writes the explanation as a reply with no question, records
nothing, and asks again when the developer says `ask`. Under `focus: open`, a candidate with no area
is first asked which area it belongs to.

[`skills/handle/references/question-tree.md`](../../../../../../tooling/agents/src/plugins/improve/skills/handle/references/question-tree.md)
is the tree the skill follows, option by option.

### The Suppress Branch

A Suppress answer asks how long, and then, unless the answer was the wrong focus area, whether to
keep recording sightings. The two questions go in one call, and the answers decide the command:

```text
 Suppress
 ├── For two weeks ────────┐
 ├── Permanently ──────────┼──▶ keep recording sightings?
 ├── Until a date ─────────┘     ├── Yes (the default) ──▶ handle --kind suppress --until <date>|never
 │                               └── No ─────────────────▶ handle --kind suppress --until <date>|never --no-record
 └── Wrong focus area, drop it ──▶ candidate drop (a candidate)
                                   or reopen, then move once the developer names the area
                                   (an observation)
```

Recording keeps counting sightings in the ledger while the observation is never raised or asked
about, and not recording discards them, so `candidate add` for it prints
`not recorded: <id> is suppressed without recording`.

### Recording the Decisions

For each item in order, the skill promotes a candidate not yet promoted, runs `handle`, then marks
the candidate handled; a suppressed candidate that matches nothing is still promoted, so the
suppress is remembered. A repeat sighting is folded into an earlier record and never enters the tree
as a candidate of its own.

```bash
improve candidate promote --session 5f0c2e1a --key c2
improve handle full-rebuild-on-doc-edit --kind suppress --session 5f0c2e1a --until never
improve candidate handled --session 5f0c2e1a --key c2
```

An `address` decision is recorded before its action runs, with the tracking the answer already fixes
(a branch for Fix now, here), and the reference the action returns is appended afterwards, as is the
issue a `Widen #N` or `Add a line to #N` answer edits, once the edit lands. Dismissing the questions
leaves the candidates raised and unhandled, for `/improve:handle session` later.

## Configured Actions

An action is a skill named in the ledger's `config.yaml`, and the plugin never interprets what it
does or where it writes. The actions are the names `ActionNames` in `lib/schema/constants.mts`
declares; one left `null` is never offered, and a developer who asks for it by name is told it is
not configured. Every action runs the same way:

1. The skill name is read with `config get actions.<name>`.
2. The skill is invoked once per group, a group being every item that chose the same new target,
   except `background`, which runs once per member. The brief carries each member's id, title,
   description, options with the recommended one marked, and its tracking so far. A Fix now item and
   a Track item never share a group.
3. The reference the skill returns is recorded on every member with
   `handle <id> --kind address --session <session> --track <kind>=<reference>[,<url>]`.
4. A failed skill leaves each member `handled` with the tracking it had, and the report says the
   action did not complete.

[`skills/handle/references/actions.md`](../../../../../../tooling/agents/src/plugins/improve/skills/handle/references/actions.md)
holds each answer's procedure and the sentence the `handoff` and `issue` briefs add. Fix now in
another worktree records the branch and leaves creating or entering the worktree to the session,
under the repository's checkout rules; the skill never runs `git worktree add`. A `research` answer
dispatches the researcher agent, as [Research](./research.md) describes.
