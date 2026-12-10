# The Question Tree

This page describes how `handle` asks the developer about each item, written against the limits of
the `AskUserQuestion` tool: at most four questions per call, two to four options per question, and
an "Other" free-text option the tool always adds. The tree is two levels deep so that no question
needs more than four options, and every decision for every item is collected before any action runs.

## Level 1: What Should Happen

One question per item, header `c<n>`, up to four items per call:

> **c1 · Documentation edits trigger a full rebuild** (build-speed; matches
> `full-rebuild-on-doc-edit`, seen 3 times). Recommended option: rebuild only the pages whose
> sources changed. What should happen?

| Option                    | Meaning                                                                                  | Level 2  |
| ------------------------- | ---------------------------------------------------------------------------------------- | -------- |
| Fix now                   | The problem is worked on in this session or one it starts                                | Where    |
| Track                     | Filed somewhere work is planned from (an issue, a plan, a handoff), and not done now     | Where    |
| Suppress                  | Not raised again for a while, or ever                                                    | How long |
| Log it to the ledger only | Kept in the ledger as `logged`: no issue, no fix, no other branch; decided later if ever | None     |

Log it to the ledger only is the answer for "write it down and do nothing else yet". The observation
stays in `/improve:list` by default, its sightings keep counting, and it is not asked about again
until the developer runs `/improve:handle <id>`.

Items in the `findings` state (research finished, awaiting a decision) are asked the same question
with the findings shown beneath the title, and their answer replaces the `research` disposition.

A candidate staged against an issue names it after the focus area, as
`related to #N, which is narrower` or `an instance of #N`. For a narrower one the question
recommends Track, because the level-2 answer `Widen #N` brings the issue up to the observation
rather than filing a second one.

"Other" is free text and may say `same as c1`, `research this first` (recorded as the `research`
disposition, which starts the investigation and raises the observation again at a later turn end),
or a decision in words, which the skill maps onto the tree and confirms in the report. Because the
four level-1 options are full, `research` is offered by name in the question text
(`Also available via Other: research this first, explain c1`) rather than as a fifth option.

"Other" may also say `explain c1` (or `explain` for every item in the call). The skill then follows
the steps of the `explain` skill for those items, writes the explanation as its reply, and ends that
reply without a question, because a question dialog covers the text above it. Nothing is recorded.
The developer answers in text, or says `ask` and the same questions are asked again in the next
turn.

## Level 2: Where or How Long

Asked only for items whose level-1 answer has one, up to four per call. Options that depend on
`config.yaml` appear only when the action is configured. The list is built in this order and cut to
four:

**Fix now**

1. `Same as c<k>` for each earlier item in this run that chose Fix now with a target other than
   "here" (one option per distinct earlier target)
2. `Here, on this branch` → tracking `branch=<current branch>`, plus `pr=<n>` when the session knows
   the pull request
3. `Another worktree, this session` → tracking
   `branch=<name the developer gives in Other, or the skill proposes from the slug>`; the session
   then creates or enters it under the repository's rules
4. `With a handoff` (if `actions.handoff`) → one handoff per group
5. `Background session` (if `actions.background`) → one invocation per item

**Track**

1. The answers on the candidate's related issue, where it was staged against one:
   - narrower: `Widen #N` → the session widens the issue to cover the observation;
     `tracking issue=<ref>,<url>`
   - broader: `Add a line to #N` → the session adds the observation to the issue;
     `tracking issue=<ref>,<url>`
   - broader: `Already covered by #N` → no edit; `tracking issue=<ref>,<url>`
2. `Same as c<k>` for each earlier item that chose Track (one option per distinct earlier target: a
   handoff group, an issue group)
3. `Issue` (if `actions.issue`) → one issue per group; `tracking issue=<n>,<url>`
4. `Plan` (if `actions.plan`) → one invocation of the configured skill per group; `tracking` of the
   kind and reference the skill reports (for example `plan=<path>`), else none
5. `Handoff` (if `actions.handoff`) → `tracking handoff=<path>`

When the list exceeds four, the related-issue answers are kept, then the "same as" options, then the
configured actions in the order above, and the rest are reachable through "Other" by name; the
question text says so: `Also available via Other: Handoff`.

**Suppress**

1. `For two weeks` → `--until <today + 14d>`
2. `Permanently` → `--until never`
3. `Wrong focus area, drop it` → `candidate drop` (a candidate) or `reopen` plus `move` once the
   developer names the area (an observation)
4. `Until a date` → the date in Other

A suppress that is not the wrong-focus-area answer carries one more question, asked in the same call
as the duration: `Keep recording sightings?`, with `Yes` (the default, which omits `--no-record`)
and `No` (which adds `--no-record`, so new sightings are discarded). Recording keeps counting
sightings in the ledger while the observation is never raised or asked about; not recording discards
them.

## Grouping

A group is one target: all items that chose the same new handoff, the same new issue, the same plan
invocation, or `same as c<k>`. The first item of a group fixes the kind; the skill refuses to put a
Fix-now item and a Track item in one group and asks again. One invocation of the configured skill
runs per group, with every member's id, title, description, options and recommended option in the
brief, and the reference it returns is recorded on every member. A related-issue answer targets the
issue its candidate was staged against, so items join one group only where they name the same issue.

## Recording

For each item, in order: promote (if a candidate),
`handle <id> --kind <address|suppress|log|research> [--until …] [--no-record] [--track …]`,
`candidate handled`. A `research` answer then starts the investigation per the research disposition
phase, and the observation is not asked again until its findings are raised. `address` is recorded
before the action runs, with the tracking the answer already determines (branch, plan path); a
tracking reference the action produces (issue number, handoff path) is appended after it returns,
and the related issue of `Widen #N` or `Add a line to #N` once the edit to it lands. An action that
fails leaves the item `handled` with the tracking it had, and the report says the action did not
complete.

## Under `focus: open`

A candidate with `focus: null` gets one question before level 1: `Which focus area?` with up to
three existing areas plus `New focus area`, which runs the `focus` skill's overlap check and
`focus new` before continuing.
