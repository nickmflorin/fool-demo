---
name: ask-me
description:
  Take every open question and decision the session still needs from the developer and put them in
  one flow, where a set of eight or more decisions of one kind is written to a decision table in the
  gitignored store and everything else is asked one prompt at a time, recommended answer first, with
  held and misunderstood items asked again on the developer's word and every answer recorded where
  the work tracks it. Use when the developer says "ask me", "what do you need from me", "go through
  the decisions", "walk me through the open questions", "let's decide these", "what's still open",
  or invokes /ask-me. It never runs on the session's own initiative, and it never writes a table the
  developer did not ask for.
argument-hint: '[all | blocking | <plan path or topic>] [--table]'
---

# Ask the Developer

This skill puts the questions a session has for the developer in one flow and records what the
developer decides. It never asks about running a check or syncing a plan, and it starts the work
each answer chose in the same turn, never waiting for a further go. Only a held item, or an answer
that says not to start, leaves an item unstarted, and an item whose question closes unanswered is
held unless a fallback applies.

Until the developer opens the flow, a reply that has decisions for them ends with the count and a
one-line list of the items, each naming what is to be decided and the recommended answer, and then
waits. The session also records that count where the status line reads it, as the next section
describes.

## Keep the Pending Count Current

The `workflow/pending-decisions` rule governs the count the status line shows, including its file,
its shape and how it is written, and it binds every session whether or not this skill has been
invoked. The flow keeps the count current at three points: when the list is written in step 1, when
an item is answered or held, and with zeros when the flow closes with nothing left. A held item
still counts as waiting.

## 1. Gather the Open Items

Collect every question still unanswered in the conversation before asking anything:

- Items the session summarized in a reply, such as "There are 5 things I need your decision on",
  that the developer has not answered.
- With `<plan path>`: every item marked `(Open)` in that plan's decisions page, and every item not
  yet ticked in a "To Walk Through" checklist it carries.
- With `blocking`: only the items that stop the current step. With `all` or no argument: every item.

Number the items `1..n` and write the list in the reply, one line each, naming what is to be decided
and the recommended answer. Where an item needs explaining, the explanation is written in a turn
that has no question dialog, because the dialog covers the reply text above it and an option's
preview does not reliably show. An explanation is complete: it states what the item is, why it
matters, what each option does and the recommendation, as labelled bullets of complete sentences.

### What Is Not a Decision

Everything about how the work is carried out is workflow, and the session decides it from the
repository's rules and the request, never asking and never listing it as an item. These are not
decisions:

- Running a check: a typecheck, a lint, a test run, a spelling check, a local verification, or which
  scope or workspace to run it over
- Committing, pushing, rebasing or syncing a branch, and when to do any of them
- Opening, updating, converting or merging a pull request: whether to open one, when, its title,
  body, base branch or draft state
- Filing an issue, and choosing its milestone, labels or type
- Which checkout, branch or worktree the work happens in
- Whether to start, continue or finish work the developer already asked for, and whether to dispatch
  an agent to do it
- Permission to run a command, edit a file or read a document
- Syncing a plan or a decisions page with what was decided

Where an item mixes workflow with a choice about the code, such as an approach that also asks when
to open the pull request, the code half is the item and the workflow half is decided by the session.

## 2. Route Each Item

Each item goes one of two ways:

- **A set**: eight or more items that are the same question asked of different things, such as files
  to confirm under a rename, the findings of one audit or rules to keep or cut. Ask once with
  `AskUserQuestion`: "n items are one set; a decision table, or prompts?" On "table", or with
  `--table`, write the table as step 3 sets out and stop asking about that set.
- **Everything else**: a prompt. Items about different things are never a table, whatever their
  count.

## 3. Write a Decision Table

A decision table is a markdown file in the store's data directory, which git ignores:
`.store/.data.local/decisions/<slug>.md`, where the slug is the date and a short kebab-case topic.
Write it with `Write`. Where the harness refuses `Write` because the session is in a worktree and
the store resolves into the main checkout, write the table with `Write` to a file in the session's
scratchpad directory, which is always writable, and move it with one simple command in a call of its
own, since a worktree session's shell refuses a heredoc as too complex to verify:

```bash
cp <scratchpad file> .store/.data.local/decisions/<slug>.md
```

The file holds one row per item, with the item, the session's recommendation and an empty `Override`
column that the developer fills in:

```markdown
| Item                                         | Recommendation          | Override |
| -------------------------------------------- | ----------------------- | -------- |
| The push bullet repeats the root push syntax | Shorten it to a pointer |          |
```

Reply with the file's absolute path, from `realpath`, and say that an empty `Override` accepts the
recommendation. When the developer returns, read the file, treat each filled `Override` as that
item's answer and each empty one as the recommendation, and continue from step 6.

## 4. Ask in Groups

Group independent items into `AskUserQuestion` calls, each holding at most the number the developer
has set. Read the setting with the shell before the first call:

```bash
printenv ASK_ME_QUESTIONS_PER_CALL
```

The variable is a whole number from 1 to 4, which a developer sets in the `env` block of their
`.claude/settings.local.json`. Where it is unset or not a whole number, a call holds four questions,
and a value above four is read as four, because `AskUserQuestion` refuses a call of more than four
questions. Items beyond a call's number wait for the next call, which is made after the answers to
the first arrive. For each question:

- The question field is one line naming the item by its number and subject.
- The options number at most four: the recommended answer first with `(Recommended)`, the
  alternatives, and always `Hold for now` and `I don't understand`, except that the questions about
  where or when work goes, below, set their own options: `I don't understand` is an option only on a
  one-finding first stage, `Hold for now` is typed under Other on the first stage, and a later stage
  offers neither. Where the alternatives would exceed four, keep the recommended one, the strongest
  alternative and the two standing options, and name the rest in the question text for the developer
  to type under Other.
- No context is placed only in an option's description or preview, since neither shows reliably. An
  item that needs explaining is explained first, in a turn with no dialog.

A question about where or when a piece of work goes is asked as _The Answer Set for Where or When
Work Goes_ in `.rule-library/workflow/questions-to-the-developer.md` sets out, and that section
holds every stage's options and typed answers. Each finding is asked in stages:

1. **First stage**: for one finding, a single-select question whose options are "Ignore it", "I
   don't understand", "Research it further" and "Address or file it". For several findings, one
   multi-select question whose options are the findings, at most four to a question, where a checked
   finding is addressed or filed and an unchecked one is ignored. Its text carries the findings'
   context, so it is the one question that is not held to one line, and it names the typed answers:
   `Hold for now` for one finding, and for several a finding's name with `I don't understand`,
   `Research it further` or `Hold for now`.
2. **Address stage**: one single-select question per finding answered "Address or file it", whose
   options are "File an issue and do it in a new background session", "File an issue and do it
   later", "Do it now in this PR" and, where the `improve` plugin is enabled, "Log it to the improve
   ledger only". Its text restates the finding in a sentence, so it stands on its own, and names the
   typed `Do it in this PR with an issue it closes`, except where no branch exists yet.
3. **Research stage**: one single-select question per finding answered "Research it further", whose
   options are "In this session", "In a new background session" and "In this session with a
   subagent". Its text restates the finding in a sentence.

Every stage is grouped as every other item is: a call holds at most the number the developer has
set, and the next call is made after the answers to the first arrive. The setting counts questions,
never findings, so a several-findings first-stage question still holds up to four findings. Every
first-stage call of the flow is made before any later-stage call, and the later-stage calls follow
straight after the last first-stage answers arrive, before any of the work starts.

Two cases change that order. A finding answered `I don't understand` is explained after the other
findings' later stages are asked, in the reply that ends the turn, per step 5. A first-stage call
that leaves a question unanswered is still the last call of the turn, per step 5, so no later stage
follows it. Each finding that call answered "Address or file it" or "Research it further" is held
with that answer kept, so asking again starts at that finding's later stage.

A picked "File an issue and do it in a new background session" files the issue and starts the
session at once, and a picked "In a new background session" starts the research session at once, per
step 7. A timeout never chooses an option whose outcome files an issue or opens a pull request,
which that section lists, so a question that recommends one is held when it goes unanswered.

## 5. Loop on Held and Misunderstood Items

After each call:

- An item answered `I don't understand` is explained in full in the next reply, and that reply ends
  without an `AskUserQuestion` call. The developer answers in plain text, or says "ask" for the
  prompt in the turn after. A long explanation is written to the work's decisions page, and the
  reply names its path and section.
- An item answered `Hold for now` is set aside.
- An item whose question closed with no answer is handled as
  `.rule-library/workflow/unanswered-questions.md` sets out: it is set aside as held unless a
  fallback applies, and steps 6 to 8 never record, start or report it as the developer's answer.
- A call that leaves a question unanswered is the last call of the turn, whatever fallback applies:
  every item not yet asked is held.
- Where every remaining item is held, end with "Let me know when you want me to ask again" and list
  the held items.

## 6. Record Every Answer Where the Work Tracks It

Before the reply that closes the flow, each answer lands in its home, never only in the thread:

- A plan decision: the item's `**Decision:**` line and its checklist tick in the plan's decisions
  page, and the matching "To Walk Through" item ticked.
- A choice about the work: the plan page, the issue or the pull request body it changes.
- An answer that changes a plan's pages: the pages are updated in the same turn, or the reply names
  which pages a later turn updates and why not now.

A choice a fallback takes by timeout lands in the same home, and its record says that the timeout
chose it.

## 7. Start the Work Each Answer Chose

An answer is the instruction. Before the reply ends, the session starts the work every answered item
chose: the code is written, the issue is filed, a background session is started through
`sessions-starting-background`, the page is edited or the pull request is updated. An answered item
left unstarted is lost when the session closes, so no answer is followed by "say go" or "want me to
start?". A held item is the one exception, and an answer of `Hold for now`, or one that says not to
start, is listed as held and started by nothing. The session also starts the work a fallback chose
by timeout.

## 8. Report

Reply with one line per item: answered and what started, chosen by timeout and what started, held,
or sent to a table. Then stop.
