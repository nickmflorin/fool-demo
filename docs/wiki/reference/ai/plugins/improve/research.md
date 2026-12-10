# Research

`research` is the disposition a developer chooses when an observation has to be understood before it
can be decided. The plugin then runs a background agent that investigates the observation and
records what it found, raises the observation again at a later turn end, and lets the developer
decide with the findings in front of them.

## The Research Loop

The `research` block on the observation holds the loop's state: `state` is one of the states
`ResearchStates` in `lib/schema/constants.mts` declares, which the diagram draws because the loop
moves between them, and `raised` records whether the `Stop` hook has told the developer:

```text
 the developer answers "research this first" in /improve:handle
   │  handle <id> --kind research --session <id>
   ▼
 researching   research.state=researching  raised=false
   │  the handle skill dispatches the researcher agent in the background, then runs
   │  research start <id> --session <id> --agent "<how the agent can be found>"
   ▼
 researching   the agent reads the repository and investigates
   │  the agent runs research findings <id> --text "<findings>"
   ▼
 findings      research.state=findings-ready  completed=<time>  raised=false
   │           the text is appended to notes under a dated line
   │  the Stop hook, at the end of any later turn, in any session
   ▼
 findings      research.raised=true; the reply ends with
   │           "Research finished on <id>: <title>; findings are in its notes."
   │  /improve:handle <id>, which shows the findings beneath the title
   ▼
 handled | suppressed | researching | resolved
```

The word in the left column is the derived status after the arrow above it. Raising the findings
changes no status; only a new decision does, and any `handle` with another kind replaces the
disposition and removes the block. Choosing research again starts a new investigation from a fresh
block.

## Choosing Research

The level-1 question's four options are full, so research is reached through "Other", or through an
instruction passed to `/improve:handle`. The skill then records the disposition, which writes a
`research` block with `state: researching`, `started` set to now, `agent` and `completed` null and
`raised` false; dispatches one researcher agent per observation; records how that agent can be found
with `research start`; and reports that the observation waits in `researching`. It is not asked
about again until its findings are raised.

## The Researcher Agent

`agents/researcher.md` defines the agent, on the `sonnet` model with `Read`, `Bash` and `WebFetch`.
Its brief carries the observation's id, title and description, the `details` of each sighting, the
options with the recommended one marked, the notes, and the absolute path of the CLI, and nothing
else from the conversation. It edits no file in the repository: it checks each claim with read-only
commands, repeats the measurements, and writes its findings in three parts (what it checked, what it
found with the numbers or paths that show it, and a recommended disposition with the reason). Its
one ledger command records them:

```bash
node "/abs/path/to/tooling/agents/src/plugins/improve/bin/improve" research findings full-rebuild-on-doc-edit \
  --text "Checked: the docs build log. Found: every page rebuilds because ... Recommend: fix now."
```

Where it reaches no conclusion, it records what it checked and what stayed unknown.

## Where Findings Are Written

`research findings` refuses an observation that is not in `researching`. Otherwise it appends the
text to `notes` under a dated `Research findings:` line, and sets `state: findings-ready`,
`completed` to now and `raised: false`:

```yaml
notes: |
  [2026-10-25] Research findings:
  Checked: the docs build log and the cache directory. Found: every page rebuilds because the
  navigation file is an input to each page, 212 s of 230 s. Recommend: fix now, split the
  navigation input.
research:
  state: findings-ready
  started: '2026-10-25T10:05:00-04:00'
  agent: background agent started by the handle skill
  completed: '2026-10-25T10:19:00-04:00'
  raised: false
```

## When Findings Are Raised

The `Stop` hook raises every observation whose block is `findings-ready` with `raised: false`, in
whichever session the turn ends, because the findings belong to the ledger rather than to a session.
The `raise` toggle decides what the turn end does with them, as it does with candidates, and
[Hooks](./hooks.md#stop) gives each outcome's text; where nothing is raised, `/improve:handle all`
still lists observations in `findings` first among the observations. The hook marks
`research.raised` before it blocks, so each finding is raised once; `research raised` sets the same
flag by hand.

## Research That Does Not Finish

An agent that fails, is interrupted or never records leaves the observation in `researching`, and
nothing raises it. `status` and `list --status researching` show it, and `clean scan` flags one that
has been researching for more than 14 days with the code `research-stale`, which has no mechanical
fix. The way out is to run `research start` again, record a decision with `handle`, which removes
the block, or record findings by hand with `research findings`.
