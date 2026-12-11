---
description:
  "Dispatch one deliverable per subagent, on a named file set no other agent holds, with no list of
  rules, and have it write first and read what the gate holds that write on; keep a step whose held
  rules outweigh it in the dispatching session, continue the agent that already holds the rules,
  leave a code agent's comments and JSDoc to the prose writer, and ask for a short report"
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/subagent-dispatch.md -->

# Subagent Dispatch

A subagent dispatched to write (code, specs, docs) is given one deliverable, a named set of files no
other running agent holds, and a brief that lists no rule the write gate names at its first write.
Work that breaks any of these is split before it is dispatched.

## One Deliverable per Agent

- A structural change (a restructure, a move, a rename across a module) and the behavior changes
  that land on top of it are separate dispatches, run in sequence. The structural one runs first,
  and the behavior one is briefed against the layout it left.
- A dispatch is split when it reaches more than one concern, more than eight files where the one
  concern is a pure move, or more than five files otherwise. The work is cut along the files each
  part writes.
- A dispatch is cut along the constructs it adds as well as along its files: members on a class, a
  new error type, spec cases and repoints are separate packages.
- **A piece is split off only where it outweighs the fresh agent it adds**: that agent's starting
  context plus the rules its first write is held on, which `yarn rules:loading measure` reports per
  agent type and `yarn rules:governing --held <files>` prices for a set of files.
- **Splitting a brief saves no tokens for an agent expected to stay under about 60 requests or
  300,000 tokens of context.**
- **Beside the concern and file-count limits above, a brief is cut for its size only where one agent
  is expected to pass that point.**
- **A pass that reads or corrects many documentation pages passes that point, so it is cut by page
  count.**
- **Specs go to the `test-writer` agent, except in a review-fix pass.** There the one agent per
  workspace that fixes a finding writes the spec that pins it, taking the testing rules at its first
  spec write, while the workspace's fixes and specs together stay within the five-file limit above.
  Past that limit the specs go to the `test-writer` agent.
- **Under `issues-implementing`, the `issue-implementer` writes the specs of the issue it
  implements**, taking the testing rules at its first spec write. <!-- <--- DEMO ONLY --->
  issues-implementing: who writes an implemented issue's specs -->
- **Prose passes and spec passes are batched: one `prose-writer` pass and one `test-writer` pass per
  commit and per workspace, never one per code piece.**
- Where the work has a plan document, each package (its files, the constructs it adds and the agent
  that owns it) is written there before dispatch, and the brief points at it.

```text
Disallowed: one brief carrying a module restructure and seven review fixes, so nothing can be
written until the whole restructure is planned, and a fix cannot be checked apart from it.
  Agent(prompt="Split report/ into schemas, types and constants, then apply review items 1-7.")

Correct: the restructure is its own dispatch; the fixes follow it, against the new layout.
  Agent(prompt="Split report/ into schemas.mts, types.mts and constants.mts. ...")
  (once it reports)
  Agent(prompt="In the restructured report/, apply review items 1, 2 and 3. ...")
```

## The Brief Names the Files, and the Gate Names the Rules

- List the exact files the agent owns, the ones it may write, by path. List no rule the gate will
  name, and never send the agent to read one before its first write.
- Name in the brief every rule that governs those files and that the gate will not hold this agent
  on, and have the agent read each in full before its first write. The gate skips a rule whose
  `binds.contexts` leaves the agent out, apart from a rule a markdown page's own path selects, which
  holds every agent. It also skips a rule over text the write carries from elsewhere, as a
  conversion or a move does.
- A brief that has an agent convert or carry documentation names `prose-style`, `complete-sentences`
  and `section-structure`, and `index-pages` where it owns an `index.md`.
- A brief that has an agent add to or edit documentation names the subject and the facts the page
  must carry, never where on the page the text goes or how many sentences it takes.
- That brief asks the agent to report, for each fact, the heading it landed under and the existing
  sibling it sits beside (a list item, a table row, a sentence or a subsection), or the heading it
  added and why no existing heading's subject held the fact. It never asks the agent whether the
  structure is right, which is a self-assessment.
- The dispatching session reads the section each fact landed in against that report, never only the
  hunk or the report.
- A brief never names a sibling file, folder or entry point as the template for a structure a rule
  governs, as "model it on" one does. It states the shape the rule sets, since a sibling that breaks
  the rule is migration debt, per `docs/wiki/practices/workflow/change-scope.md`.
- A brief for code under `tooling/` names the model that owns the behavior the agent writes and how
  a consumer reaches it (its entry on the `Repository`, or its named constructor where the model
  reads nothing from the repository), or says that the agent adds them where none exists, per
  `docs/wiki/practices/architecture/tooling-models.md`.
- Never send the agent to read a directory of rules, or "every file under" one.
- The agent makes its first write, the write gate's denial carries the requirements card of each
  rule that write is held on under its WRITE GATE heading, and the agent makes the same write again
  in line with the cards. It reads in full, every one in one message, only the rules the denial
  lists for a full read and any rule whose card is not enough. The rules under WRITE SCOPE hold
  nothing until a later write carries their construct, so the agent leaves them for that write.
- Where the gate degrades, it names the rules under WRITE GATE DEGRADED instead of denying, and the
  write has landed before any rule is read. The agent reads them and brings the write into line.
- `yarn rules:governing <files>` prints every rule that can govern the files, and
  `yarn rules:governing --held <files>` what a whole-file write to them is held on. `--held` prices
  a step for the dispatching session and is never the agent's reading list.
- Make the first edit to an existing file small, so the hold it draws is small. This cheapens an
  Edit only: a Write that creates a file is judged on its whole text, and a created tooling file
  whose text the write composes new is held at least on every rule that has no gate in the write
  gate's table, apart from an edit of an existing file that changes import and re-export statements
  alone. A created file whose text is carried from elsewhere in the tree, as in a split, is held
  only on the rules that attach on create.

```text
Disallowed: the brief lists rule paths, so the agent reads all of them before writing a line.
  "You own src/report/thresholds.mts. Read
   .rule-library/code-quality/style/commenting/jsdoc/content.md and
   .rule-library/code-quality/typescript/exhaustiveness.md first."

Correct: the brief names the files alone, and the gate names the rules at the first write.
  "You own src/report/thresholds.mts. Make your first edit, make it again in line with the cards
   its denial carries under WRITE GATE, and read in full, in one message, any rule it lists for a
   full read."
```

```text
Disallowed: the agent converts pages it carries in, which the gate does not hold on the prose rules,
and the brief names none, so every fragment in the drafts lands as it was.
  "You own docs/engineering-journal/plans/<plan>. Convert each draft page, keeping its
   substance and structure."

Correct: the brief names the prose rules the gate will not, and the agent reads them first.
  "You own docs/engineering-journal/plans/<plan>. Before your first edit, read
   .rule-library/documentation/prose-style.md, complete-sentences.md and
   section-structure.md in full, then convert each draft page to them."
```

```text
Disallowed: the brief places the text and sizes it, so the agent appends to a section that already
lists its members as loose paragraphs.
  "In scheduler.md, add the new nightly-digest job beside weekly-report, in one or two sentences."

Correct: the brief names the subject and the facts, and asks where each fact landed.
  "scheduler.md's Jobs section must cover nightly-digest: <the facts>. Report which of
   heading each fact landed under and the sibling it sits beside, or the heading you added."
```

```text
Disallowed: the brief names a sibling as the template, so the agent copies a shape the rule rules
out.
  "You own src/orders/validation/validate-orders/. Model it on validate-invoices beside it."

Correct: the brief names the model that owns the behavior, its entry, and the flow the agent owns.
  "The scan is `Orders.findingsSince`, in tooling/monorepo/src/model/orders/, reached as
   `repository.orders`. You own src/orders/validation/validate-orders/exec.mts, which resolves the
   base ref, calls it and prints."
```

## A Diagnosis Brief Starts From the Failure's Stack

- **A brief that sends an agent to find a failure's cause carries the failure's error and its whole
  stack trace verbatim**, copied from the log, never summarized.
- **The brief tells the agent to start from the stack's first frame in the repository's own code**,
  and to read outward from there before it searches the module graph or reads any file the stack
  does not name.
- **Where the error carries no frame in the repository's own code, the brief says so**, and the
  first step is to make the failing call name its caller, such as rerunning the one spec with the
  guard's frames printed, before any exploration.
- **An agent that can neither edit nor change how the spec runs, such as `test-failure-triage`,
  cannot take that step**, so it reports that the caller cannot be named, with the instrumentation
  the dispatching session adds.

```text
Disallowed: the brief names the symptom, so the agent searches every module that could cause it.
  Agent(prompt="The checkout spec fails because something opens a socket. Find what.")

Correct: the brief carries the stack, so the agent starts at the frame that named the caller.
  Agent(prompt="The checkout spec fails with the error and stack below, verbatim. Start from the
   first frame in the repository's own code, and read outward from it.
   <error and stack>")
```

## Prose Is Deferred to the Prose Writer

- A code-writing agent writes no comment and no JSDoc block, and its brief says so: the write gate
  refuses one under PROSE DEFERRED. A declaration the agent adds or changes is left bare. A
  directive comment, and text carried from code the checkout already holds, stay the agent's.
- A mild edit to an existing block or comment passes the gate with no rule read, and leaves no
  doc-debt line where the write changes nothing but prose, so a brief may let the agent make one and
  promises nothing larger. Mild is a reflow of the same words, a token the write renames in code,
  words removed with none added (except a reversing word, a number or a tag name), or at most three
  changed words that no clause joins.
- A connective in `source/rewording.mts` (articles, neutral prepositions, pronouns and filler words)
  never counts as a changed word when added or removed. Swapping one for a different connective
  costs a word unless both are articles or both are forms of `be`.
- A modal (`must`, `may`) or a temporal or directional word (`before`, `under`) is no connective:
  changing one costs a word, and a single swap is accepted alone, but it does not separate two
  changed words.
- Left for the prose writer: a changed reversing word (`not`, `no`, `never`, `only`, `always`,
  `but`, `if`, `without`), number or tag name, a directive, a whole block or comment added, removed,
  moved or changed in kind, an added sentence or clause, the same words reordered and a rewritten
  clause.
- A code agent's report carries, for each declaration it added or whose block it made stale, the
  why: what a reader could not reconstruct from the code, such as a constraint from outside the
  repository, a failure observed or a product decision. Where there is none, the report says so.
- Once the code agents a commit carries have reported, and always before that commit, the
  dispatching session sweeps the doc-debt ledger (the declarations the gate recorded as owing prose)
  through the `ai-sweeping-doc-debt` skill. A commit never carries a declaration the ledger still
  lists.
- The sweep writes only into files no running agent holds. A file an agent still owns waits for that
  agent's report.
- A `prose-writer` agent serves the session's batches, and the prose rules are never read in the
  main thread. The sweep starts it at the first batch, continues it with `SendMessage` for a later
  one while replaying its context costs less than a fresh prose-writer's reads of the prose rules,
  and starts a fresh one past that. Its brief carries the whys the code agents reported.
- Where the prose-writer reports a declaration whose brief carried no why or a why that failed the
  radius, it has written the what alone, or left a why-bound declaration bare, and names the gap.
  The session never writes a why itself and never asks the developer for one: the reply names each
  such declaration and the work goes on.
- The `prose-writer` owns the in-code prose a code agent's change left owing, and nothing else. A
  branch's existing blocks are `rewriting-jsdoc`'s, and wiki pages and rule text are the page
  sweepers'.

```text
Disallowed: the brief asks the code agent for prose, so the gate denies each block it writes and
the turn goes to repeating every write without one.
  Agent(prompt="You own src/report/thresholds.mts. Add the thresholds and document every export.")

Correct: the brief rules prose out and asks for the whys, and the sweep writes the blocks.
  Agent(prompt="You own src/report/thresholds.mts. Write no comment and no JSDoc block; the gate
   refuses one. Report, for each declaration you add or change, what a reader could not
   reconstruct from the code, or that there is nothing.")
  (once it reports)
  Skill("ai-sweeping-doc-debt")   (the prose-writer writes each block from those whys)
```

## A Spec a Code Change Makes False Reaches the Test Writer

- **A code agent's report names each existing spec whose assertions its change makes false**, with
  the assertion and the behavior that replaces it, or says that there is none.
- **The dispatching session carries each such spec into the `test-writer` dispatch for that
  workspace**, which corrects it in the same pass that pins the new behavior.
- **In a review-fix pass, where the agent that fixes a finding writes the specs itself, that agent
  corrects them.**

```text
Disallowed: the code agent changes behavior, its report says nothing of the specs that assert the
old behavior, and the test-writer pins only the new one, so the stale specs fail at the next run.
  Agent(prompt="You own src/orders/totals.mts. Round each line total before summing.")
  (once it reports)
  Agent(subagent_type="test-writer", prompt="Pin the per-line rounding in src/orders/totals.mts.")

Correct: the report names the specs it made false, and the test-writer's brief carries them.
  Agent(prompt="You own src/orders/totals.mts. Round each line total before summing. Report each
   existing spec whose assertions your change makes false, with the assertion and the behavior
   that replaces it, or that there is none.")
  (once it reports)
  Agent(subagent_type="test-writer", prompt="Pin the per-line rounding in src/orders/totals.mts,
   and correct tests/orders/totals.test.mts, which asserts the sum is rounded once, at the end.")
```

## The Agent Writes From Its First Decided File

The brief tells the agent to write each file as soon as it is decided and to keep writing file by
file, never to read and plan everything and write at the end.

## Parallel Agents Hold Disjoint Files

Agents run at once only where their file sets do not overlap. Work that touches a file another
running agent holds waits until that agent reports, or is handed to that agent with a message.

## A Small Step Stays in the Dispatching Session

- Dispatch a step only when it passes the file limit above or reaches more than one concern, when
  its reads or its output would flood the dispatching session (a sweep, a consolidation across many
  files), or when disjoint file sets can run at once.
- Dispatch a writing step only where the step itself outweighs the held set (the rules the write
  gate holds its writes on) that a fresh agent reads before its first write, or where the
  dispatching context cannot hold it. Price a step with `yarn rules:governing --held <files>`.
- A pure move needs no agent: the dispatching session runs `yarn move:paths`, and dispatches only
  the files that need judgment after the move.
- Write every other step in the dispatching session, or send it to the agent that has read the
  rules, per "A Later Step Continues the Agent That Holds the Rules" below.
- The gate delivers each held rule's requirements card in its denial and releases the write on it,
  in the dispatching session as in an agent, so a step the dispatching session writes itself costs
  the cards and no full read of every rule. A rule whose card is thin releases only a small edit, as
  `SmallEditLimits` in `tooling/monorepo/src/config/rules.mts` sets it.

```text
Disallowed: a fresh agent for each of three consecutive moves under the same rules.
  Agent(prompt="Move the annotation tables ...")
  Agent(prompt="Move the portrait tables ...")
  Agent(prompt="Move the commit tables ...")

Correct: one dispatch for the three, or the dispatching session writes them.
  Agent(prompt="Move the annotation, portrait and commit tables. ...")
```

## A Repoint Is One Command or One Scripted Rewrite

- Move a file or a folder with `yarn move:paths <from> <to>`, which runs `git mv` and repoints every
  relative specifier, package manifest path and document that names the old path. Never use one edit
  per importer.
- Repoint a name or a specifier that is not a moved path with one script run over the files
  `git grep -l` lists. Write the script in `$CLAUDE_JOB_DIR/tmp`, run it once, never commit it, and
  read `git diff --stat` for what it touched.
- Read what the command lists as left alone and as unresolved: a string that only resembles a path,
  and a relative specifier in a moved file that names no tracked file, are edits of their own.
- A repoint that needs a judgment at some sites is a command or a script for the rest, and an edit
  for those sites alone.

## A Later Step Continues the Agent That Holds the Rules

- Send a step whose files fall under rules an earlier agent has read to that agent with
  `SendMessage`.
- Start a new agent only where the step's files fall under different rules, or where the earlier
  agent's context is spent.
- Continue an agent only where replaying its context costs less than a fresh agent's rule reads. A
  small step whose agent holds a large context is written inline by the dispatching session instead,
  per "Economy" in `docs/wiki/practices/workflow/agent-behavior.md`.
- **A message never goes to a subagent whose context is past the resume ceiling,
  `ResumeContextCeiling` in `tooling/monorepo/src/config/spend-budgets.mts`.** A fresh agent is
  dispatched instead, with the files and the earlier agent's report.
- The `resume-ceiling` hook refuses that `SendMessage` and names the agent's context size.
  `RESUME_CEILING_MODE` takes `deny` (the default), `warn` and `off`.
- **A follow-up larger than the agent's first run goes to a fresh agent with the files and that
  agent's report**, whatever the agent's size at the send: the ceiling is measured when the message
  goes, and a large follow-up can grow the agent past it in one run.
- **A developer decision that arrives while an agent runs waits for that agent's report.** It then
  goes to that agent only where its context is under the ceiling, and otherwise to a fresh agent.
- A resumed agent runs in the session's current worktree, never the one it first wrote in. Send a
  step for another worktree's files only after the session has entered that worktree again, even
  when the step goes to the agent that already holds the rules.

## A Commit Clears the Dispatch Count

- The `dispatch-limit` hook counts the agents the main session has launched since the last commit
  against `DispatchesSinceCommitLimit` in `tooling/monorepo/src/config/spend-budgets.mts`.
- A launch of a read-only agent type that `DispatchLimitExemptAgentTypes` in the same file lists is
  not counted: `Explore`, `feedback-triager`, `pr-finding-refuter`, `pr-lens-reviewer`,
  `pr-reviewer` and `pr-rule-reviewer`.
- The hook records and judges each launch at `PreToolUse`, by its position among the launches since
  the author time of the `HEAD` commit:
  - Launches made in one message each take their own position.
  - A rebase or an amend does not clear the count.
  - A launch another hook refuses stays counted.
- The hook tells the session at the launch that reaches the limit, and past the limit refuses the
  launch in `deny` mode. `DISPATCH_LIMIT_MODE` takes `deny` (the default), `warn` and `off`.
- **The session clears the count by committing its finished streams, after the doc-debt sweep, while
  other agents are still running.**
- **A commit waits for a running agent that is writing a markdown page to report, and for no other
  running agent but one writing a file under `services/api/` where the commit's staged paths select
  the api structure check.** For the time its checks run, a commit hides the unstaged and untracked
  files those checks read: every markdown page, and the api's tree where that check runs.

## The Brief Asks for a Short Report

- Ask for the files changed with a line each, every judgment the brief left open, and every point
  left unsettled.
- Ask for nothing the diff shows: no restated signature.

## A Session Dispatches the Agent Definitions of the Checkout It Started In

- Claude Code watches the `.claude/agents/` of the checkout a session started in, so a definition
  edited there reaches that session's next dispatch.
- A session that moved into a worktree after it started does not watch that worktree's
  `.claude/agents/`, so a definition edited in the worktree reaches only a session started there.
  Until then, send the brief to the `worker` agent carrying the edited definition's instructions.
- Where `worker` is not among the session's agent types, because the checkout it started in has no
  `.claude/agents/worker.md`, the `agent-tier` hook still refuses the `general-purpose` type.
  Relaunch the session in the worktree, or ask the developer to set `AGENT_TIER_MODE=warn`.
- The `prose-writer` is an exception, and the `worker` stand-in never applies to it. A `worker`
  agent is outside the prose audience, so the gate refuses its comment or JSDoc under PROSE
  DEFERRED. Where `prose-writer` is not among the session's agent types, the main thread, which is
  inside the prose audience, writes the doc-debt batch itself, as the `ai-sweeping-doc-debt` skill
  sets out.
- A review agent launched by `pr-reviewing` is an exception too, as _Stale Agent Definitions_ in
  `.claude/skills/pr-reviewing/SKILL.md` sets out.
- Where only a review agent's instructions differ, it keeps its type and ends its prompt on the
  current definition's path.
- Where a review agent's frontmatter differs in a key Claude Code registers the agent from, or the
  session has no such agent type, the review stops before any launch.
- A hook that only the worktree's `.claude/settings.json` registers may not run in a session that
  moved into the worktree, so a session whose work depends on a hook its branch adds starts in that
  worktree.

```text
Disallowed: the session moved into a worktree, edited the agent's definition there, and dispatches
it anyway.
  (edit .claude/agents/report-writer.md in the worktree to lift a limit)
  Agent(subagent_type="report-writer", prompt="...")   (still runs under the old limit)

Correct: the brief carries the edited instructions to an agent the session runs as written.
  Agent(subagent_type="worker", prompt="<the edited definition's instructions> ...")
```

## Every Call Names Its Model and Effort

- A subagent call names both `model` and `effort`, unless the type's agent definition pins them.
  This rule is the user's request for `effort` that the Agent tool's own text asks for, and a call
  that names none inherits the dispatching session's effort.
- Every agent definition under `.claude/agents/` declares the tiers it admits, in its `models` key.
  A type with no definition file admits the default: Sonnet or Opus at `low` or `medium`. A writer
  or fixer is dispatched on Sonnet at `medium` unless the plan names another.
- `pr-reviewer` declares Sonnet at `high`, and Opus at `medium` or `high`, in its definition, and is
  pinned to Opus at `medium`.
- `worker` is the agent for work no narrower definition fits, and it replaces the `general-purpose`
  type. It is pinned to Sonnet at `medium`, so a call that names no pair runs there, and its
  declared tiers admit Sonnet and Opus at `low` and `medium` only, so a call that names Opus at
  `medium` for a piece needing judgment runs there.
- **A code piece goes to `planned-code-writer` for new code a plan designs, to `code-fixer` for a
  fix, or to `code-mover` for a move, never to `worker`.** Each declares the four tools a code piece
  uses (`Read`, `Edit`, `Write`, `Bash`), where `worker` keeps every tool apart from `Artifact` and
  starts larger by the whole tool list, a cost every later call replays.
- **A change to a pull request's branch made for an orchestrating session goes to `pr-writer`**,
  launched with worktree isolation, one unit to a launch and one writer to a pull request at a time.
- **A pull request's branch is changed through a `pr-writer` that the session owning the pull
  request launches.** A writer's push starts the state check, as
  `.rule-library/workflow/after-push.md` sets out.
- The `agent-tier` hook refuses a call typed `general-purpose` or `claude`, or typed nothing, and
  names `worker`. It denies a call whose pair its type does not admit, and names the pair to pass,
  unless the developer asked for that tier. The marker never admits a `general-purpose` call.
  `AGENT_TIER_MODE` takes `deny` (the default), `warn` and `off`.
- **A `worker` raise runs with no prompt where the developer's latest typed message names it.** The
  message names the requested model as a whole word, and its effort where that differs from the
  `worker` pin as `<effort> effort` (`high effort`, `high-effort`), each in any case. Only text the
  developer typed in the main session counts: system reminders, IDE tags, command wrappers and tool
  results never do, and a subagent's dispatcher is never verified.
- **A raise the developer's latest message did not name is put to the developer when its prompt ends
  with `# tier-raise-ok`, and denied when it does not.** The session adds the marker only for a
  raise the developer asked for in words the hook cannot read, never unasked.
- `AGENT_TIER_RAISE_POLICY` takes `verify` (the default), which applies the two bullets above, and
  `ask`, which puts every marked raise to the developer whatever the developer typed. It acts only
  under `AGENT_TIER_MODE=deny`.
- A committed agent definition's own pinned model and effort are always admitted, so the agents
  deliberately pinned at `high` dispatch as they are written.
- `Explore` is held to Haiku by the `prefer-haiku-explore` hook, and a fork runs on the dispatching
  session's model, so the tier gate judges neither.

```text
Correct: no narrower definition fits, so the worker agent runs the work on its own pin.
  Agent(subagent_type="worker", prompt="...")

Correct: the piece needs judgment, so the call overrides the pin with Opus at medium.
  Agent(subagent_type="worker", model="opus", effort="medium", prompt="...")

Disallowed: the general-purpose type is refused whatever pair it names, and the hook names worker.
  Agent(subagent_type="general-purpose", model="sonnet", effort="medium", prompt="...")

Disallowed: a writer on Opus at high effort, the pair this rule exists to close.
  Agent(subagent_type="worker", model="opus", effort="high", prompt="...")

Correct: the developer's latest message said "use Opus at high effort", so the call runs unprompted.
  Agent(subagent_type="worker", model="opus", effort="high", prompt="...")

Correct: the developer asked for a stronger writer without naming a tier, so the marker puts the
call to them.
  Agent(subagent_type="worker", model="opus", effort="high", prompt="... # tier-raise-ok")
```

## Applying the Convention

This governs a subagent dispatched to write.

- A subagent dispatched to search or read is governed by `docs/wiki/practices/discovery.md`.
- One a skill dispatches to review, whose task is reading the corpus, is governed by that skill.
- What a subagent never does, run a checker, is
  `docs/wiki/practices/workflow/verification-commands.md`.
