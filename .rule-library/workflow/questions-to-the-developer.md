---
description:
  'A question goes to the developer only where its answer is theirs: never a verdict a rule gave, a
  point the request settled, a choice one option wins or permission to proceed; an adjacent finding
  and repository friction are asked at the end of the turn with a fixed answer set in stages, what
  to do with the finding and then how to address or research it, and a question is multi-select only
  where every subset of its options is an answer'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/questions-to-the-developer.md -->

# Questions to the Developer

A question goes to the developer only where its answer is theirs to give: a decision that no rule,
directive, request, plan or earlier answer has made, and that one option does not clearly win.
Everything else is decided, and the reply names what was decided and by what. Two kinds of question
are owed, an adjacent finding and repository friction, and each is asked at the end of the turn with
the one answer set _The Answer Set for Where or When Work Goes_ fixes.

## A Question Is Asked Only Where the Answer Is the Developer's

- **Never ask about a verdict a rule has already given.** Where a rule decides the case, the rule is
  applied and the reply names it. A why-bound declaration with no why stays bare; a request that
  named the work is the go; a named base is the baseline.
- **Never ask about what the request, the plan or an earlier answer settled.** An option already
  picked is never listed again as open, and an approved plan is never re-confirmed step by step.
- **Never ask about a choice one option clearly wins.** Where one option dominates the rest (an
  order that saves a migration, a step that avoids rework), it is made, recorded as settled where
  the work keeps its decisions, and named in the reply as made.
- **Never ask permission to proceed.** No "say go", "want me to start?", "should I commit?" or "run
  the checks?" follows an answer or a request; an answer is the instruction.
- **Never ask whether to run a check on the session's own initiative, and keep a skill step or a
  setting that explicitly says to ask.** Starting a check is the developer's to ask for, so the one
  question put is the `ask` value of `verification.localVerification`, which has the session ask
  once before any checker runs. The setting's values are in
  `docs/wiki/practices/workflow/verification-commands.md`.
- **Never ask about a mechanical or trivial choice.** A name a convention fixes, a wrap, an order a
  sorter decides, a path a layout rule places, a commit split the attribution rule decides.
- **Ask, as their own sections require, a design decision the request left open, two or more valid
  approaches with no clear winner (`docs/wiki/practices/workflow/change-scope.md`), an adjacent
  finding and repository friction (below), a conflict no rule resolves, and a big decision.** A
  duplicate of the session's own write on a pull request is none of these: it is reconciled at once,
  without a question, per `.rule-library/workflow/duplicate-posts.md`. Nor is a design-level finding
  in code the pull request adds or modifies that is not a big decision: it is fixed in the pull
  request, per `.rule-library/workflow/defects-in-the-diff.md`.
- **A decision is big where any of these holds, and every rule and skill that names a big decision
  takes this definition:**
  - undoing it takes more than reverting its commits, as a design that later work builds on does
  - it changes migrations or auth
  - it deletes data
  - it reaches outside the repository
  - it cannot be confined to the flows in the pull request and its stack: it forces a large change
    or migration across adjacent flows outside them, with no way to narrow it to those flows or to
    grandfather the others and migrate them later
- **The confinement test is strict, and a change is rarely big on that ground.** A change that can
  be confined is not big, by any means, temporary code included: the new shape lands beside the old
  one, an adapter or a per-flow opt-in carries the flows the pull request owns, and the other flows
  keep the old code until a later migration. Look for that path before judging the change big, and
  where it exists, make the change in the pull request.
- **A step in a skill or a rule that says "ask" is read under this test, except a step that asks
  whether to run a check, which is not read under it because the asking is explicit.** Where another
  rule has already decided the case any other step asks about, the verdict is applied, the question
  is not put, and the step is raised as friction at the end of the turn so it can be rewritten.

```text
Disallowed: the rule decided, and the turn stops to have the developer repeat it.
  AskUserQuestion: "ItemIdentityCard has no why from outside the repository. Leave it bare, or
  give a why?"

Correct: the verdict is applied, and the reply says what was decided and by what.
  "ItemIdentityCard stays bare: no why was reported, and a component block needs one. Say the
   reason if there is one, and the block gets written."
```

<!-- only: claude -->

The `rule-reminder` hook holds a session's first `AskUserQuestion` call on this rule's requirements
card, and the repeat passes, so the test is in front of the session at the moment it is about to
ask. `PR_RULES_MODE` takes `deny`, the default, `warn`, or `off`, which turns off that hold and
nothing else.

<!-- /only -->

## An Adjacent Finding Is Put to the Developer, Never Deferred by Default

Work turns up problems the request did not name: a coarse constant, a duplicated declaration, a
check that invalidates more than it should, a defect one directory over.

- **None of it is written without approval, and none of it is deferred on the session's own
  authority as "a separate change" in a closing sentence.**
- **Put every such finding to the developer at the end of the turn, as a question offering the
  answers _The Answer Set for Where or When Work Goes_ lists.**
- **The question states what was found, what it costs to leave alone, and what changing it would
  touch.** What it would touch is information for the developer and never grounds to recommend
  deferring or narrowing the change.
- **A defect in code the pull request adds or modifies is not an adjacent finding; it is fixed**,
  per `docs/wiki/practices/workflow/defects-in-the-diff.md`.

Every observation names what it belongs to:

- **Whenever any reply reports something observed, a finding or friction alike, it says whether the
  observation belongs to something broader (an `improve` ledger item, an issue or a rule) and names
  it, as in "X, an instance of the broader Y".**
- **Where the session looked and found nothing broader, the reply says so.**

```text
Disallowed: the observation stands alone, so the developer searches for related work by hand.
  "The transcript route refetches the session on every keystroke."

Correct: the relation is named, so the developer can widen, link or drop it.
  "The transcript route refetches the session on every keystroke, an instance of the broader
   loader-revalidation issue, which names only the roster route."
```

The threshold is whether a competent reviewer who saw the finding would want a say: a defect, a
constraint the code violates, a generalization the change makes available, a cost nobody has priced.
Formatting, naming preferences and anything the `Stop` fixer resolves are not findings.

- **Treat as a finding whatever a competent reviewer who saw it would want a say in: a defect, a
  constraint the code violates, a generalization the change makes available, a cost nobody has
  priced.**
- **Formatting, naming preferences and anything the `Stop` fixer resolves are not findings.**

<!-- only: claude -->

- **Use `AskUserQuestion` rather than prose, so each answer is recorded against the finding it
  settles.**
- **Never bundle unrelated decisions into one single-select question.** Several findings share one
  first-stage question only as its boxes, one box per finding, since each box is a decision of its
  own, and every later stage asks one question per finding.

<!-- /only -->

## Friction Is Put to the Developer at the End of the Turn

A step that proves slow or heavy on context is a defect in the repository's own rules, agent
definitions, hooks, skills or scripts. The work does not stop for it, and the flow is not changed
unasked.

- **Finish the turn's work first, and raise the friction at the end of the turn, never in the middle
  of the work.**
- **Where the `improve` plugin is enabled and an active focus area describes the friction, stage it
  with the plugin's protocol (`improve candidate add`) instead of asking.** The plugin raises it at
  the end of the turn, and `/improve:handle` decides it.
- **Otherwise, state what was noticed, the broader item it belongs to or that there is none, the
  options for fixing or easing it, and a recommendation.**
- **Ask where the fix goes, as a question offering the answers _The Answer Set for Where or When
  Work Goes_ lists.**
- **Make no change to the flow before the answer.**
- **A remark on the session's own wasted tokens, time or rework is friction too, and carries its fix
  in the same reply**, per `.rule-library/workflow/inefficiency-remarks.md`.
- **This reaches the repository's tooling and instructions alone.** A defect in product code stays
  under _An Adjacent Finding Is Put to the Developer, Never Deferred by Default_.
- **A practice worth repeating belongs in a committed rule, never only in a note on one machine.**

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

- **A question is multi-select only where every subset of its options is a valid answer**, such as
  which findings post as comments, which pull requests to review, or which checks run.
- **Options that are alternative outcomes for one item are a single-select question.**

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

- **Where an outcome needs two choices, such as whether to act and then how, they are two
  single-select questions asked in stages, never boxes that combine.**
- **A rule or a skill that sets a dialog says which of the two it is.**

## The Answer Set for Where or When Work Goes

- **Every question about where or when a piece of work goes offers one answer set**: an adjacent
  finding, repository friction, a rule amendment and a follow-up alike.
- **The answer set is asked in stages.** The first stage asks what to do with each finding, the
  address stage asks how a finding answered "Address or file it" is handled, and the research stage
  asks where a finding answered "Research it further" is investigated.
- **The first stage is a single-select question for one finding and a multi-select question for
  several, and the address and research stages are single-select questions.**
- **`AskUserQuestion` takes at most four options a question, adds the Other box for typed text
  itself, and takes at most four questions a call.**

### The First Stage for One Finding

The first stage for one finding is one single-select question, whose options are, in this order:

1. **Ignore it**: the item is dropped, deliberately and on the record.
2. **I don't understand**: the finding is explained in full, in a reply that asks nothing, before it
   is asked again.
3. **Research it further**: the research stage asks where the finding is investigated.
4. **Address or file it**: the address stage asks how the finding is handled.

- **`Hold for now` is typed under Other, and the question text names it.** The finding stays
  undecided and unstarted, and is asked again on the developer's word.
- **Any other text typed under Other is the developer's instruction for the finding**, and no option
  is acted on.
- **The question text carries what was found, what leaving it costs and what changing it would
  touch.**

### The First Stage for Several Findings

- **Several findings share one multi-select first-stage question whose options are the findings**,
  each option a one-line statement of one finding.
- **The question text or each option's description carries what was found, what leaving it costs and
  what changing it would touch.**
- **A checked finding is to be addressed or filed, and an unchecked finding is ignored.**
- **The Other box takes text naming a finding the developer does not understand, wants researched
  further or holds with `Hold for now`, and the question text says so.** A typed answer naming a
  finding is that finding's answer in place of its box.
- **A question holds four findings.** Further findings go in further questions of the same call, and
  past sixteen findings in further calls, asked back to back before any later stage.
- **A question the developer submitted with nothing checked ignores its findings.** A question that
  closed unanswered leaves its findings held, never ignored, per
  `.rule-library/workflow/unanswered-questions.md`.
- **Each finding the session recommends addressing carries `(Recommended)` and is listed first.**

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

### The Address Stage

The address stage is one single-select question for each finding answered "Address or file it",
whose options are, in this order:

1. **File an issue and do it in a new background session**: the session files the issue the new pull
   request will close, starts a background session on it through the `sessions-starting-background`
   skill with a prompt that carries the finding, and carries on with its own work without switching
   branches.
2. **File an issue and do it later**: the item is written up and tracked, per
   `docs/wiki/practices/workflow/work-attribution.md`, and nothing is started.
3. **Do it now in this PR**: the session does the item now, on this branch. It hands the work to a
   subagent, unless `.rule-library/workflow/subagent-dispatch.md` keeps the step in the session.
4. **Log it to the improve ledger only**: the `improve` plugin's ledger records the observation,
   with no issue and no fix.

- **"Log it to the improve ledger only" is offered only where the `improve` plugin is enabled**, and
  the stage otherwise has three options.
- **Text typed under Other is the developer's instruction for the finding.** The question text names
  one typed answer, `Do it in this PR with an issue it closes`, which does the item as "Do it now in
  this PR" does and files an issue the pull request also closes.
- **With no branch or pull request yet, "Do it now in this PR" reads "Do it now in a new worktree
  branch cut from origin's default branch", and never lands on `main`**, per
  `docs/wiki/practices/workflow/checkout-selection.md`. While an integration branch of the
  developer's is active, that page cuts the worktree from it, and the option names it in place of
  origin's default branch.
- **With no branch or pull request yet, the session files the issue the new branch's pull request
  closes, and the question text does not name `Do it in this PR with an issue it closes`**, since
  that answer would do the same and name a pull request that does not exist.

### The Research Stage

The research stage is one single-select question for each finding answered "Research it further",
whose options are, in this order:

1. **In this session**: the session investigates the finding itself.
2. **In a new background session**: the session starts a background session through the
   `sessions-starting-background` skill with a prompt that carries the finding. That session
   researches the finding, then puts it to the developer again in its own session with what it
   found, and the asking session never waits on it.
3. **In this session with a subagent**: a subagent of this session investigates, per
   `.rule-library/discovery.md`, with the finding in its brief.

- **Text typed under Other is the developer's instruction for the finding.**
- **A finding researched in this session, by the session itself or by a subagent, is asked again as
  a one-finding first stage, with what was found.**
- **Research the work itself needs is never an answer.** The subagent's brief or the background
  session's prompt tells it to research before it writes.

### Asking the Stages and Acting on the Answers

- **Every finding of the turn is asked its first stage before any later stage is asked.**
- **Each finding answered "Address or file it" gets one address-stage question, and each finding
  answered "Research it further" gets one research-stage question**, at most four questions a call,
  each restating its finding in a sentence so it stands on its own.
- **Every stage question is asked before any of the work starts.**
- **A finding answered "I don't understand" is explained once the later stages of the other findings
  are asked, in the reply that ends the turn, which asks nothing.**
- **Inside the `/ask-me` flow, `.claude/skills/ask-me/SKILL.md` sets how many questions a call holds
  and when the next call is made.**
- **The option the session recommends carries `(Recommended)` and is listed first**, per "The
  Correct Fix Wins" in `docs/wiki/practices/workflow/agent-behavior.md`. The other options keep the
  order above.
- **The background session starts on the answer.** Picking "File an issue and do it in a new
  background session" or the research stage's "In a new background session" is the developer asking
  for the session, so `.claude/skills/sessions-starting-background/SKILL.md` starts it, and the
  asking session never waits on it.
- **A question that closes unanswered leaves its finding held unless a fallback applies, and a
  timeout never chooses an option whose outcome files an issue or opens a pull request**, per
  `.rule-library/workflow/unanswered-questions.md`. Those options are the address stage's "File an
  issue and do it in a new background session" and "File an issue and do it later", its "Do it now
  in this PR" where no branch exists yet, and the typed `Do it in this PR with an issue it closes`.
  A question that recommends such an option is held when it goes unanswered.
- **The research stage's "In a new background session" files no issue and opens no pull request**,
  so a timeout may choose it.
- **A later-stage question left unanswered leaves its finding held, with its earlier answer kept**,
  so asking it again starts at that stage.
