---
name: handle
description: >-
  Decides what to do with the improvement candidates and observations a session noticed, asking the
  developer one question tree at a time and recording each decision in the ledger. Use when the
  developer says "handle the observations", "go through what you noticed", "decide the improvement
  candidates", or invokes /improve:handle, and when a Stop block asks for the handle protocol.
argument-hint: '[session [id] | focus <id> | <ids...> | all | <instruction>]'
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/bin/improve" *), AskUserQuestion, Agent
---

# Handle

This skill collects a decision for every item first and runs the actions afterwards. It never edits
a ledger file and never decides for the developer. The command line tool is
`node "${CLAUDE_PLUGIN_ROOT}/bin/improve"`, and the session id is `${CLAUDE_SESSION_ID}`.

Read `references/question-tree.md` before the first question and `references/actions.md` before the
first action.

## Choosing the set

The argument decides what is handled, in this priority:

- Free text, such as `handle c2 by filing an issue` or `handle full-rebuild-on-doc-edit here`. Map
  it onto the tree without asking, and state the mapping in the report.
- One or more observation ids or candidate keys.
- `focus <id>`: every open observation of that area.
- `session [<id>]`: the candidates of this session, or of the named one. This is the default.
- `all`: every unhandled candidate in every session file, every open observation and every
  observation in `findings`.

## Steps

1. Run `improve sync --no-fetch --json`. Report what git resolved, and drop any item that is now
   resolved from the set with one line saying so.
2. Build the set with `improve candidate list --json` and `improve list --status all --json`, and
   number it `c1` to `cn`, candidates first and observations after, with the observations in
   `findings` listed first of the observations. For each item show its title, its focus area,
   whether it matches an existing observation and how many sightings that one has, the issue it was
   staged against with its relation, and its options with the recommended one first. Items in
   `findings` show the findings beneath the title.
3. Under `focus: open`, ask the candidates with no focus area which area they belong to before the
   level-1 question.
4. Ask the level-1 question for up to four items per `AskUserQuestion` call, then the level-2
   questions, up to four per call. Skip the items the instruction already decided.
5. Record each item in order: `candidate promote` for a candidate not yet promoted, then
   `handle <id> --kind ... --session ${CLAUDE_SESSION_ID} [--until ...] [--track ...]`, then
   `candidate handled`. A suppressed candidate that matches nothing is still promoted, so the
   suppress is remembered.
6. Run the actions grouped, following `references/actions.md`. Every item whose level-2 answer is
   "same as cK" joins the group of cK. A `Widen #N` or `Add a line to #N` answer is the developer's
   authorization to edit that issue, and no other answer edits an existing issue.
7. Report one line per item, `c1 -> <id>: <decision>, <target>`, then the items left unhandled if
   the developer stopped early.

A developer who wants the specifics of an item before deciding says `explain c2` under "Other", or
runs `/improve:explain`. Follow the `explain` skill's steps for those items, write the explanation
as a reply that carries no question, and ask again when the developer says `ask`.

If the developer dismisses the questions, leave the candidates raised and unhandled.
`/improve:handle session` picks them up later.
