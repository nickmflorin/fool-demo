<!-- Rule-sync: 1962bf3c2b67 -->

# Questions to the Developer

This page sets when a session asks the developer something, and when it decides instead and says so.

## Content

A question to the developer is the most expensive thing a session can do. It ends the turn, so
everything after it waits on a person; it costs that person a context switch into work they handed
off precisely so they would not have to hold it; and a session that asks often teaches the developer
to answer without reading, at which point the one question that mattered gets the same reflex as the
twenty that did not. This page sets the test a question has to pass, and the two questions a session
owes whether or not it would rather not ask: an adjacent finding, and friction in the repository's
own tooling.

### What Belongs Here

This page sets when a question reaches the developer, what it carries, when a question may be
multi-select, and the one answer set every question about where or when work goes offers.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a session conducts itself otherwise**: [Agent Behavior](./agent-behavior.md)
- **The thresholds past which a change is escalated, and the plan it then states**:
  [Change Scope](./change-scope.md)
- **How a correction after a skill runs is offered for saving**:
  [Self-Improving Skills](./self-improving-skills.md)

## A Question Is Asked Only Where the Answer Is the Developer's

A question is asked only where its answer is genuinely the developer's: a decision that no rule,
directive, request, plan or earlier answer has already made, and that one option does not clearly
win. Everything else is decided, and the reply names what was decided and by what, so a wrong call
is caught by reading rather than by being asked.

The failures this rules out share one shape: the answer already exists, and the question asks the
developer to repeat it. A rule has decided the case (a why-bound declaration with no why stays bare,
a named request is the go, a named base is the baseline), and the session asks anyway, as if the
rule were a suggestion. The request or an earlier answer settled it, and the session lists it again
as open. One option plainly dominates, and the session presents both. The work is done and the
session asks whether to proceed, commit or check, when the request was the instruction to do all
three. Or the choice is one a convention or a tool makes, such as a name, a wrap, a sort order or a
file's place, and the session asks as though it were design. Each of those is a verdict handed to
the developer as a decision, and each costs a turn to give an answer that was already on the page.

What remains asked is what the sections below and the neighboring pages require, because in each the
answer is genuinely open:

- a design decision the request left unmade
- two or more valid approaches with no clear winner ([Change Scope](./change-scope.md))
- an adjacent finding and repository friction (below)
- a conflict no rule resolves
- a big decision, as [What Makes a Decision Big](#what-makes-a-decision-big) defines one

The test is the same in every case: a competent reviewer who saw the session decide it alone would
object, not because the answer is wrong but because the answer was theirs. A duplicate of the
session's own write on a pull request is none of these: no reviewer would want a say in removing it,
because the kept copy carries everything the removed one did, so
[Duplicate Posts](./duplicate-posts.md) has it reconciled at once. A design-level finding in code
the pull request adds or modifies is none of these either, unless it is a big decision: it is a
defect in the diff, which [Defects in the Diff](./defects-in-the-diff.md) fixes in the pull request.

A step in a skill or a rule that says "ask" is read under the same test, because a specific "ask"
step is the text a session has in front of it at the moment, and it outranks a general disposition
in practice however the precedence order reads. Where another rule has already decided the case the
step asks about, the verdict is applied and the question is not put; the step is then raised as
friction at the end of the turn, so it gets rewritten rather than obeyed again by the next session.

```text
Disallowed: the rule decided, and the turn stops to have the developer repeat it.
  AskUserQuestion: "ItemIdentityCard has no why from outside the repository. Leave it bare, or
  give a why?"

Correct: the verdict is applied, and the reply says what was decided and by what.
  "ItemIdentityCard stays bare: no why was reported, and a component block needs one. Say the
   reason if there is one, and the block gets written."
```

The `rule-reminder` hook puts this test in front of a session at the one moment it matters, by
holding the session's first `AskUserQuestion` call and letting the repeat through, as it does a
session's first pull request create. A rule that attaches at session start is read once and then
competes with everything read since; a denial on the call itself arrives when the session has a
question drafted and can still decide not to ask it. Because the full rule is already in the
session, the denial carries the rule's requirements card, which restates the requirements without
paying for the whole text a second time. `PR_RULES_MODE` moves the hold as it does for the pull
request holds, and [Hook Overrides](../../reference/ai/settings/hooks/overrides.md) lists it.

### What Makes a Decision Big

A decision is big where any of these holds:

- undoing it takes more than reverting its commits, as a design that later work builds on does
- it changes migrations or auth
- it deletes data
- it reaches outside the repository
- it cannot be confined to the flows in the pull request and its stack: it forces a large change or
  migration across adjacent flows outside them, with no way to narrow it to those flows or to
  grandfather the others and migrate them later

The confinement test is strict, and a change is rarely big on that ground. A change that can be
confined is not big, by any means, temporary code included: the new shape lands beside the old one,
an adapter or a per-flow opt-in carries the flows the pull request owns, and the other flows keep
the old code until a later migration. A session looks for that path before judging the change big,
and where it exists, makes the change in the pull request.

Each criterion marks a decision whose wrong call the developer cannot repair by reading the diff and
reverting it. A design that later work builds on is undone only by unwinding that work too; a change
to migrations or auth reaches systems past the pull request before anyone reviews it; deleted data
has no commit to revert; and an action outside the repository, such as a post or an issue filed, is
seen as soon as it happens. A change that cannot be confined spreads over flows the pull request
does not own, so no one can review or revert it as one piece. A change that can be narrowed to the
pull request's flows, even with temporary code, leaves the other flows to a later migration the pull
request's own stack does not have to carry. Every other decision costs at most a revert, so the
session makes it and names it in the reply.

The definition sits on this page alone, and every rule and skill that puts a big decision to the
developer cites it. A list copied into each of them would drift the first time one copy changed, and
two copies that disagree leave a session with no way to tell which decision to ask about.

### A Step That Asks Whether to Run a Check

One kind of "ask" step is outside that test: a step or a setting that tells the session to ask
whether to run a check. Whether a check runs is the developer's to start, so a session that asks it
on its own initiative makes the developer answer a question the request or the setting has already
decided, which is the failure this section rules out. A step or a setting that says to ask is the
developer's own explicit choice instead: the `ask` value of `verification.localVerification` has the
session ask once, before any checker runs, and following it obeys the developer rather than the
session's volition. [Verification Commands](./verification-commands.md) sets out the setting's
values.

## An Adjacent Finding Is Put to the Developer, Never Deferred by Default

Doing the work turns up problems nobody asked about. A constant that is coarser than its own comment
claims, one declaration of a fact that exists in three places, a check that invalidates far more
than it reads, a defect one directory over. The minimal-change rule in
[Agent Behavior](./agent-behavior.md) settles what happens to the code: none of it is written
without approval. This section settles what happens to the **finding**, which is a different
question and has the opposite failure mode.

The reflex to guard against is the session deciding, on its own authority, that something is "a
separate change" and letting it die in a closing sentence. That reads as diligence, since the scope
was respected and the finding was mentioned, and it is the least useful thing that can be done with
it. A sentence in a report the developer is skimming for the thing they actually asked for records
no decision. Three weeks later nobody can tell whether the finding was weighed and declined or
simply lost, and the only person who could have judged it never knew they were being asked.

So every such finding is put to the developer at the end of the turn, as a question offering the
answers [the answer set for where or when work goes](#the-answer-set-for-where-or-when-work-goes)
lists. The question carries three things, which are what the choice turns on:

- what was found
- what it costs to leave alone
- what changing it would touch

Each is load-bearing: a finding raised without its blast radius asks the developer to decide blind,
and one raised without its cost invites a reflexive "ignore" because nothing in the question argues
for anything else. What changing it would touch informs the developer's choice and is never grounds
for the session to recommend deferring or narrowing the change. A defect in code the pull request
itself adds or modifies is not an adjacent finding at all:
[Defects in the Diff](./defects-in-the-diff.md) has it fixed in the same pull request, so asking
about it would put a question to the developer whose answer is already settled.

An observation also names what it belongs to. Whenever any reply reports something observed, a
finding or friction alike, it says whether the observation is part of something broader (an
`improve` ledger item, an issue or a rule) and names it, or says that the session looked and found
none. An observation reported alone sends the developer to search the ledger, the tracker and the
rules by hand before they can decide anything, and the session has usually just read the very item
they would be looking for. Naming the relation turns that search into a choice: widen the broader
item to cover the case, link the observation to it, or drop the observation because the item already
carries it. "Found none" earns its place too, because it tells the developer the search was made
rather than skipped.

```text
Disallowed: the observation stands alone, so the developer searches for related work by hand.
  "The transcript route refetches the session on every keystroke."

Correct: the relation is named, so the developer can widen, link or drop it.
  "The transcript route refetches the session on every keystroke, an instance of the broader
   loader-revalidation issue, which names only the roster route."
```

The value is in the option to drop the finding as much as in the options to act on it. "Ignore it",
chosen deliberately, is a better outcome than the same silence arrived at by default, because it is
a decision someone can point at later. What this rule removes is not the possibility of dropping a
finding; it is the session dropping one on the developer's behalf without telling them a choice
existed.

The threshold is whether a competent reviewer who saw the finding would want a say: a defect, a
constraint the code violates, a generalization the change has made available, a cost nobody has
priced. Formatting, naming preferences and anything the `Stop` fixer resolves are not findings, and
turning every observation into a prompt is the failure the first section of this page exists to
prevent.

The finding goes to a real prompt with selectable answers, `AskUserQuestion` in Claude Code, rather
than into prose, so each answer is recorded against the thing it settles. Unrelated decisions are
never bundled into one single-select question, because a bundle forces a single answer onto choices
that deserve different ones. Several findings share one first-stage question only as its boxes, one
box per finding, which keeps each finding's answer its own, and every later stage asks one question
per finding.

## Friction Is Put to the Developer at the End of the Turn

A session that finds a step slow or heavy on context learns something about the repository, and that
lesson dies with the session unless someone decides where to write it. The session is not the one to
decide alone. A change to a rule, an agent definition, a hook or a skill reaches every contributor
and every agent, so it is a decision about how everyone works, and it may belong in the current pull
request, in a pull request of its own, or in an issue that waits for a better moment.

So the friction is raised and the decision left to the developer. The work finishes first, because a
question put in the middle of it stops the thread for a cost the developer may want to defer, and
the end of the turn is where the whole picture is known. The question states what was noticed, the
broader item it belongs to or that there is none, as an adjacent finding does, the options for
easing it with a recommendation, and the places the fix could go, which are the answers
[the answer set for where or when work goes](#the-answer-set-for-where-or-when-work-goes) lists.
Nothing changes before the answer, which keeps the flow from being rewritten inside a pull request
about something else.

The ledger answer exists because a developer often wants a cost written down and nothing more: no
issue to triage and no branch to review, only a record that counts each later sighting until the
pattern is worth acting on. Where an active focus area already describes the friction, the plugin is
the whole route. The session stages it rather than asking, and the plugin raises it at the end of
the turn, so the developer meets it once, in the same place as every other observation, instead of
as a second question about the same cost.

This section reaches the repository's own tooling and instructions alone: a defect in product code
goes to the developer under
[the adjacent-finding question](#an-adjacent-finding-is-put-to-the-developer-never-deferred-by-default).
A practice worth repeating belongs in a committed rule, never only in a note on one machine. A
remark on the session's own wasted tokens, time or rework is the sharpest case of friction, because
the session has just measured the cost, and [Inefficiency Remarks](./inefficiency-remarks.md) has
that remark carry its fix and its question in the same reply.

```text
Disallowed: the cost is absorbed and the work carries on, so the next session pays it again and the
developer never hears of it.
  Three agents each re-read the same rules before a one-line move. The session notes to brief the
  next agent differently and says nothing.

Disallowed: the flow is changed unasked, inside a pull request about something else.
  The session rewrites the dispatch rule mid-task because it seemed slow.

Correct: the turn's work finishes, and the end of the turn raises the friction as a question.
  "While moving the tables, three agents each re-read the same rules before a one-line move. Options:
   a dispatch rule that keeps a small step in the main session, or a shared brief the agents reuse.
   I recommend the first."
  AskUserQuestion: "Three agents each re-read the same rules before a one-line move, and each later
  move pays the same. The fix touches the dispatch rule and its page. Pick what to do with it, or
  type 'Hold for now'."
    1. Address or file it (Recommended)
    2. Ignore it
    3. I don't understand
    4. Research it further
```

## A Question Is Multi-Select Only Where Every Subset of Its Options Is an Answer

A multi-select question claims that any combination of its options is something the developer could
mean. That holds where the options are independent items of one kind: which findings post as
comments, which pull requests to review, which checks run. Any subset of those is a coherent answer,
and checking several at once saves a question per item.

The claim fails where the options are alternative outcomes for one item. Two alternatives checked
together ask for two things that cannot both happen, so the session either holds the item and asks
again or guesses which was meant. Even a coherent combination means something no single box states,
so the developer has to work out what it produces before checking it. A single-select question
cannot be answered with a contradiction: the developer picks an outcome, and the pick is the answer.

```text
Disallowed: the options are alternatives, so two can be checked together and contradict.
  AskUserQuestion (multi-select): "Which format do the fixtures use?"
    [ ] YAML (Recommended)
    [ ] JSON

Correct: the same alternatives, of which exactly one is picked.
  AskUserQuestion: "Which format do the fixtures use?"
    1. YAML (Recommended)
    2. JSON
```

Where one outcome needs two choices, such as whether to act on a finding and then how, the choices
are two single-select questions asked in stages rather than boxes that combine. The second question
is asked only where the first answer calls for it, so each question shows only options that are
valid given what is already known. A rule or a skill that sets a dialog says which of the two kinds
it is, so the session asking never has to infer it from the options.

## The Answer Set for Where or When Work Goes

Every question about where or when a piece of work goes offers the same answers, whether it is about
an adjacent finding, repository friction, a rule amendment or a follow-up. A set that changes with
the kind of question makes the developer learn which answers each kind admits, and leaves each kind
short of an answer another has: a finding with no way to only record it, friction with no way to
drop it.

Where work goes is more than one choice: whether the finding is acted on at all, and, for one that
is, how it is addressed or where it is researched. A flat list of every outcome is longer than the
four options `AskUserQuestion` shows a question, beside the Other box it adds for typed text. A set
of checkboxes, one per action, fails the test in
[the multi-select section](#a-question-is-multi-select-only-where-every-subset-of-its-options-is-an-answer):
the actions are alternatives, some pairs of them contradict, and every combination leaves the
developer to work out what it produces. The answer set is therefore asked in stages. The first stage
asks what to do with each finding, the address stage asks how a finding answered "Address or file
it" is handled, and the research stage asks where a finding answered "Research it further" is
investigated.

### The First Stage Asks What to Do With a Finding

The first stage separates the findings worth acting on from the rest before any of them is asked
how. Its shape depends on how many findings the turn has: one finding is a single-select question,
and several share one multi-select question. The address and research stages are single-select
whatever the count. The option the session recommends carries `(Recommended)` and is listed first in
every stage, as [The Correct Fix Wins](./agent-behavior.md#the-correct-fix-wins) requires of every
option put to the developer.

#### The First Stage for One Finding

One finding's first stage is a single-select question whose options, in this order, are each an
outcome on its own:

1. **Ignore it**: the item is dropped, deliberately and on the record.
2. **I don't understand**: the finding is explained in full, in a reply that asks nothing, before it
   is asked again.
3. **Research it further**: the research stage asks where the finding is investigated.
4. **Address or file it**: the address stage asks how the finding is handled.

"I don't understand" is an option rather than a typed answer, because an answer that has to be typed
is one the developer has to remember exists. `Hold for now` is typed under Other, and the question
text names it: the finding stays undecided and unstarted, and is asked again on the developer's
word. Any other text typed there is the developer's instruction for the finding, since the box takes
free text and a developer who wrote something specific meant it. The question text carries
everything the choice turns on: what was found, what leaving it costs and what changing it would
touch.

#### The First Stage for Several Findings

Several findings share one multi-select question whose options are the findings, each a one-line
statement of one finding, with the question text or each option's description carrying what was
found, what leaving it costs and what changing it would touch. That question passes the multi-select
test where the old list of actions failed it: each box is a separate finding, so every subset of
checked findings is a coherent answer. A checked finding is to be addressed or filed, and an
unchecked one is ignored. A developer with six findings settles which matter in one dialog rather
than six, and the ones that matter are then asked how, one at a time.

The Other box takes text naming a finding the developer does not understand, wants researched
further or holds with `Hold for now`, and the question text says so. A typed answer naming a finding
is that finding's answer in place of its box. A question holds four findings, so further findings go
in further questions of the same call, and past sixteen in further calls asked back to back before
any later stage.

An unchecked box means "ignore" here, where in a one-finding question "Ignore it" is an option of
its own, and the difference is deliberate. Submitting a list with boxes left unchecked is an act:
the developer saw every finding and chose which to keep. A dialog that closed unanswered is no act
at all, so its findings are held rather than ignored, because silence read as a decision to drop is
the failure this page exists to prevent.

```text
Disallowed: several findings are asked as one single-select question each, so the developer answers
a dialog per finding where one list of boxes settles them.
  AskUserQuestion: "The dispatch rule sends a one-line move to a fresh agent. Pick what to do with
  it, or type 'Hold for now'."
    1. Address or file it (Recommended)
    2. Ignore it
    3. I don't understand
    4. Research it further
  AskUserQuestion: "The export spec rebuilds its fixture per case. Pick what to do with it, or type
  'Hold for now'."
    (the same four options again, one dialog per finding)

Correct: one finding is asked its first stage, then the address stage.
  AskUserQuestion: "The dispatch rule sends a one-line move to a fresh agent, which costs each such
  move a full set of rule reads. Amending it touches the rule and its page. Pick what to do with
  it, or type 'Hold for now'."
    1. Address or file it (Recommended)
    2. Ignore it
    3. I don't understand
    4. Research it further
  (the developer picks "Address or file it")
  AskUserQuestion: "The dispatch rule sends a one-line move to a fresh agent. How is the amendment
  handled? Or type 'Do it in this PR with an issue it closes'."
    1. Do it now in this PR (Recommended)
    2. File an issue and do it in a new background session
    3. File an issue and do it later
    4. Log it to the improve ledger only

Correct: several findings share one multi-select question, and each checked finding then gets an
address-stage question of its own.
  AskUserQuestion (multi-select): "Check each finding to address or file; an unchecked one is
  ignored. Type a finding's name with 'I don't understand', 'Research it further' or 'Hold for
  now' to answer it that way."
    [x] The dispatch rule sends a one-line move to a fresh agent (Recommended)
    [x] The export spec rebuilds its fixture per case (Recommended)
    [ ] The roster page's empty state repeats its heading
  AskUserQuestion: "The dispatch rule sends a one-line move to a fresh agent. How is the amendment
  handled? Or type 'Do it in this PR with an issue it closes'."
    1. Do it now in this PR (Recommended)
    2. File an issue and do it in a new background session
    3. File an issue and do it later
    4. Log it to the improve ledger only
  AskUserQuestion: "The export spec rebuilds its fixture per case. How is the fix handled? Or type
  'Do it in this PR with an issue it closes'."
    1. File an issue and do it later (Recommended)
    2. File an issue and do it in a new background session
    3. Do it now in this PR
    4. Log it to the improve ledger only
```

### The Address Stage Asks How a Finding Is Handled

The address stage is asked only for a finding answered "Address or file it", one single-select
question per finding, and holds only the answers that make sense once the finding is to be acted on:

1. **File an issue and do it in a new background session**: the session files the issue the new pull
   request will close, starts a background session on it, and carries on with its own work without
   switching branches.
2. **File an issue and do it later**: the item is written up and tracked, and nothing is started.
3. **Do it now in this PR**: the session does the item now, on this branch.
4. **Log it to the improve ledger only**: the `improve` plugin's ledger records the observation,
   with no issue and no fix.

The constraints between where the work lands and whether an issue is filed are built into the
options rather than asked. A background session always works in a pull request of its own, because
[PR Session Claims](./pr-session-claims.md) lets one session work on a pull request at a time. A new
pull request always closes an issue, as [Work Attribution](./work-attribution.md) requires, so the
first option files that issue itself and nothing can file a second one that would never close. Work
left for later is tracked only where an issue holds it, so the second option names both halves of
what it does.

The ledger option is offered only where the `improve` plugin is enabled, and the stage otherwise has
three options. Text typed under Other is the developer's instruction for the finding, and the
question text names one typed answer, `Do it in this PR with an issue it closes`, which does the
item as "Do it now in this PR" does and files an issue the pull request also closes. That outcome is
typed rather than offered because the four options are already taken. Each address-stage question
restates its finding in a sentence: its dialog opens after the first stage closed, so the developer
reads it without that stage in view.

### The Research Stage Asks Where a Finding Is Investigated

"Research it further" is for a finding that cannot be placed until more is known. The research stage
asks where that investigation runs, one single-select question per finding, with these options in
this order:

1. **In this session**: the session investigates the finding itself.
2. **In a new background session**: a background session researches the finding, then puts it to the
   developer again in its own session with what it found, and the asking session never waits on it.
3. **In this session with a subagent**: a subagent of this session investigates, per
   [Discovery](../discovery.md), with the finding in its brief.

Text typed under Other is the developer's instruction for the finding. A finding researched in this
session, by the session itself or by a subagent, is asked again as a one-finding first stage with
what was found, since the research was asked for so the finding could be placed. Research the work
itself needs is a different thing and is never an answer: whichever agent or session does the work
is told to research before it writes, so the developer is not asked to schedule it.

### Asking the Stages in Order

Every finding of the turn is asked its first stage before any later stage, and every stage question
is asked before any of the work starts. A dialog's questions are fixed when it opens, so a question
that depends on an earlier answer needs a call of its own. Each later-stage call costs one more wait
on the developer, and only for the findings that need it; it buys questions in which every option is
a valid answer. The tool takes four questions a call, so later-stage questions for more findings go
in further calls asked back to back. Inside the `/ask-me` flow the `ask-me` skill sets how many
questions a call holds and when the next call is made, because the developer sets that number for
every question the flow asks.

A finding answered "I don't understand" is explained once the later stages of the other findings are
asked, in the reply that ends the turn, which asks nothing. The explanation has to arrive in a turn
without a dialog, because a dialog covers the reply text above it, and asking the other findings'
stages first keeps their answers from waiting a turn on it.

### A Question Left Unanswered

A finding whose dialog closed unanswered is held, unless a fallback
[Unanswered Questions](./unanswered-questions.md) admits takes the option the session recommended. A
timeout never chooses an option whose outcome files an issue or opens a pull request, as
[What a Timeout Never Decides](./unanswered-questions.md#what-a-timeout-never-decides) bars an
action that reaches outside the repository from one. Those options are the address stage's "File an
issue and do it in a new background session" and "File an issue and do it later", its "Do it now in
this PR" where no branch exists yet, since that answer files the issue its new branch's pull request
closes, and the typed `Do it in this PR with an issue it closes`. A question that recommends such an
option is held when it goes unanswered. The research stage's "In a new background session" files no
issue and opens no pull request, so a timeout may choose it.

A later-stage question left unanswered holds its finding and keeps the earlier answer, so asking
again starts at that stage rather than at the first. A several-findings question that closed
unanswered holds every finding it carried, and ignores none of them, as
[the first stage for several findings](#the-first-stage-for-several-findings) argues.

### The Session That Does the Work

Work done in this pull request goes to a subagent, so the session's own thread stays on what it was
doing, except a step small enough that [Subagent Dispatch](./subagent-dispatch.md) keeps it in the
session. A new pull request always goes to a background session, so the asking session never leaves
its branch. The session files the issue, starts the background session through the
`sessions-starting-background` skill with a prompt that carries the finding, the issue's number and
the base the new branch is cut from, and never waits on it. A research background session gets a
prompt that carries the finding and tells it to research and then ask the developer again, and it
files nothing. Picking either background-session option is the developer asking for the session,
which is the condition that skill sets for starting one.

### When There Is No Branch Yet

With no branch or pull request yet, "Do it now in this PR" reads "Do it now in a new worktree branch
cut from origin's default branch", naming the developer's active integration branch in its place
while one is active, and never on `main`, because [Checkout Selection](./checkout-selection.md) sets
that cut and lands nothing on `main`. That branch's pull request needs an issue to close, so the
session files one. The question text therefore does not name the typed
`Do it in this PR with an issue it closes` until a branch exists: it would do what "Do it now in
this PR" does, and it would name a pull request that does not exist.
