---
name: ai-sweeping-doc-debt
description:
  Sweep the session's doc-debt ledger, the declarations code-writing agents left without prose or
  with a block their change made stale, by handing it in batches to one prose-writer agent. Use
  after a batch of code agents has reported and before any commit, when an agent's hand-back carries
  a `Doc debt` heading, or when the developer invokes /ai-sweeping-doc-debt. It reads the ledger,
  briefs the prose-writer with each declaration and the why its code agent reported, continues the
  same agent for a later batch while that costs less than a fresh one, checks each batch once,
  clears the answered lines, and names every declaration left bare for want of a why in its report
  rather than asking for one. It sweeps the ledger alone, never a branch's existing blocks, which is
  rewriting-jsdoc.
---

# Sweeping the Doc Debt

The write gate keeps the comment, JSDoc and prose rules off code-writing agents: an agent outside
their audience is denied a comment or JSDoc write under `PROSE DEFERRED`, and the gate records each
declaration it touched in the session's doc-debt ledger. This skill pays that debt before the work
is committed, through a `prose-writer` agent that holds the prose rules across the session's
batches.

It is not a corpus sweep: `rewriting-jsdoc` brings a branch's existing blocks onto the corpus, and
`docs-sweeping-references` and `rewriting-prose` sweep wiki pages, while this skill answers only the
lines the ledger lists.

## 1. Read the Ledger

Every command the skill runs passes `--session <id>`: the state directory is shared by every session
on the machine, so the script refuses to run without one rather than guess whose ledger to read.
Copy the id from the `yarn rules:doc-debt --session <id>` command under the `Doc debt` heading of
the first hand-back that carries one, from the `DOC DEBT` context the session received after a
subagent returned, or from a `DOC DEBT` commit denial, since every one of them names the same id.
The main thread is inside the prose audience, so it records no debt of its own. Where none of them
carries the command, the session has no ledger to sweep, and the skill ends.

```bash
yarn rules:doc-debt --session <id>
```

Each line reads `<declaration> (<kind>, block stale|no block) agent <agentId>`, grouped by file.
Where it lists nothing, the skill ends.

## 2. Hold Back What a Running Agent Holds

Group the lines by file, and drop every file a still-running agent holds. Those files wait for that
agent's report, which may change them again and add lines of its own.

## 3. Build the Brief

The brief names, per file:

- **Each declaration**, with its kind and whether its block is stale or missing, from the ledger
- **The why its code agent reported**, copied verbatim from that agent's hand-back, or
  `no why reported` where the hand-back gave none
- **The inline whys, for a `(file)` line of kind `inline`**: that agent was refused an inline
  comment in the file under `PROSE DEFERRED`, so the brief carries every why it reported for that
  file

A brief holds at most 15 declarations. A ledger past that is cut into batches of at most 15, cut
along files so no file's lines split across two batches, and step 4 sends each batch to the
prose-writer in turn: a prose-writer briefed with the whole of a large ledger replays its own
context on every request and stops on its spend budget before it finishes.

It names no rule: the gate lists the prose rules at the prose-writer's first edit.

## 4. Dispatch the Session's Prose-Writer, or Write the Batch in the Main Thread

Before the first batch, look for `prose-writer` among the agent types the session lists. Where it is
there, start it at the first batch, and keep its agent id. A later batch goes to that same agent
with `SendMessage` while replaying its context costs less than a fresh prose-writer's reads of the
prose rules: its reads stand for every batch, and a fresh agent pays them again. Once its context
has grown past that, start a fresh prose-writer, and keep its id for the batches after.

Where it is not there, the main thread writes the batch itself. A session that started in one
checkout and moved into a worktree cannot launch that worktree's agent definitions, so the type is
missing, and the main thread is inside the prose audience. It makes its first write, reads every
prose rule the gate lists in one message, and writes each declaration's block from the brief, and
steps 5 to 7 apply unchanged. It never briefs a `worker` agent as the prose writer: the gate reads a
context's audience from its agent type, a `worker` agent is outside the prose audience, and its
first write is refused under `PROSE DEFERRED`.

## 5. Check the Batch, Then Clear What It Answered

Once the prose-writer reports, run the `jsdoc` check once:

```bash
yarn workspace @tooling/agents jsdoc:changed
```

It reports every changed block on the branch, so read the findings on the batch's files. Send each
one back to the same prose-writer in one message, resolve it on the leaf's terms, and do not re-run
the check to confirm the fix. Then clear each file of the batch the prose-writer answered in full,
once for each agent with lines on it:

```bash
yarn rules:doc-debt --session <id> --clear <agentId> --file <path>
```

Never clear an agent's whole debt: its lines on a file step 2 held back are still owed. A gap the
prose-writer reports is answered by step 6 and clears with the rest of its file.

## 6. Report Each Gap, and Ask Nothing

A gap the prose-writer reports, a why-bound declaration no hand-back gave a why for or whose
reported why failed the content rule's radius, is already decided: the JSDoc rules let a why-bound
block exist only with a why, so the declaration stays bare, and the line clears with its file. The
session never writes that why from its own knowledge, and it never asks the developer for one: the
question would put a rule's own verdict to them as a decision. The final reply names each
declaration left bare and the file it sits in, in one line, so a why the developer does hold can be
given afterwards and written by the prose-writer in a later batch.

```text
Disallowed: the rule has already decided, and the turn stops on it anyway.
  AskUserQuestion: "ItemIdentityCard has no why from outside the repository. Leave it bare, or
  give a why?"

Correct: the verdict is applied, and the reply says what stayed bare.
  "Left bare for want of a why: ItemIdentityCard and SessionStatusLine in
   app/features/larder/components/. Say the reason if there is one, and the block gets written."
```

## 7. Commit Only on an Empty Ledger

Run `yarn rules:doc-debt --session <id>` again before any commit, never without `--session`. While
it lists a line on a file the commit carries, do not commit, and return to step 2. A line on a file
the commit leaves out, such as one a running agent still holds, does not stop it.

The `doc-debt-commit-gate` hook holds the same line: a `git commit` that carries a file with a
ledger line from its own checkout is refused, naming each file and the command that reads the
ledger. A subagent's commit is refused too, and told to leave the commit to this session. A
background agent's `Agent` call returns at launch, before it has written anything, so its debt
reaches no `DOC DEBT` notice, and the commit is where it is caught. `DOC_DEBT_COMMIT_GATE_MODE=warn`
lets the commit through with the same text, and `off` silences the hook.
