<!-- Rule-sync: 54a1b8bd9e54 -->

# Subagent Dispatch

A subagent dispatched to write (code, specs, docs) is given one deliverable and a named set of files
no other running agent holds, and no list of the rules the write gate names at its first write. The
brief names only the rules that govern those files and that the gate will not hold the agent on. It
writes each file as soon as that file is decided. Work that breaks any of these is split before it
is dispatched.

## Content

A subagent is invisible until it writes. Between the brief and the first file, the dispatching
session and the developer watching it see a running agent and an unchanged working tree, and they
cannot tell an agent that is reading from one that has stopped. The cost of a large brief is not
that it runs slowly; it is that it runs in the dark for as long as its reading and planning take,
and when it fails late it leaves nothing a second agent can start from.

The failure this rule names has a recognizable shape. A brief bundles a module restructure with
seven review fixes, and tells the agent to read the whole testing and JSDoc corpora, the source
files and their specs, a design spec and a reference page before writing. The agent produces no file
for minutes on end and looks stalled. Nothing about the work requires that shape: the restructure
does not need the fixes to be planned, the fixes do not need the restructure's every decision, and
most of the rules the agent reads govern files it never touches.

The rules that govern a dispatch to write are listed in groups by what they protect. Those from _One
Deliverable per Agent_ through _Parallel Agents Hold Disjoint Files_ keep it out of that shape, each
shortening the time an agent runs before it lands a file or a finding. Those from _A Small Step
Stays in the Dispatching Session_ through _The Brief Asks for a Short Report_ keep a dispatch from
costing more than the work is worth, and the rest keep a dispatch on the definition and the tier the
session chose:

1. **One Deliverable per Agent**: a structural change and the behavior changes landing on it are
   separate dispatches, run in sequence, and a dispatch is cut along the constructs it adds
2. **The Brief Names the Files, and the Gate Names the Rules**: the agent owns a named set of files,
   makes its first write and reads the rules the gate's denial lists; the brief names the rules the
   gate will not hold it on, and for documentation the facts a page must carry, never their place or
   size
3. **A Diagnosis Brief Starts From the Failure's Stack**: a brief sending an agent after a failure's
   cause carries the whole stack verbatim and starts the agent at its first frame in the
   repository's own code
4. **Prose Is Deferred to the Prose Writer**: a code agent writes no comment and no JSDoc block and
   reports each declaration's why, and one prose writer per session writes the prose the doc-debt
   ledger lists
5. **A Spec a Code Change Makes False Reaches the Test Writer**: a code agent's report names each
   existing spec its change makes false, and the `test-writer` corrects it in the pass that pins the
   new behavior
6. **The Agent Writes From Its First Decided File**: each file is written as soon as it is decided
7. **Parallel Agents Hold Disjoint Files**: agents run at once only where their file sets do not
   overlap
8. **A Small Step Stays in the Dispatching Session**: a step is dispatched only where its size, its
   reads or its parallelism earn the cost, and where the step outweighs the rules it is held on
9. **A Repoint Is One Command or One Scripted Rewrite**: the importers of a moved path change in one
   `yarn move:paths` run, and other repeated changes in one script run, never in one edit per file
10. **A Later Step Continues the Agent That Holds the Rules**: a step under rules an earlier agent
    has read goes to that agent while its context is under the resume ceiling, and the
    `resume-ceiling` hook refuses a message past it
11. **A Commit Clears the Dispatch Count**: the `dispatch-limit` hook counts the launches since the
    last commit, apart from the read-only agent types it exempts, and committing finished streams
    clears it
12. **The Brief Asks for a Short Report**: the report carries judgments and open points, and leaves
    out what the diff shows
13. **A Session Dispatches the Agent Definitions of the Checkout It Started In**: a definition
    edited in a worktree the session moved into reaches only a session started there
14. **Every Call Names Its Model and Effort**: a call that names no effort inherits the session's,
    and the `agent-tier` hook denies a pair its type does not admit

### One Deliverable per Agent

A structural change — a restructure, a move, a rename across a module — and the behavior changes
that land on it are separate dispatches, run in sequence. The structural one runs first, and the
behavior one is briefed against the layout it left. Bundled, neither can be written until both are
planned, and neither can be checked or reviewed apart from the other.

```text
Disallowed: one brief carrying a module restructure and seven review fixes.
  Agent(prompt="Split report/ into schemas, types and constants, then apply review items 1-7.")

Correct: the restructure is its own dispatch; the fixes follow it, against the new layout.
  Agent(prompt="Split report/ into schemas.mts, types.mts and constants.mts. ...")
  (once it reports)
  Agent(prompt="In the restructured report/, apply review items 1, 2 and 3. ...")
```

The threshold for splitting is more than one concern, more than eight files where the one concern is
a pure move, or more than five files otherwise. The five is deliberately the same five files at
which [Change Scope](./change-scope.md) asks for a plan: work large enough to need a plan is large
enough to be cut along the files each part writes. A pure move gets eight because it writes no new
logic, so each file costs an agent a repoint and a read of the rules that govern it rather than a
design, and the cut it needs is along folders more than along concerns.

Files are not the only seam. The write gate holds a write on the rules its constructs exercise, so a
package that adds members to a class, a new error type, spec cases and a round of repoints is held
on the union of four rule sets, where four packages are each held on one. Each construct is
therefore a package of its own. Specs go to the `test-writer` agent, whose definition already
carries the testing discipline, so an agent writing source never pays for the testing rules. Where
the work has a plan document, each package (its files, the constructs it adds and the agent that
owns it) is written there before dispatch, and the brief points at it: the cut is then reviewable
before any agent runs, and a brief cannot quietly widen it.

#### A Cut Adds an Agent That Costs Context

A cut also adds an agent, and an agent is not free. Each fresh agent starts with its definition's
tools and the always-loaded instructions, then reads the rules its first write is held on, and
replays all of it on every later call. A piece is therefore split off only where it outweighs that
cost, which `yarn rules:loading measure` reports per agent type and `yarn rules:governing --held`
prices for a set of files.

A review-fix pass is the case where the cost of the cut showed. The pass that measured it sent
separate agents to write specs, each of which read mostly the source rules the code agents had
already read, and some were resumed to clear lint findings in their own specs. In a review-fix pass
the one agent per workspace that fixes a finding therefore writes the spec that pins it, and takes
the testing rules at its first spec write, while the workspace's fixes and specs together stay
within the five-file limit. Past the limit the specs go to the `test-writer` agent, because a fixer
holding that many files is the case the cut exists for. Under `issues-implementing`, the
`issue-implementer` writes the specs of the issue it implements for the same reason: a separate spec
writer would read the source rules the implementer already holds, and the issue is one deliverable.

#### A Cut for Size Pays Only Past an Agent's Context Point

Splitting a brief saves no tokens for an agent expected to stay under about 60 requests or 300,000
tokens of context. Each extra agent pays a full starting context, and the dispatching session pays a
launch and a hand-back for it, so two agents on an ordinary brief read about as much as one. A brief
is therefore cut for its size only where one agent is expected to pass that point, and the concern
and file-count limits above go on cutting it beside that.

A pass that reads or corrects many documentation pages does pass it, because each page it reads
stays in its context and is replayed on every later request, so such a pass is cut by page count.
The point comes early: as measured, about 18 pages take one agent to 616,000 tokens of context.

#### Prose and Spec Passes Are Batched

The `prose-writer` and the `test-writer` each run one pass per commit and per workspace, never one
per code piece. Each dispatch costs the dispatching session requests at its own context size,
whatever the pass carries, so a pass per piece multiplies that cost by the number of pieces.

### The Brief Names the Files, and the Gate Names the Rules

A brief lists the exact files the agent owns (the ones it may write) and no list of the rules the
gate will name. It never sends the agent to read those rules before its first write, and never to
read a directory of rules or every file under one. The agent makes its first write instead. The
write gate denies it and names, all at once, the rules that write is held on under its WRITE GATE
heading, each with its requirements card, and the agent makes the same write again in line with the
cards. It reads a rule in full, all such rules in one message, only where the denial lists it for a
full read (its card is thin, or past the denial's budget) or where its card is not enough. The rules
the denial lists under WRITE SCOPE hold nothing until a later write carries their construct, so the
agent leaves them for that write. Where the gate degrades, it names the rules under WRITE GATE
DEGRADED instead of denying, and the write has landed before any rule is read; the agent reads them
and brings the write into line.

The gate's denial is the only list as narrow as the write. `yarn rules:governing <files>` prints
every rule whose paths match the files and applies none of the gates, so for a tooling module a
quarter to a half of what it prints is never held on a whole-file write.
`yarn rules:governing --held <files>` applies the gates to a whole-file write to an existing file,
which is still an upper bound for an Edit, because the gate judges an Edit on the top-level
statements it changes. A brief that front-loads either list pays for rules the agent's writes never
draw, and a fresh agent pays it in full because nothing the dispatching session read carries over
(the next section). `--held` is the dispatching session's tool for pricing a step, never the agent's
reading list.

The first edit to an existing file is kept small for the same reason: the hold an Edit draws shrinks
with the statements it touches. That saving reaches an Edit alone. A Write that creates a file is
judged on its whole text whatever its size, so a created tooling file whose text the write composes
new is held at least on the gateless rules (the rules with no gate in the write gate's table, which
hold every write to a file they govern, apart from a write of import and re-export statements
alone), and for a context in the prose audience the JSDoc corpus is a large part of those. A created
file whose text is carried from elsewhere in the tree, as in a split, is held only on the rules that
attach on create.

[Discovery](../discovery.md) already requires the exact paths for a delegated read of documentation.
A writing agent needs no delegated read at all: the gate hands it the paths at the moment they bind.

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

#### Naming the Rules the Gate Will Not

The gate's list is only as complete as the gate's reach, and two writes fall outside it. A rule
whose `binds.contexts` leaves the agent out never holds that agent's write, apart from a rule a
markdown page's own path selects, which holds every agent. Text a write carries from elsewhere, as a
split or a conversion does, is held only on the rules that attach on create. An agent briefed with
its files alone then writes under rules it is never shown, and the defects reach the commit with no
denial to stop them.

Documentation is where the gap costs most. A `worker` agent converting draft pages carries most of
its text, so no denial names `prose-style` or `complete-sentences` for what it carries, and a page
opening on a verbless label ("How the scheduler runs.") lands as the draft had it. The brief is
where that gap is closed: it names every rule governing the agent's files that the gate will not
hold the agent on, and the agent reads each in full before its first write. Documentation an agent
converts or carries always takes `prose-style`, `complete-sentences` and `section-structure`, and
`index-pages` where the agent owns an `index.md`.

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

#### Briefing a Documentation Edit by Its Facts

[Section Structure](../documentation/section-structure.md) already requires the writing agent to
judge an addition against the whole page and reshape the section it lands in. An agent can read that
rule and still not apply it when the brief has already decided the shape. Told where the new text
goes and how many sentences it takes, an agent that has read `section-structure` appends a paragraph
to a section already written as one loose paragraph per member, because the brief left it no
placement or size to decide. Where the dispatching session then reviews the agent's report rather
than the section, the page ships with a set written as paragraphs.

Placement and size are what `section-structure` has the writing agent decide, so a brief that fixes
them overrides the rule. A brief that has an agent add to or edit documentation names the subject
and the facts the page must carry, never where on the page the text goes or how many sentences it
takes.

The brief asks for a report of facts, one line per fact the agent wrote:

- **Where the fact landed**: the heading it sits under
- **What it sits beside**: the existing list item, table row, sentence or subsection that is its
  sibling
- **What it added, where nothing held it**: the heading the agent added, and why no existing
  heading's subject held the fact

The brief never asks the agent whether the structure is right. An agent asked which of a rule's
questions fired answers that one or none did, having appended a paragraph, because the answer is its
own assessment of its own write. A heading and a sibling are facts the dispatching session can hold
against the page: a fact reported under a heading it is no part of, or beside nothing, is the
misplacement itself. The dispatching session then reads the section each fact landed in against that
report, never only the hunk or the report, since a hunk shows what was added and never what the
section became.

```text
Disallowed: the brief places the text and sizes it, so the agent appends to a section that already
lists its members as loose paragraphs.
  "In scheduler.md, add the new nightly-digest job beside weekly-report, in one or two sentences."

Correct: the brief names the subject and the facts, and asks where each fact landed.
  "scheduler.md's Jobs section must cover nightly-digest: <the facts>. Report the heading each fact
   landed under and the sibling it sits beside, or the heading you added."
```

#### Naming the Model That Owns the Behavior, Never a Sibling

A brief is the only context its agent has, so whatever the brief names as the pattern is the pattern
the agent writes. "Model it on" a sibling is the cheapest instruction to give, and it replaces the
rule with the sibling: an agent that follows it faithfully reproduces the sibling's structure,
including every way the sibling predates the rule. A brief therefore never names a sibling file,
folder or entry point as the template for a structure a rule governs. It states the shape the rule
sets, since a sibling that breaks the rule is migration debt, as
[Change Scope](./change-scope.md#pattern-mining) says of the plan as well.

Tooling code is where that copy costs most, because
[Tooling Models](../architecture/tooling-models.md) puts all logic over the repository on a model
and the entries written before it keep theirs in a file beside `exec.mts`. A brief for code under
`tooling/` names the model that owns the behavior the agent writes and how a consumer reaches it
(its entry on the `Repository`, or its named constructor where the model reads nothing from the
repository), or says that the agent adds them where none exists. Naming the owner is the decision
the dispatching session keeps: an agent handed only a folder decides the owner by what is nearest.

```text
Disallowed: the brief names a sibling as the template, so the agent copies a shape the rule rules
out.
  "You own src/orders/validation/validate-orders/. Model it on validate-invoices beside it."

Correct: the brief names the model that owns the behavior, its entry, and the flow the agent owns.
  "The scan is `Orders.findingsSince`, in tooling/monorepo/src/model/orders/, reached as
   `repository.orders`. You own src/orders/validation/validate-orders/exec.mts, which resolves the
   base ref, calls it and prints."
```

### A Diagnosis Brief Starts From the Failure's Stack

An agent sent to find why something failed has only what its brief gives it. A brief that names the
symptom ("something opens a socket") leaves the agent to search every module that could, and that
search is where a diagnosis spends its budget: the agent reads the module graph outward from the
entry point until it happens on the caller. The stack trace already names the caller, or names the
library frame one step from it, so a brief that carries the stack verbatim and starts the agent at
its first frame in the repository's own code turns the search into a read.

The stack goes in whole, never summarized, because the frame that matters is rarely the top one: a
guard or a library throws, and the useful frame is the first one below it that the repository wrote.
Where no such frame exists, as with a call started from a detached promise, the cheapest next step
is to make the failure name its caller, before any exploration, since every later step depends on
knowing it. An agent that can neither edit nor change how the spec runs cannot take that step, so
`test-failure-triage` reports that the caller cannot be named and which instrumentation the
dispatching session should add.

```text
Disallowed: the brief names the symptom, so the agent searches for the caller.
  Agent(prompt="The checkout spec fails because something opens a socket. Find what.")

Correct: the brief carries the stack, so the agent reads from the frame that names the caller.
  Agent(prompt="The checkout spec fails with the error and stack below, verbatim. Start from the
   first frame in the repository's own code, and read outward from it.
   <error and stack>")
```

### Prose Is Deferred to the Prose Writer

A code-writing agent writes no comment and no JSDoc block, and its brief says so. The comment, JSDoc
and prose rules name the contexts that write under them, and a code agent is not among them: the
write gate neither holds nor advises those rules on it, and refuses its write of a comment that is
not a directive, or of a block, under PROSE DEFERRED. A directive comment and text carried from code
the checkout already holds still pass. A declaration the agent adds or changes is therefore left
bare, and a brief that asks for prose anyway buys a denial at every block it asks for.

A mild edit to a block or comment that already exists is the exception, because it adds no prose for
anyone to be answerable for. The gate passes it without holding the write on the prose rules, and it
leaves no line in the doc-debt ledger when the write changes nothing but prose. Three kinds of
change are mild:

1. **A reflow**: the same words in the same order, with the whitespace and line breaks moved, as
   when one added word pushes a paragraph onto another line
2. **A rename-tied token**: a word the write replaces by an identifier the file's code now declares,
   where the old identifier no longer appears in the code, such as `@param {Env}` becoming
   `@param {CommandLineEnv}` in the write that renames the type
3. **A few word changes**: at most three changed words in all, where no two are joined into a
   clause, and two changed words are joined when only connectives, or nothing, sit between them

The connectives are the articles, neutral prepositions, pronouns and filler words that carry no
claim of their own. A write may add or remove them without cost, and swapping one for a different
connective costs a changed word, since `and` for `or` or `with` for `for` changes what a sentence
claims, unless both are articles or both are forms of `be`, since such a swap fixes grammar or tense
rather than what the sentence claims. Modals (`must`, `may`) and temporal or directional words
(`before`, `under`) are not connectives: changing, adding or removing one costs a changed word, and
a single swap such as `must` for `may` is accepted alone. Like a connective, one does not separate
two changed words, so `the parser will return` becoming `the lexer will emit` is a rewritten clause.
`not`, `no`, `never`, `only`, `always`, `but`, `if` and `without` are left off that list because
each one can reverse or narrow a claim, so changing one is never mild, and neither is changing a
number or a tag name such as `@throws`, since each states a fact the reader relies on. The list
leans toward free words, because a harmless edit refused costs more than a rewrite missed.

A directive comment, a block or comment added, removed, moved or turned into another kind, an added
sentence or clause, the same words reordered (`from the cache to the store` becoming
`to the cache from the store`) and a rewritten clause are never mild, so `returns null` becoming
`throws` (two joined words) is held, and `returns null` becoming `returns undefined` (one word)
passes. A write that also changes code still records the declarations it touched, because a rename
can leave more of a block stale than the one token it changed, and a mild write that also adds a
top-level declaration stays held on the prose rules. A write that replaces a whole file is never
mild. A brief therefore may let a code agent fix a typo, reflow a block or follow a rename into an
existing block, and promises nothing larger.

The split decides where the prose rules are paid for. A fresh agent pays its held set before its
first write, as _A Small Step Stays in the Dispatching Session_ below explains, and the prose rules
would be a large share of that set for every file a code agent writes, so every code agent that
wrote its own blocks would read the whole corpus again. Kept to one agent, the corpus is read once
per session, and the main thread never reads it for prose a subagent's change left owing.

What a code agent cannot hand to anyone else is the why: what a reader could not reconstruct from
the code, such as a constraint from outside the repository, a failure the agent observed or a
product decision the brief carried. The prose writer sees the code and its brief and nothing else,
so the code agent's report names the why of each declaration it added or whose block it made stale,
and says so plainly where there is none, because an invented why reads exactly like a real one. The
dispatching session carries those whys into the prose writer's brief.

The gate records what is owed. For a code agent, each top-level declaration a write touched that
already carries a block, and each exported one it introduced without one, lands in a per-session
doc-debt ledger, and the finishing agent's lines reach the dispatching session when that agent
stops. Once the code agents a commit carries have reported, and always before that commit, the
session sweeps the ledger through the `ai-sweeping-doc-debt` skill, and a commit never carries a
declaration the ledger still lists: a bare export that ships is a block nobody is then answerable
for. The sweep writes only into files no running agent holds, for the reason _Parallel Agents Hold
Disjoint Files_ gives, so a file an agent still owns waits for that agent's report.

A `prose-writer` agent serves the session's batches. The sweep starts it at the first batch and
continues it with `SendMessage` for a later one while replaying its context costs less than a fresh
prose-writer's reads of the prose rules, as _A Later Step Continues the Agent That Holds the Rules_
requires, so its reads stand for those batches. Once its context has grown past that, the sweep
starts a fresh one and continues that one instead. It writes JSDoc blocks, comments and the in-code
prose a change made stale, and the gate denies it a code change. Where its brief carried no why for
a declaration, or a why that failed the content rule's radius, it writes the what alone, or leaves a
why-bound declaration bare, and names the gap. The session never writes a why itself: it knows no
more than the code agent reported, so a why it supplied would be invention in a confident voice. Nor
does it ask the developer for one. The JSDoc rules already say what a why-bound declaration with no
why gets, which is no block, so a question about it hands the developer a verdict a rule has made
and costs them a turn to repeat it. The reply names each declaration left bare instead, and a why
the developer does hold arrives as an ordinary later request.

The prose writer is distinct from the agents that share its subject. The `rewriting-jsdoc` skill
brings a branch's existing blocks onto the commenting corpus, and the `prose-rewriter`,
`references-sweeper` and `rules-condenser` agents own wiki pages and rule text. The prose writer
owns only the in-code prose a code agent's change left owing.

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

### A Spec a Code Change Makes False Reaches the Test Writer

A code agent that changes behavior leaves every existing spec asserting the old behavior false, and
the agent that would correct those specs never sees the change. The `test-writer` is briefed to pin
the new behavior, and nothing in that brief says which existing assertions the change contradicts,
so the stale specs stay as they were and fail at the next suite run. In the run this rule answers,
code agents changed behavior across a workspace and existing tests failed at once, each one
asserting behavior the agents had deliberately replaced.

The code agent is the one context that knows which assertions its change makes false, in the same
way it is the one that knows the why the prose writer needs. Its report therefore names each
existing spec whose assertions its change makes false, with the assertion and the behavior that
replaces it, and says plainly where there is none. The dispatching session carries each such spec
into the `test-writer` dispatch for that workspace, which corrects it in the same pass that pins the
new behavior, so the batching of spec passes holds. In a review-fix pass the agent that fixes a
finding writes the specs itself, so that agent corrects them.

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

### The Agent Writes From Its First Decided File

The brief tells the agent to write each file as soon as it is decided and to keep writing file by
file, never to read and plan everything and write at the end. A file on disk is the only progress
anyone outside the agent can see, and it is what a replacement agent starts from if this one stops.

```text
Disallowed: the agent is told to finish every decision before its first write.
  "Read the three modules and their specs, plan every change, then write all three files."

Correct: the agent writes each file the moment it is decided.
  "Write schemas.mts as soon as its shape is settled, then move to types.mts, and so on, file by
   file. Never hold a decided file back until the rest are planned."
```

### Parallel Agents Hold Disjoint Files

Agents run at once only where their file sets do not overlap. Work that touches a file another
running agent holds waits until that agent reports, or is handed to that agent with a message. Two
agents writing one file each edit against a version the other has already replaced, and the second
write either loses the first or lands on text its author never read.

```text
Disallowed: two agents running at once both own report/thresholds.mts.
  Agent(prompt="You own report/thresholds.mts and report/schemas.mts. ...")
  Agent(prompt="You own report/thresholds.mts and report/format.mts. ...")

Correct: the shared file goes to one agent, and the other's set no longer overlaps it.
  Agent(prompt="You own report/thresholds.mts and report/schemas.mts. ...")
  Agent(prompt="You own report/format.mts. ...")
```

### A Small Step Stays in the Dispatching Session

A subagent costs time and tokens that a small step does not repay. A write is held on its held set
(the rules the write gate holds that write on), and the gate keys each read per session and per
agent, so a Read releases the hold only for the context that made it. Every fresh agent therefore
reads its held set before its first write, whatever an earlier agent or the dispatching session has
already read. For a tooling module that set runs to dozens of rules and tens of thousands of tokens,
paid once per dispatch, in an agent's time, and the agent's report then comes back into the
dispatching session's context as well.

Three things decide whether a step repays that cost or stays in the dispatching session:

1. **A file-count condition**: the step is one of the cases where an agent's cost can be repaid
2. **The held set**: the step outweighs what its agent pays before writing
3. **The requirements cards**: the gate lowers what the dispatching session pays for a step it keeps

#### A File-Count Condition Is Where the Cost Can Be Repaid

The file-count conditions are the cases where the cost can be repaid:

- **A step past the file limit or one concern** needs cutting along its files anyway.
- **A sweep or a consolidation across many files** would flood the dispatching session if it read
  them itself.
- **Disjoint file sets that can run at once** finish in the time of the slowest.

A pure move is not one of them: the command moves and repoints it in the dispatching session.

#### A Writing Step Outweighs Its Held Set

Passing a file-count condition is not enough on its own: the step also has to outweigh what its
agent pays before writing. A writing step is dispatched only where the step itself costs more than
its held set, or where the dispatching context cannot hold it. `yarn rules:governing --held <files>`
prices the held set before the dispatch, as an upper bound.

Every other step is written by the dispatching session, or goes to the agent that has read the
rules, as _A Later Step Continues the Agent That Holds the Rules_ below requires. The dispatching
session's reads of the rules the gate held it on stand for every later step under them.

```text
Disallowed: a fresh agent for each of three consecutive moves under the same rules.
  Agent(prompt="Move the annotation tables ...")
  Agent(prompt="Move the portrait tables ...")
  Agent(prompt="Move the commit tables ...")

Correct: one dispatch for the three, or the dispatching session writes them.
  Agent(prompt="Move the annotation, portrait and commit tables. ...")
```

#### The Requirements Cards Lower What the Dispatching Session Pays

The gate lowers what the dispatching session pays for a small step in three ways:

1. **It delivers a card for each held rule**: its denial carries each held rule's requirements card,
   a rule cut to its requirements at a fraction of its text.
2. **It releases the write on the cards**: the release works in the dispatching session as in an
   agent, so the session reads no full rule to make a small edit.
3. **It releases a thin card only for a small edit**: a rule whose card is thin releases only a
   small edit, as `SmallEditLimits` in `tooling/monorepo/src/config/rules.mts` sets it, because a
   thin card holds too little of the rule to release a larger write.

### A Repoint Is One Command or One Scripted Rewrite

A move leaves every importer of the old path to be rewritten, and doing that file by file costs one
tool call, one rule check and one round trip per importer. The agents that moved this repository's
tooling made between 90 and 180 tool calls each, most of them single-importer edits and searches.

`yarn move:paths <from> <to>` makes the same change in one call. It runs `git mv`, finds every
specifier in each file's syntax tree, so a fixture string or an expected message that only looks
like one is left alone, and rewrites the relative specifier of each importer and of the moved file
itself. It repoints the package manifest paths and the full paths a document, a script or a
configuration file spells, skipping the dated documents under `docs/engineering-journal/`, which
describe the past. It lists what it left alone and what it could not resolve, and a session reads
that list, because each entry is an edit of its own.

A change that is not a moved path, such as a renamed export, is one script run over the files
`git grep -l` lists, and `git diff --stat` shows what it touched. That script is a scratch file and
is never committed, because the change it makes is the diff. A site that needs a judgment, such as
an import that must now go through a different module, is an edit of its own. A session that finds
itself writing the same replacement a sixth time is told so by a hook, which only advises, because a
wide edit is sometimes the right one.

### A Later Step Continues the Agent That Holds the Rules

An agent that has read the rules for one step has them for the next step under the same rules, and
has the layout the earlier step left in its own context. Sending the next step to it with
`SendMessage` keeps both and starts no new read. A new agent starts where the next step's files fall
under different rules, which it must read anyway, or where the earlier agent's context is spent.

Continuing is not free. A resumed agent replays everything it holds on every turn it is sent, so an
agent that wrote a large step carries that step's whole context into the next one. Across the
session transcripts of 2026-10-22 to 2026-10-30, a resumed general-purpose dispatch cost 1.7M tokens
at the median against 1.6M for a fresh one, so the saved rule reads do not reliably pay for the
replay. An agent is continued only where its replay costs less than a fresh agent's reads, and a
small step whose agent holds a large context is written inline by the dispatching session, as
[Economy](./agent-behavior.md#economy) prices it.

A resumed agent does not stay in the worktree it first wrote in: it runs in the session's current
one. After `EnterWorktree` moves the session, a resumed agent's writes to the worktree it started in
are refused as outside the session's worktree, so a step for another worktree's files is sent only
once the session has entered that worktree again, even when the step goes to the agent that already
holds the rules. The Claude Code documentation does not describe this, so it rests on what a session
observed.

#### The Resume Ceiling Shows When a Replay Costs Too Much

A session cannot see an agent's context size, so on its own it cannot apply the requirement that an
agent is continued only where its replay costs less than a fresh agent's reads. The resume ceiling,
`ResumeContextCeiling` in `tooling/monorepo/src/config/spend-budgets.mts`, turns the comparison into
a number, and a message never goes to a subagent whose context is past it. The `resume-ceiling` hook
refuses that `SendMessage` and names the agent's context size, so the session dispatches a fresh
agent with the files and the earlier agent's report instead. `RESUME_CEILING_MODE` takes `deny`, the
default, `warn` and `off`.

#### A Decision That Arrives Mid-Run Waits for the Report

A follow-up larger than the agent's first run goes to a fresh agent with the files and that agent's
report, whatever the agent's size at the send. The ceiling is measured when the message goes, so an
agent that stopped at a decision after a modest first run, then received the whole implementation as
its follow-up, grew past the ceiling inside that one run: one such agent went from 159K to 447K
tokens of context across 104 tool calls.

A developer decision that arrives while an agent runs waits for that agent's report. It then goes to
that agent only where its context is under the resume ceiling, and otherwise to a fresh agent. A
message sent mid-run lands on an agent that has already built its context, and everything it reads
afterwards is replayed on top of that context. As measured across 19 agents that received a message
after launch, about 32M of the 137M tokens they read afterwards are more than fresh agents would
read.

### A Commit Clears the Dispatch Count

The `dispatch-limit` hook counts the agents the main session has launched since the last commit
against `DispatchesSinceCommitLimit` in `tooling/monorepo/src/config/spend-budgets.mts`. It tells
the session at the launch that reaches the limit, and past the limit it refuses the launch in `deny`
mode. `DISPATCH_LIMIT_MODE` takes `deny`, the default, `warn` and `off`. The session clears the
count by committing its finished streams, after the doc-debt sweep that every commit waits for, and
it need not wait for the agents still running.

A commit made while agents run is safe for what they write, because each whole-tree check at a
commit hides only the unstaged and untracked files it reads, and an agent's work elsewhere stays in
the working tree. Two sets are hidden for the time the checks run: every markdown page, which the
documentation structure check reads, and the files under `services/api/`, where the commit's staged
paths select the api structure check. An agent writing into a hidden set finds its unstaged work
gone while the checks run, and a file it writes there holds the restore back, which then leaves the
stash to be restored by hand. A commit therefore waits for a running agent that is writing a
markdown page, or a file under `services/api/` in that case, to report, and for no other.

The hook records and judges each launch at `PreToolUse`, before the agent starts, because a count
taken any later arrives after the agents it counts. It judges a launch by its position among the
launches since the author time of the `HEAD` commit:

- **Launches made in one message**: each takes its own position, so one message cannot carry several
  launches past the limit as though they were one
- **A rebase or an amend**: the count stands, because either one keeps the author time of the commit
  it rewrites
- **A launch another hook refuses**: it stays counted, because the launch is recorded without
  waiting for the other hooks' decisions

A launch of a read-only agent type that `DispatchLimitExemptAgentTypes` in
`tooling/monorepo/src/config/spend-budgets.mts` lists is not counted: `Explore`, `feedback-triager`,
`pr-finding-refuter`, `pr-lens-reviewer`, `pr-reviewer` and `pr-rule-reviewer`. The limit exists to
make a session commit the streams its writing agents finished, and these agents write nothing a
commit could carry. A single review launches more of them than the limit allows without a commit
falling due, so counting them would refuse launches midway through a review.

### The Brief Asks for a Short Report

Every report returns to the dispatching session, where it stays for the rest of the work. A report
that restates signatures or lists every file with its diff duplicates what the session reads from
git for the cost of its own context. The brief names what the report holds: the files changed with a
line each, every judgment the brief left open, and every point the agent left unsettled.

### A Session Dispatches the Agent Definitions of the Checkout It Started In

Claude Code watches the `.claude/agents/` of the checkout a session started in, so a definition
edited there reaches that session's next dispatch with no restart. The watch does not follow a
session into a worktree it moves to afterwards. A session that edits a definition in such a
worktree, to lift a limit or change its instructions, therefore changes nothing for itself: its
dispatches still run the text from the checkout it started in, and the failure the edit removed
comes back as though the edit had not landed. The edited definition reaches a session started in
that worktree. Until then, the brief goes to the `worker` agent and carries the edited definition's
instructions itself, so the agent runs what the branch says rather than what the session loaded.

The `worker` type exists only where the checkout the session started in carries
`.claude/agents/worker.md`. Where it does not, the `agent-tier` hook still refuses the
`general-purpose` type, so the session is relaunched in the worktree, or the developer sets
`AGENT_TIER_MODE=warn` for it.

```text
Disallowed: the session moved into a worktree, edited the agent's definition there, and dispatches
it anyway.
  (edit .claude/agents/report-writer.md in the worktree to lift a limit)
  Agent(subagent_type="report-writer", prompt="...")   (still runs under the old limit)

Correct: the brief carries the edited instructions to an agent the session runs as written.
  Agent(subagent_type="worker", prompt="<the edited definition's instructions> ...")
```

A hook registration follows the move less predictably. Claude Code's documentation says a move into
a worktree takes the project settings with it, and that its settings watcher reloads hooks when the
file changes, but it does not say when a hook that only the worktree's `.claude/settings.json`
registers starts to run. Such a hook can stay silent after the move and start only once the settings
file changes on disk, and a session relying on it, such as one whose sweep reads the doc-debt
recorder's ledger, then works from a record that was never written. A session whose work depends on
a hook its branch adds starts in that worktree, where the registration is loaded from the first
turn.

Two agent types are exceptions to the `worker` stand-in, because each is identified by its type
rather than by its instructions:

- **The prose writer**: the write gate reads its audience from its agent type
- **A review agent**: the review's hooks and its draft reader identify a reader by its type

#### The Prose Writer

The `prose-writer` is useful because of its place in the prose audience, which a `worker` agent does
not share. The write gate reads a context's audience from its agent type, so a `worker` agent
briefed with the prose writer's instructions has its first comment or JSDoc refused under
`PROSE DEFERRED`, writes nothing, and hands the whole batch back. A session that cannot launch the
type is itself inside the prose audience, so the main thread writes the doc-debt batch, reading the
prose rules the gate lists at its first write and clearing the ledger as the `ai-sweeping-doc-debt`
skill's steps say. The cost is one read of the prose rules in the main thread for the session,
against a stand-in that fails every time.

#### The Review's Own Agents

A review agent launched by `pr-reviewing` keeps its type, because the review's hooks and its draft
reader identify a reader by that type, which a `worker` stand-in does not carry. What the review
does with a stale agent then depends on how its definition differs, which
`yarn workspace @tooling/agents pr-reviewing:stale-definitions` reports as one of three kinds:

| Kind           | What differs                                                                                | What the review does                              |
| -------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `instructions` | The definition's body, with no frontmatter key Claude Code registers the agent from changed | Ends each prompt on the current definition's path |
| `registration` | A frontmatter key Claude Code registers the agent from, such as `tools` or `hooks`          | Stops before any reader launches                  |
| `absent`       | The whole definition, which the checkout the session loaded from does not have              | Stops before any reader launches                  |

A difference in a frontmatter key that does not change the registered agent, such as `description`,
`models` or `color`, is no `registration` difference. The kind also depends on which checkout the
session loaded from. A launch checkout that no longer exists, such as a removed worktree, is a known
checkout that holds no definitions, so every review agent reads as `absent`. A session with no id,
or whose transcript holds no launch record, has no known checkout, so every review agent reads as
`instructions`.

The tools, hooks and model of the loaded definition still apply, since a prompt replaces
instructions alone. A prompt therefore repairs an `instructions` difference, which the agent reads
past by opening the current file before anything else, and repairs nothing in the frontmatter: an
agent told to follow instructions that name a tool its registration never granted fails partway
through the review rather than before it. An agent type the session lacks is refused at launch, so
an `absent` agent cannot be reached at all. A review that stops before its first launch costs a
session launched in the current checkout, where one that runs on regardless posts findings from a
set of readers that did not all do their part.

### Every Call Names Its Model and Effort

A subagent that is told no effort runs at the effort of the session that dispatched it. A session
working at high effort therefore sent code and spec writers to Opus at high effort, at 215,000 to
252,000 tokens a batch, for work a medium effort completes, and nothing stopped it because no rule
named a tier. The cost is invisible in the working tree and arrives on the bill, so the rule is
enforced where the call is made rather than found afterwards.

The Agent tool's own text says to set `effort` only when the user asks for it. This rule is that
request, written down once for every session, so a session passes the effort without being asked
each time. A type that pins its model and effort in its agent definition needs neither argument, and
a pinned pair is always admitted, because the pin is a line in a committed file that a reviewer
reads.

Each agent type carries its own tiers:

- **A type with a definition** declares its tiers in its `models` key. A type with no definition
  admits the default in `@tooling/monorepo/config/agents`, Sonnet or Opus at `low` or `medium`, so a
  writer or fixer runs on Sonnet at `medium` unless the plan names another pair.
- **The `worker`** is the agent for work no narrower definition fits, and it replaces the
  `general-purpose` type. It is pinned to Sonnet at `medium`, so a call that names no pair runs
  there, and it admits Sonnet and Opus at `low` and `medium` only, so a call that names Opus at
  `medium` for a piece needing judgment runs on it.
- **The `pr-reviewer`** forms every finding a review vets, so it admits Sonnet at `high` and Opus at
  `medium` or `high`, and it is pinned to Opus at `medium`.
- **`Explore` and a fork** are not judged by the tier gate: `Explore` is held to Haiku by the
  `prefer-haiku-explore` hook, and a fork runs on the dispatching session's model with the tool
  ignoring any override.

The same tiering applies to the tools an agent carries. A code piece goes to the
`planned-code-writer` for new code a plan designs, to the `code-fixer` for a fix, or to the
`code-mover` for a move, and never to the `worker`. Each declares the four tools a code piece uses
(`Read`, `Edit`, `Write` and `Bash`), where the `worker` keeps every tool apart from `Artifact` and
starts larger by the whole tool list. A subagent replays its starting context on every later call,
so a tool list the piece never uses is paid for again on each one.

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

A session that orchestrates several pull requests writes none of them itself. A change to one of
their branches goes to the `pr-writer`, launched with worktree isolation, one unit to a launch. One
writer works on a pull request at a time, because two writers on one branch would each push over the
other's head. A pull request's branch is changed through a `pr-writer` that the session owning the
pull request launches, and a writer's push starts the state check, as
[After a Push](./after-push.md) sets out.

The `agent-tier` hook refuses a call typed `general-purpose` or `claude`, or typed nothing, and
names `worker`. It also refuses a call whose pair its type does not admit, and the denial names the
pair to pass, since a hook cannot rewrite a call. The marker never admits a `general-purpose` call.
`AGENT_TIER_MODE` takes `deny`, the default, `warn` and `off`.

#### Raising a Worker Above Its Tier

A pair above the `worker`'s tiers is raised only when the developer asked for it, and the hook reads
that request from the developer's own words. Under the default policy, a `worker` call runs with no
prompt when the developer's latest typed message in the main session names the requested model as a
whole word, and its effort where that differs from the `worker` pin as `<effort> effort`
(`high effort`, `high-effort`), each in any case, because `high` and `low` are ordinary words and "a
high priority change" is no request for a tier. Text the developer did not type never counts: system
reminders, IDE tags, slash-command and shell wrappers, task notifications and tool results are
skipped. The hook does not verify who dispatched a subagent, so the check binds a session's own
calls and trusts a nested one. A developer who names the tier has already made the decision a
confirmation prompt would ask for, and the prompt would cost them a turn to repeat it.

A raise the latest message did not name is put to the developer when its prompt ends with
`# tier-raise-ok`, and denied when it does not. The marker therefore matters only for a raise the
developer asked for in words the hook cannot read, such as "a stronger writer", and the session
never adds it unasked.

`AGENT_TIER_RAISE_POLICY` takes `verify`, the default, which applies the check above, and `ask`,
which puts every marked raise to the developer whatever they typed. It acts only under
`AGENT_TIER_MODE=deny`.

## What Subagent Dispatch Does Not Govern

This rule governs a subagent dispatched to write. A subagent dispatched to search or read is
[Discovery](../discovery.md)'s; one a skill dispatches to review, whose task is reading the corpus,
is governed by that skill. What no subagent does, run a checker, is
[Verification Commands](./verification-commands.md).
