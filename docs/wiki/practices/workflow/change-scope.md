<!-- Rule-sync: 383ede6459f7 -->

# Change Scope

How far a change reaches is decided before it is made rather than discovered after.

## Content

Five questions precede an edit: what is the change measured against, what other open pull requests
overlap it, what else does it touch, what precedent should it follow, and is it big enough that
someone should see the plan first. Each has a threshold rather than a judgment call, because the
judgment call is exactly what goes wrong under momentum — the change that seemed contained is three
packages deep before anyone notices.

### What Belongs Here

This page sets the baseline a diff is taken against, the survey of other open pull requests that
precedes a decision and where work one of them already carries lands, how the blast radius of a
change is assessed, how a precedent is mined, when existing code converts to a rule, the escalation
thresholds that decide when to stop and ask, and what the plan those thresholds ask for has to
state.

### What Does Not

Two neighboring subjects have pages of their own:

- **How a session conducts itself once the scope is settled**: [Agent Behavior](./agent-behavior.md)
- **Which source of guidance wins in a conflict**: [Rule Precedence](./rule-precedence.md)

## The Baseline Is Named Before the Diff

A task that compares, cleans up or rebases has a baseline, and `origin/main` is not it by default.
It is the pull request's base branch, or the branch the request named.

The default is wrong quietly, which is what makes it expensive. A diff against the wrong base still
produces a plausible list of files, and every step after it — the cleanup, the review, the summary —
is internally consistent with that list. Nothing surfaces the error until someone recognizes work
they did not expect to see, by which point the pass has to be thrown away rather than corrected.

Read the base through `mcp__github__pull_request_read` at `method: get`, whose `base.ref` names it,
and diff against that:

```bash
# Correct: the base the pull request actually targets, read rather than assumed.
git diff origin/feat/transcript-search...HEAD

# Disallowed: main is the wrong base under a stack, so the diff carries the branch below as well.
git diff origin/main...HEAD
```

Stacking is where it does the most damage, and stacking is the normal shape of work here. A branch
whose pull request targets another branch holds that branch's commits too, measured from `main`, so
the pass reads the work below as this branch's and edits it.

Stating the baseline in the task's first reply is what makes the error cheap. It is one sentence,
and it moves the correction to the point where nothing has been built on it yet.

## Other Open Pull Requests Are Surveyed Before a Decision

Before a plan, a design decision, a new build or a refactor, the session surveys the open pull
requests that are not merged into `main`, drafts included. Another pull request may be doing similar
work, may be stacked on or under this work, may edit the same lines, or may need updating because of
this work. Where one of the developer's own already carries the work, the work lands on it.

### Why `main` Alone Is Not Enough

Work in this repository runs in stacks and in several sessions at once, so `main` alone is an
incomplete picture of what is happening to the code. A decision made against `main` duplicates work
already open, or contradicts it, and neither shows until a reviewer or a rebase meets the second
pull request. By then the decision has been built on, so correcting it means discarding work rather
than skipping it.

### What the Survey Costs and Reports

The survey costs one bulk read of every open pull request with its changed paths. The paths decide
which pull requests deserve a closer read of their base and head branch, draft state and title, so
the read is never one per pull request. The reply that carries the decision names each pull request
that overlaps (does the same work), stacks (builds on or under this work), conflicts (edits the same
lines or files) or needs updating, or says that the survey found none. A survey that finds nothing
is stated, because an omitted survey and an empty one look the same in a reply.

### What a Duplicate or a Contradiction Asks of the Developer

A decision that duplicates or contradicts an open pull request goes to the developer before it is
made. The session cannot tell which of two pull requests should give way, because that depends on
who owns each and which is closer to landing, and choosing a side silently is the failure the survey
exists to prevent. The survey is repeated where the decision lands after the last one, since a pull
request opened or merged in between changes the answer, and again before a pull request is opened or
marked ready.

The survey never replaces the baseline, the blast-radius count or the trial merge. It reads other
pull requests, where the baseline and the count read this work's own base and callers.

```text
Correct: the plan names the two open pull requests that touch the same ledger files.
  "Survey: #4701 (draft, feat/ledger-split into main) edits ledger/schema.mts, the same file this
   plan changes, so it conflicts; #4712 (feat/ledger-reader, stacked on #4701) reads the ledger this
   plan renames, so it needs updating. Neither does this work. Which lands first?"

Disallowed: the plan reads `main` alone, so it renames what two open pull requests still edit.
  "Files: ledger/schema.mts, ledger/reader.mts. Baseline: origin/main."
```

### Work an Open Pull Request Already Carries Lands There

Where the survey finds an open pull request of the developer's own, a draft included, that already
carries the work, the work lands on that pull request's branch, in the checkout
[Checkout Selection](./checkout-selection.md) selects for it, and no new branch or pull request is
opened. A pull request carries the work where it closes the same issue, or where the work is a
follow-up to or a correction of that pull request's own change. A second pull request for the same
change splits one review across two, makes the reviewer reconcile which one holds the change as it
will land, and leaves the developer to ask why the open one was passed over.

A new pull request is opened for such work only where the developer asks for one, in the request or
in answer to a question about where the work goes, because only the developer knows whether the open
one is too far along in review to take more. Work on a concern no open pull request carries still
gets a branch of its own, so the rule never folds unrelated work into whatever happens to be open. A
pull request another author opened is never the landing place on this ground, since
[Agent Behavior](./agent-behavior.md) bars pushing to its branch without the developer's explicit
permission, and overlapping a teammate's work is a duplicate for the developer to weigh, as the
subsection above sets out.

```text
Correct: the survey finds the developer's open pull request whose change the work corrects, so the
fix lands on its branch.
  "Survey: #4730 (draft, feat/ledger-split, the developer's own) added the reader this fixes, so
   the fix goes on that branch, in its worktree, and no new pull request is opened."

Disallowed: the correction gets a branch and a pull request of its own beside the one it corrects.
  git fetch origin main
  git worktree add .claude/worktrees/ledger-fix -b fix/ledger-reader --no-track origin/main
```

## Blast Radius

Before modifying a shared module, find the call sites:

```bash
# @ui/base is imported by subpath (@ui/base/components/buttons), so match the prefix. Its importers
# sit under apps/ as well as packages/, so the search spans every tracked TypeScript file.
git grep -l "from '@ui/base" -- '*.ts' '*.tsx' '*.mts' | wc -l
```

| Importer count | Action                                        |
| -------------- | --------------------------------------------- |
| 0–2            | Proceed normally                              |
| 3–5            | Review each consumer to confirm compatibility |
| 6+             | Present the change plan before editing        |

In practice every shared library is already past the top threshold, and the count for any of them is
the search above with the package name swapped in. The table still matters, because the counts are
what turn "this feels risky" into a decision anyone can check, and because the same reasoning
applies to any module the search shows is widely consumed.

The plan the `6+` row asks for presents the correct change and its reach, never a narrower one
chosen to avoid the plan. The threshold decides when the developer sees the change and never which
change is made, so a fix to a shared library is not traded for a workaround at the call sites
because the library has many importers, as
[The Correct Fix Wins](./agent-behavior.md#the-correct-fix-wins) requires. A finding states what a
change touches, and never uses that as grounds to recommend deferring or narrowing it.

`@ui/base` is the sharpest case. It has no build step and is compiled from source by its consumers,
so a change there gates every workspace that depends on it at once — there is no compiled artifact
absorbing the change on their behalf.

## Pattern Mining

Where something has been done before, find the most recent real example and read it — the example is
evidence of the current state, never automatically the template:

```bash
git log --oneline -10 --diff-filter=A -- 'services/api/src/**/*.service.ts'
```

Read the implementation rather than only the convention docs. **Convention docs describe the ideal;
real code shows the current state.** But the current state has a shelf life the code cannot see:
much of this repository was written under earlier majors of its own dependencies, so the most recent
real example can still predate the installed version, and mirroring it writes new legacy —
`forwardRef` under React 19 is the canonical case. Before mirroring, check the pattern against the
dependency's official documentation online, current for the major in `package.json`, which
[Rule Precedence](./rule-precedence.md) places above existing code. When example, rules and
documentation agree, mirror freely — that is most of the time, and the check is cheap.

Where they conflict, present the conflict rather than silently following either side: the legacy
pattern and the documented (or currently-researched) ideal, each with its trade-offs, through the
escalation row for competing valid approaches — and the developer picks. Matching the real code is
right only after the developer chooses it. Consistency with a legacy seam is a real value, which is
exactly why it is a decision someone makes rather than a reflex the agent defaults to; a silent
match locks the legacy pattern in for one more generation, and a silent divergence hides a split
somebody needs to know about.

Pattern mining governs architecture and API shape, and never a discipline a rule covers; that limit,
and what happens where the neighboring code breaks a rule, is
[Rule Precedence](./rule-precedence.md). The limit binds the instruction as well as the code. A
brief or a plan that says "model it on" a sibling, for a structure a rule governs, hands the author
the sibling in place of the rule, and a faithful author reproduces whatever the sibling gets wrong.
The brief or the plan names the rule's shape, and a sibling that breaks the rule is migration debt,
as the next section defines it.

```text
Correct: the plan names the shape the rule sets, and the sibling is reported as debt.
  "The new validator's exec.mts calls one model method and prints, per tooling-models. The
   validators beside it keep their logic in main.mts, which the rule rules out."

Disallowed: the plan names a sibling as the template for a structure a rule governs.
  "Model the new validator on validate-invoices beside it."
```

The same evidence never argues for adding onto a layer that no longer fits. That the latest change
to a function bolted one more branch onto it shows how the function grew, not the shape the next
change should keep, so the change reshapes the layer instead, per
[Agent Behavior](./agent-behavior.md#the-layers-a-change-passes-through).

## Existing Code and Prose Convert When a Change Edits Them, Never in a Sweep

Most of the repository predates most of its rules, so nearly every rule has a backlog of code and
prose that breaks it. Every rule governs new code and prose, and what a change already adds to,
moves or rewrites, and the backlog is migration debt rather than precedent: a declaration comes into
conformance as part of a change that already edits it, and a documentation section as part of a
change that adds to or edits it, and neither is converted as a side effect of unrelated work. The
unit of prose is the section rather than the sentence because a section is read as one line of
thought, so a sentence brought into conformance beside paragraphs that are not reads as the
exception.

The two halves protect different things. Converting what a change already touches keeps the backlog
shrinking without anyone scheduling it, because the code that changes most is the code that conforms
first. Leaving the rest alone keeps a diff reviewable for what it was for: a behavior fix that
arrives beside forty unrelated renames is a diff nobody can review, and a conversion that reaches
every caller of a shared declaration is a change of its own, with its own plan.

A layer a change passes through, as
[Agent Behavior](./agent-behavior.md#the-layers-a-change-passes-through) defines it, is code the
change edits. It is brought into conformance and into shape in that change, because the change
cannot deliver its behavior well without it. The ban on converting as a side effect of unrelated
work reaches the code the change does not pass through, and never those layers.

```text
Correct: the function being fixed is converted, and the file's other declarations are left alone.
  A change fixes `getSessionLabel`, and rewrites it to the arrow form as part of the fix.

Disallowed: the fix carries a sweep of declarations it never needed to touch.
  A change fixes `getSessionLabel`, and converts the other eleven `function` declarations in its
  file on the way past.
```

This section states the principle once, for every rule. A rule repeats it only where its own case
differs: what a conversion reaches, such as every caller of a renamed export, or a scope narrower or
wider than the default, such as a heading rule that waits for a deliberate restructure.

## Escalation

Stop and ask rather than guessing in each of these situations:

| Situation                                                            | Action                                     |
| -------------------------------------------------------------------- | ------------------------------------------ |
| The change spans more than five files and its approach is still open | Present a plan before starting             |
| A test fails twice under different approaches                        | Ask — the requirement may be misunderstood |
| About to remove more than two hundred lines net                      | Confirm the deletion is intended           |
| Two or more valid approaches with no clear winner                    | Present the options with their trade-offs  |
| Modifying shared infrastructure — migrations, auth, the API contract | Confirm scope before proceeding            |
| A build or typecheck failure whose fix is not obvious                | Ask rather than making speculative changes |

The shared-infrastructure row confirms the correct change, never a narrower one chosen because the
infrastructure is shared. Like the importer count under Blast Radius, it decides when the developer
sees the change and never which change is made.

### The File Row and a Settled Change

The first row is crossed by breadth and an open approach together, never by a count alone. The count
is a proxy: a change across many files is where an unseen design decision does the most damage,
because it is applied everywhere before anyone reads it.

But the count also catches changes that carry no decision at all. A removal the developer asked for
by name, an addressing pass whose every fix was approved thread by thread, a move or a rename that
changes nothing but paths, and a prose-only change each cross five files routinely, and each has an
approach the developer has already seen. Holding one of those on a plan costs a turn and answers
nothing: the reply the plan would draw is the request that produced it. So the row counts a change
as settled in those four cases, and a settled change starts in the same turn, its plan stated for
the record where the breadth is real.

```text
Disallowed: the removal was asked for by name, and the turn ends on a plan nobody needs to answer.
  "The swarm removal touches nine pages. Here is the plan; say go."

Correct: the plan is stated, and the work starts in the same turn.
  "Removing the swarm skill from the nine pages that name it: <paths>. Baseline: origin/main.
   Out of scope: the dated research file. Starting now."
```

A reshape of the layers a change passes through is settled in the same way where the request named
the change, since the layers are part of the change the developer asked for. It starts in the same
turn with its reach stated, so the developer reads which layers moved and why. It lifts no other
threshold: a reshape that reaches a shared library with six or more importers, or shared
infrastructure such as migrations, auth or the API contract, is still presented first.

One case is settled past the shared-library threshold: a design-level fix a self-review pass makes
on the developer's own pull request, a fix that reaches a shared library's public surface included.
The self-review flow has already decided that such a finding is fixed in the pull request and that
only a big decision goes to the developer first, so a wait on the importer count's plan would ask
the developer to repeat that answer. The plan is still stated in the reply for the record, with the
library's importer count and the reach, so the developer reads which consumers the fix touched, and
the fix proceeds in the same turn.

### The Test, Deletion and Approach Rows

The second row is the one most often skipped. A test failing twice under different approaches is
evidence about the requirement rather than about the implementation, and a third attempt usually
produces a passing test that asserts the wrong thing.

The third row exists to catch behavior or content removed by accident, and its confirmation asks
exactly that. It counts a net removal: the lines an edit removes beyond the lines it adds, past two
hundred. A rewrite that replaces the lines it removes, a reshape of a layer the change passes
through included, is not a deletion under the row and asks for nothing, because what it took out it
put back in another form. A row that fired on every rewrite would fire on the ordinary shape of a
refactor, and a confirmation asked on every refactor stops being read.

The fourth row asks for the options rather than a pick. When several approaches are valid, present
them rather than silently picking one:

```text
Disallowed: one approach is picked silently, although more than one is valid.
  "I'll store the filter state in localStorage."

Correct: the options are presented with their trade-offs, and the developer picks.
  "Filter state can live in the URL search params (shareable, survives refresh, matches the other
   admin tables) or in localStorage (persists across sessions, invisible to a shared link). Which
   fits here?"
```

### The Gate Holds the Rows a Machine Can Check

Three rows are decidable from the edit that crosses them — the shared-infrastructure and deletion
rows of the table above, and the shared-library threshold under Blast Radius — and a threshold held
in prose is a threshold nobody checks under momentum, which is the failure the table exists to
prevent. `tooling/agents/src/guards/hooks/change-scope/hook.mts` holds all three.

The **path rows** are rare and expensive when missed, so they fire on the edit that crosses them,
once per session for each shared library and each kind of shared infrastructure. In `warn` the
notice arrives with that edit's result rather than ahead of it, because the harness delivers a
`PreToolUse` hook's context beside the tool result. A file inside a shared library crosses one; the
set is derived from the manifests — any workspace not declaring the `tooling` sub-type that two or
more other workspaces declare as a `workspace:` dependency — rather than copied into the hook, so a
library that gains a second consumer joins it without anyone editing a list. The shared
infrastructure the table names crosses the other: the migration ledger, the auth theme, and the API
contract, which is what a client is written against — the controllers, the resolvers and the
transfer objects.

The **deletion row** is read from the edit itself. An Edit carries the text it replaces and the text
replacing it, a MultiEdit carries several such pairs, and a Write replaces whatever the file held,
so the lines an edit is about to remove and add are known before it lands. The row counts the lines
removed beyond the lines added, and fires where that net removal passes two hundred, so moving or
rewriting a block reports nothing. The row fires once per file per session: a file whose large
deletion was raised once is not raised again on every later edit to it, while a second file's
deletion still is.

The **file row** has no hook. It asks for a plan before a change spanning more than five files with
an open approach starts, and neither half is known to a hook: a change's breadth exists only once
the work does, so a hook counting files trips on the sixth, mid-work, and a report at `Stop` arrives
after all of it, where the only reply left to the agent is an acknowledgement; and whether the
approach is settled is a fact about the request, which no edit carries. The file row stays the
session's own judgment.

The gate never decides for the developer by default. A hook cannot tell whether the scope was
already approved, and on this repository it usually was; the table asks for a conversation, and no
hook can observe whether one happened. So `CHANGE_SCOPE_MODE` is `warn`: the fact is put in front of
the session beside the edit's result, and nothing is held. `deny` is a machine's own choice to be
held to the rows the hook checks, and denies the edit; `off` silences the hook. The rows a machine
cannot check, a test failing twice, competing approaches and an opaque build failure, stay the
session's own judgment. The switch and its siblings are
[Hook Overrides](../../reference/ai/settings/hooks/overrides.md); the registration is
[Hooks](../../reference/ai/settings/hooks/index.md).

## A Large or Unverifiable Change Gets a Second Opinion First

The author of an approach is the worst placed to see what it misses, because the assumptions that
shaped it are the ones they no longer notice. A change that crosses the thresholds above (the file
row with its approach still open, or the importer count), or that no command in the session can
check, concentrates that risk: the approach is chosen once, applied across many files, and a mistake
in it surfaces only after all of them are written. A reviewer who sees the plan before the first
edit costs one round trip, and a flawed approach found afterwards costs a rewrite of everything it
touched.

A change the file row calls settled crosses nothing through the file row alone, because the breadth
that row counts carries no decision the developer has not seen. Settling what a change does still
leaves how it is carried out to the author, so a settled change is reviewed where it reaches a
shared library with six or more importers or where no command can check it. The sixty-site
conversion below could have been asked for by name, and the key sorter that reorders a frozen
object's members would still have been the author's to miss.

The reviewer is the advisor tool where the session has one, and otherwise a read-only subagent given
the plan. It receives the constraints and what cannot be verified, and never the conclusion it is
expected to confirm, because a reviewer handed a hypothesis tends to return it confirmed. What comes
back is acted on, and a conflict with evidence already gathered goes back to the reviewer once
rather than being resolved silently. The review does not replace the plan the developer approves,
and it does not replace a check that can run.

```text
Disallowed: a sixty-site rewrite that no command can check, started on the first approach thought of.
  "Converting every set to a frozen object across the six tooling packages now."

Correct: the approach is put to a reviewer first, and its objections shape the batches.
  "Before converting, I put the approach to a reviewer. It flagged that the key sorter reorders a
   frozen object's members, so sets whose order is read stay arrays, and I batch accordingly."
```

### The Dispatching Session Seeks the Second Opinion, Never a Subagent

The requirement binds the session that dispatches agents, and never a subagent. A subagent seeks no
second opinion and never calls the advisor tool, because its brief has already settled the approach
and the dispatching session reviews what it returns. Read from inside a subagent, the threshold
would catch everything: a writing agent runs no checker, so "a change no command in the session can
check" describes every change it makes. The calls are costly too, because each one sends the
subagent's transcript to the advisor model, whose tokens no spend budget counts. As measured, 95
calls from 53 of 85 subagents take 26% of all agent wall time and send that model 18.8M tokens.

## What a Plan States Before a Refactor Begins

Two rows in this file ask for a plan — the 6+ importer count under Blast Radius, and the five-file
row in the escalation table — and neither says what the plan holds, so a sentence satisfies both.
"I'll refactor the capture error handling and clean up the callers" is a plan by that standard, and
it forecloses nothing.

The failures those rows exist to prevent share one shape. A purpose-specific request comes back as a
generic abstraction. An error design gets reworked twice, because the first rework answered a
question nobody asked. A cleanup lands against the wrong baseline and edits work another branch
owns. Each of those existed as an intention well before it existed as a diff, and each surfaced only
after the code did — the point at which declining it means deleting work rather than skipping it.

So the plan states four things before the first edit:

1. **The files the change touches**, by path. The list is a tripwire: work that starts editing a
   file the plan never named has outrun the plan, and the session sees that at the edit rather than
   at review. With no list, the extra file contradicts nothing.
2. **The public API or naming the change introduces or renames** — every exported symbol, type,
   option and file name. A generic abstraction is a naming decision before it is a code decision, so
   this is where it becomes legible: `LarderError` on one line of a plan reads as a generalization,
   where the same class inside a 400-line diff reads as part of the work.
3. **What is out of scope** — the adjacent work the author believes the code needs and the request
   did not name, listed by name and left undone.
4. **The baseline the change is measured against** — the pull request's base branch, or the branch
   the request named. "The Baseline Is Named Before the Diff" above argues why the default goes
   wrong quietly; putting it in the plan is that same sentence, one step earlier.

### The Out-of-Scope List Is the Part That Does the Work

The first two parts describe the change the author will make. The third describes the change the
author nearly made instead, and nothing else in the plan reaches it. An unrequested generalization
does not announce itself — the author believes the code needs it, which is why they were about to
write it, and a file list and an API list both describe it faithfully as work.

Listing it under **out of scope** changes what saying no costs. A generalization found in review
arrives attached to working code, its tests and a commit message, so declining it asks the author to
throw away something they did well; the pressure to keep it comes from the effort already spent
rather than from the argument for it. The same generalization named in a plan costs the developer
one word, and costs the author nothing, because none of it exists yet. The line also records that
the author saw the adjacent work: an out-of-scope entry is what separates a deliberate omission from
a miss, and a diff cannot tell those apart.

Entries are named rather than gestured at. "I'll keep it focused" lists nothing and declines nothing
— the developer reading it learns only that the author intends to behave, which they already
assumed.

### The Plan Is Presented and Waited On

A plan written and proceeded past in the same turn is narration. The developer reads it once the
code it governs exists, which is the moment review would have reached the same problem, so the plan
bought nothing and cost a paragraph. Present it, stop, and let the answer arrive — the four parts
are worth stating only because each one can come back changed.

```text
Disallowed: the plan names only the work, so the shared base class arrives as a diff and the
developer declines it after it exists.
  "I'll refactor the capture error handling and clean up the callers."

Correct: the plan names the generalization it is not making, so one word settles it beforehand.
  "Files: services/api/src/capture/capture.service.ts, capture.controller.ts, capture.errors.ts.
   API: adds `CaptureUploadError`; `uploadSegment` throws it, nothing else does. No base class.
   Out of scope: a shared `LarderError` the other domains would inherit, and the duplicated retry
   block in transcode.service.ts. Both look needed; the request named neither.
   Baseline: origin/feat/capture-retry, the pull request's base, not main."
```

The reply that second plan draws — "do the base class too", or "leave both alone" — is the whole of
the decision, and it lands before either line of code.

#### An Explicit Request Is the Answer the Wait Is For

The wait exists to collect a decision, and a request that names the work and the pull request it
goes in has already made it. Waiting again asks the developer to repeat themselves: on 2026-10-30,
"do that issue in this PR as well" drew a plan and a wait for "go", and the turn went to collecting
an answer already given.

So an explicit request to do named work in a named pull request is that answer, to the importer
count's wait as to the file row's. Every other change the file row calls settled answers the file
row's wait in the same way: an addressing pass whose fixes were approved thread by thread, a
mechanical move and a prose-only change each carry their answer. They answer only that row, because
what settles them is that the breadth carries no unseen decision, and the importer count asks about
consumers the change reaches rather than about breadth. The plan is still stated, because it records
the files, the naming, what is left out and the baseline where the developer can check them, and the
work starts in the same turn. The exception is a decision the request left open: where writing the
plan surfaces one, such as a generalization the request did not name or two valid approaches it did
not choose between, it goes to the developer before the first edit, because the request settled
whether the work happens and not that.

A pull request already under review is the other exception. Work added to one is priced first, per
[New Work on a Pull Request Under Review Is Priced First](./agent-behavior.md#new-work-on-a-pull-request-under-review-is-priced-first),
because a request that names the work and the pull request has not yet weighed what the addition
costs the reviewer against a pull request of its own, and the work starts on the developer's answer
to that price.
