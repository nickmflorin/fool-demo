# Hooks

The plugin's hooks run its deterministic part. `hooks/hooks.json` registers each one with a
10-second timeout as a call to the CLI, which loads the handler module of that name under `hooks/`:

| Hook handler         | Event              | Matcher          | Reads                                                                             | Outputs                                                                  |
| -------------------- | ------------------ | ---------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `session-start`      | `SessionStart`     | Every source     | The ledger, the focus areas, the toggles and the protocol                         | The protocol with each active focus area, after writing the session file |
| `stop`               | `Stop`             | None             | The session file and the findings ready to raise                                  | A block decision with its reason, or nothing                             |
| `session-end`        | `SessionEnd`       | None             | The session file                                                                  | Nothing; it deletes a file with nothing left to decide, else stamps it   |
| `post-tool-use`      | `PostToolUse`      | `Skill\|mcp__.*` | `tool_name` and `tool_input.skill`, then the active focus areas                   | A trigger note as `additionalContext`, or nothing                        |
| `user-prompt-submit` | `UserPromptSubmit` | None             | The first token of `prompt`, when it starts with `/`, then the active focus areas | A trigger note as `additionalContext`, or nothing                        |

```bash
node "${CLAUDE_PLUGIN_ROOT}/bin/improve" hook session-start
node "${CLAUDE_PLUGIN_ROOT}/bin/improve" hook stop
node "${CLAUDE_PLUGIN_ROOT}/bin/improve" hook session-end
node "${CLAUDE_PLUGIN_ROOT}/bin/improve" hook post-tool-use
node "${CLAUDE_PLUGIN_ROOT}/bin/improve" hook user-prompt-submit
```

The path to `bin/improve` is quoted in every command, so a checkout whose path contains a space
still runs the hooks.

A hook reads and writes the ledger through the same validating library the commands use.

## A Turn Across the Hooks

The three hooks that record and raise run in this order through one session, each reading and
writing what its box names. The two trigger hooks fire inside the session, between `SessionStart`
and `Stop`, and write nothing:

```text
 ┌─ SessionStart ─ start, resume, clear or compact ─────────────────────────────────┐
 │ reads   the ledger, the focus areas, the toggles, templates/protocol.md          │
 │ writes  sessions/<id>.yaml: created, or cwd/settings refreshed, ended cleared    │
 │ prints  the protocol with each active focus area                                 │
 └─────────────────────────────────────┬────────────────────────────────────────────┘
                                       │  the session works; candidate add stages
                                       ▼
 ┌─ Stop ─ each time a reply ends ──────────────────────────────────────────────────┐
 │ reads   the session file, observations whose findings are ready to raise        │
 │ writes  raised=true on each candidate and finding it raises                      │
 │ prints  a block decision with its reason, or nothing                             │
 └──────────────┬──────────────────────────────────────────────┬────────────────────┘
                │ nothing to raise, raise=silent,               │ a block makes the
                │ or stop_hook_active=true                      │ session write one more
                │                                               │ reply, after which Stop
                ▼                                               │ runs with
 ┌─ SessionEnd ─ once ─────────────────────────────┐            │ stop_hook_active=true
 │ deletes the session file when nothing in it     │◀───────────┘
 │ is unhandled; else keeps it, sets ended         │
 └─────────────────────────────────────────────────┘
```

The vertical arrows run in time, and a corrupted session file is named on stderr and left untouched
by all three.

## What Every Hook Shares

Each module under `hooks/` exports a `handler` and runs nothing when imported. The `hook` command
refuses a name that is not lowercase words joined by hyphens or that has no module, with
`improve: unknown hook "<name>"`, and a module with no `handler` export, each with exit code 1. Once
a handler runs:

1. It parses the JSON Claude Code writes to stdin, reading `cwd`, `session_id`, for `Stop`
   `stop_hook_active`, and for the two trigger hooks `tool_name`, `tool_input` and `prompt`. A
   `session_id` is used only when it matches `SessionIdPattern` in `lib/schema/constants.mts`.
2. It resolves the ledger from `cwd`, through the git common directory, so a session in any linked
   worktree reaches the main checkout's ledger. Outside a repository, or with no ledger, the hook
   ends; `SessionStart` prints one line first.
3. It writes the handler's stdout, and each stderr line prefixed with `improve: `.
4. It exits 0 on every path. An exception, unparseable input, a corrupted ledger file or a failed
   write produces one stderr line, never a non-zero exit, so no hook fails a turn over a bad file.

`bin/improve` reads the environment once and hands it to the handler, which never reads
`process.env` itself. Besides the three `CLAUDE_PLUGIN_OPTION_*` toggles, it reads two variables:

- **`IMPROVE_DEBUG`**: prints a stack trace on stderr when a hook or a command fails
- **`IMPROVE_NOW`**: fixes the clock to an ISO timestamp, which the specs use

The `candidate add` command reads one more, `IMPROVE_ISSUE_SEARCH`. Set to `off`, it skips the
GitHub issue search that command runs before staging, so a hook, CI or a machine with no `gh`
credentials stages as it always did.

## SessionStart

`SessionStart` runs on every source, so the protocol is injected again after a compaction that may
have summarized the earlier copy away:

1. With no ledger, it prints `improve: no ledger for this repository; /improve:init creates one` and
   stops. With a ledger in `.claude/local/improve` and none in the store, it prints
   `improve: the ledger is at the old location .claude/local/improve; /improve:init moves it` and
   stops.
2. It loads the ledger and the toggles, replacing a missing or invalid toggle with its default.
3. It writes the session file: a new one with an empty `candidates` list, or an existing one with
   only `cwd` and `settings` refreshed and `ended` cleared, which marks the session as running
   again. With no usable `session_id` it writes nothing and says so on stderr.
4. It prints, separated by blank lines: a count of corrupted ledger files with a pointer to
   `/improve:clean` (each also named on stderr), the protocol, and a count of the unhandled
   candidates in other sessions whose file has `ended`, with a pointer to `/improve:handle all`. A
   session still running has no `ended`, so its candidates are not counted, which matters because
   every worktree shares the ledger. With no active, usable focus area,
   `improve: no active focus areas; /improve:focus new defines one` stands in for the protocol.

### The Injected Protocol

The protocol is `templates/protocol.md` with three placeholders filled: `{{cli}}` with `node` and
the quoted absolute path of `bin/improve`, `{{sessionId}}` with the session id, and `{{focusAreas}}`
with one block per active area, its `### <id>: <name>` heading followed by its `watch` and `not`
paragraphs. An area's `examples` are not injected. The protocol tells the session to finish the step
it is on, look the problem up with `list --focus <id> --status all`, stage it, and carry on:

```bash
improve candidate add --session 5f0c2e1a --focus build-speed --match full-rebuild-on-doc-edit \
  --title "Docs site rebuilds every page" --details '{"seconds":198}'
```

It limits what is staged to what the session observed with a measurement, a path or a failure to
show for it, one candidate per distinct problem. A new observation goes under the focus area whose
`watch` paragraph describes it, and where none fits well the session says where it put the
observation and proposes a new area in one line. A repeat is staged once, at the end of the work,
with every measurement in one `--details`, and a `not recorded` line in reply is the call working as
intended, because the [sighting window](./ledger.md#the-sighting-window) declines a second sighting
from the same session inside it. Under `focus: open` it adds one sentence allowing a candidate with
no `--focus`.

No code caps the injected text. Its size is the template plus each active area's `watch` and `not`,
so keeping those two paragraphs short, and retiring an area that no longer earns its place, is what
keeps the injection small.

## Stop

`Stop` runs each time a reply ends. `stopDecision` in `lib/session/session.mts` decides it:

1. With no ledger, or a corrupted session file, it raises nothing.
2. It collects the pending research findings, from any session: every observation whose
   `research.state` is `findings-ready` with `raised: false`.
3. It collects this session's candidates with `raised: false`. A candidate under a focus area
   `improve.suppressedFocusAreas` suppresses is set aside, and the hook marks it raised without
   naming it, whatever the decision. The rest split into fresh ones (`handled: false`, which need a
   decision) and repeats (`handled: true`, which need none).
4. It raises unless one of three holds: nothing is pending, the input says `stop_hook_active: true`,
   or `raise` is `silent`. In those three cases nothing else is marked raised.
5. Before it raises, it marks every candidate and finding it raises, through the validating save. A
   failed write is named on stderr and the hook still raises, so the items it could not mark are
   raised again at the next stop, while `stop_hook_active` keeps one stop from blocking twice.

`raise` comes from the session file's snapshot, or from the environment where there is no session
file. Because marking comes first, a set of candidates that was marked is raised at most once, and
`stop_hook_active` keeps a `prompt` run from blocking itself; candidates it skips are raised at the
next stop.

Under `mention` the hook does not block the stop and does not ask the session to write anything. It
prints a JSON answer that carries only `systemMessage`, which Claude Code shows to the developer
without continuing the turn. The message is a line for the repeats, a line for the fresh candidates
and a line per finding, and it carries no candidate title:

```text
improve: <n> repeat sighting(s) (<keys>).
improve: <n> new candidate(s) (<keys>). /improve:handle decides them, /improve:explain shows the detail.
improve: research finished on <id>; see its notes.
```

The repeat count is one per observation per stop, however many of the raised candidates name that
observation. A candidate staged with `--relation covered` is raised silently and appears in no line.
Under `prompt` the hook still blocks: the reason tells the session to run the `handle` protocol over
this session's candidates and the named findings, notes that `/improve:explain` is available first,
and ends with a repeat line per observation where there are any. A repeat line opens
`Noticed another occurrence of <id>: <title>.`, adds a sentence only for an observation resolved
`fixed`, and ends `Tracked in #<ref>.` when the observation tracks an issue. Repeats alone get the
`mention` notice.

## PostToolUse and UserPromptSubmit

`PostToolUse` and `UserPromptSubmit` fire a focus area's triggers, as
[Focus Areas](./focus-areas.md#triggers) describes, and each writes nothing to the ledger. They
differ in what starts them and what they read to name the invocation:

| Hook                 | Starts on                                        | Names the invocation by                                              | Ignores                                               |
| -------------------- | ------------------------------------------------ | -------------------------------------------------------------------- | ----------------------------------------------------- |
| `post-tool-use`      | A call to the Skill tool or to any `mcp__*` tool | `tool_input.skill` for the Skill tool, `tool_name` for an MCP tool   | Any other tool, which the matcher never starts it for |
| `user-prompt-submit` | Every prompt the developer submits               | The token after the leading `/`, when the prompt starts with a slash | A prompt that does not start with `/`                 |

Each hook then reads the active focus areas and compares the invocation with every area's
`triggers`. Where an active area declares a matching trigger, the hook prints one note per area as
`additionalContext` for its event: the area's id and name, its `watch` paragraph, and the
`candidate add` command, filled with the session id and the area's id, that stages each finding the
step surfaced. Where none matches, the hook prints nothing.

Each hook exits at once when no active area declares a matching trigger, and a prompt that is not a
slash command is never read past its first token.

## SessionEnd

`SessionEnd` deletes the session file once every candidate in it is handled, or it has none. A file
with an unhandled candidate stays for `/improve:handle session <id>` or `/improve:handle all`, with
`ended` set to the clock's time, and a missing file changes nothing. `improve session end` does the
same. A session that ends abnormally may never run this hook; its file stays without `ended`, which
`check` reports as `session-not-ended`, until `clean scan` proposes promoting its candidates.

## Running a Hook by Hand

A hook runs from a shell with the JSON Claude Code would send:

```bash
echo '{"cwd":"/path/to/checkout","session_id":"probe"}' | tooling/agents/src/plugins/improve/bin/improve hook session-start
echo '{"cwd":"/path/to/checkout","session_id":"probe","stop_hook_active":false}' \
  | IMPROVE_DEBUG=1 tooling/agents/src/plugins/improve/bin/improve hook stop
```
