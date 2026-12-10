<!-- Rule-sync: 76b0b646f00c -->

# Code Review

This page sets what a review finding carries before anyone sees it: harm that is reachable, a rung
that follows the cost, an authority that sets how hard it may push, and, where refutation is asked
for, a verdict that survived an attempt to break it.

The four requirements bind every review path, not one tool. The interactive skill at
`.claude/skills/pr-reviewing/` is the most visible consumer, but an automated pass and a human
reading a diff are held to the same tests — which is why they live here rather than inside the
skill. A discipline that only applies when a particular command is invoked is a discipline with a
hole in it.

## How the Rule Is Cut

The rule is cut by who reads it. Four parts sit beside `.rule-library/workflow/code-review.md` in
`.rule-library/workflow/code-review/`. One is what every reader applies while it forms findings, and
the other three are sets of sections that reach the session that posts or answers and no reader:

- **`review-findings.md`**: the finding's shape, the severity ladder with its badges and floors, and
  the ladder's carve-outs, which every reader and the session that vets the findings apply
- **`review-submission.md`**: a draft's pending review, the named actions, the verdict a review
  submits with, a later review under a standing approval, and the selectable close
- **`re-review-rounds.md`**: the comments already left, the delta a round reviews, the developer's
  pending notes, another reviewer's finding, and who resolves a thread
- **`review-finding-answers.md`**: the test an answer to a finding runs, with feedback as evidence
  and never authority

This page argues every part, in the section that holds its subject, and that section carries the
part's named pin, so no page moves and every link and anchor into this page stays true. No part
holds a write: each governs an act no detector finds in a write's text, as the parent does. The
split keeps a reviewer agent's read to the sections it applies, since a reviewer who loads the
posting and round procedure spends context on text it never acts on.

`review-findings.md` reaches its readers by a different route from the other three parts. It selects
every path and is reviewed by Claude, as the parent is, so the review bundler places it in every
review corpus, first in each reader's chunks, and a slice or test reader reads it instead of the
whole parent. It attaches on no read, because a rule selecting every path would then load into every
session, so the session that vets the findings reads it by path.

## Which Review Path Applies

Two review paths exist, and they divide by **whether the work is on a pull request yet** — not by
whose work it is:

| The work is                                                      | Use                                                                |
| ---------------------------------------------------------------- | ------------------------------------------------------------------ |
| Not on a pull request — uncommitted, unpushed, or a branch alone | The built-in `/code-review`                                        |
| On a pull request, yours or another author's                     | The `pr-reviewing` skill at `.claude/skills/pr-reviewing/SKILL.md` |

The division is not arbitrary. A diff you are still writing gets `/code-review`, which spends its
effort on correctness, which is where reviewing your own unfinished work is weakest, and returns in
seconds because that is what a check inside an edit loop has to do. Nothing hands it the rule
corpus, deliberately. The built-in review runs as a forked subagent whose prompt is the expanded
command and nothing else, and its value is that the whole of that context goes to finding bugs. The
`pr-reviewing` skill calls it on every pull request for that reason, beside its own passes that hold
the corpus, and a rule selection appended to its prompt would spend the context the bug hunt needs
on conventions those passes already check.

A review of conventions on work not yet on a pull request therefore reads the selection itself, in
chunks: a `yarn rules:bundle` manifest over the changed files, one bundler call per chunk it lists,
and a check that the rule headings received match the manifest's total count, and a second read with
the `--focus` flag for the lenses. Where the manifest splits the rules between readers, the review
runs the chunks listed under every reader. That selection is every rule the bundler matches, the
write-only ones included (the commenting, style, testing and documentation rules a file read never
attaches), and the review lenses, the review-only rules under `.rule-library/review-focus/`, each
written about one subject.

### A Third-Party Review Skill Is Captured

A third-party review skill is not a third path. When Claude invokes a skill named plain `review`, or
one whose name pairs a pull request (`pr`, `pull-request`) with a review action (`review`, `audit`,
`critique`, `inspect`) as whole words, such as `pr-review`, `review-pr`, `pr-audit` or
`accessibility-pr-review`, or a developer types one, the `review-routing` hook opens a capture for
it, so the skill's findings fill the correctness part of one composed review and its posts do not
reach GitHub on their own. Outside a `pr-reviewing` review, either built-in (`/code-review` or
`/security-review`) opens a capture only where its arguments name a pull request. Inside one,
`/security-review` opens a capture whatever its arguments, and `/code-review` opens none.

The capture holds until the developer types a new prompt, and stays composable until it is
discarded. While it holds, the review-write gate refuses each review or review comment on the
captured pull request (every pull request, where the capture names none) that the review ledger has
not recorded. A report from a subagent or a message from another session does not end the hold,
because the skill's own posts can follow either one. A review the developer asks for in a new prompt
is their own request, per
[Outward Actions](./agent-behavior.md#a-review-the-developer-asks-for-directly), and goes through.

Requiring the pull request in the name is what keeps a skill that reviews something other than a
pull request, such as `accessibility-review`, out of the hook: `pr-reviewing` cannot do that work,
so refusing it would only lose it. The whole-word match also keeps a name that merely contains the
letters, such as `deploy-preview`, out. The allow-list `AllowedReviewSkills` declares in
`tooling/agents/src/skills/pr-reviewing/hooks/review-routing/hook.mts` keeps `pr-reviewing`, and a
`/code-review` run inside a `pr-reviewing` review, out of it, so the built-in review the skill runs
is never sent back to the skill that called it, and plain `review`, which the built-in answers to as
an alias, goes to `pr-reviewing` instead. A plugin prefix is part of a skill's name, so an
allow-list entry covers only the plugin it names, and `accessibility-pr-review` is routed until a
machine lists it in `REVIEW_ROUTING_ALLOW` in its `.claude/settings.local.json`, since no committed
file names a local skill. `REVIEW_ROUTING_MODE` defaults to `deny`, which refuses the Skill call or
blocks the typed command where no session can record the capture and tells the developer to run
`/pr-reviewing`, and `warn` lets it through with that reason as context.

### A Review Neither Path Runs Gets the Selection on Its Diff Read

A review neither path runs (a skill not named as a review, or a plain request to look over a pull
request) would otherwise be held to `CLAUDE.md` and whatever few rules attach on read, since no
skill name or command marks it as a review. What every such review does is read the pull request's
diff, so the `review-scope` hook fires on that read: a `gh pr diff`, or a `pull_request_read` at
`get_diff` or `get_files`, hands the agent that made it the bundler's selection, once per pull
request for each agent in a session. Keying it on the read rather than on a skill's name is what
reaches a skill named for something else, and a forked one, since the hook runs in whichever session
makes the call. A session with a `pr-reviewing` review open is the one the hook leaves alone: that
skill decides what loads by the checks the review runs, and a selection handed in on every diff read
would load the convention corpus into a review whose rules check is off. A pull request with an open
capture is left alone for the same reason: the captured skill's findings fill the correctness part
of one composed review, which holds the corpus through its own passes.

### A Pull Request Gets the Exhaustive Path

A pull request is a different object. It has a settled changed-file set to gate the corpus on, an
author to address, a review to draft, and comments that persist and are read later — so it gets the
exhaustive load, the authority ceiling (a finding resting on a convention that has not landed is
only a proposal), the refutation pass (an independent attempt to kill each correctness finding)
where it is asked for, and the posting discipline, whoever opened it. Running the lightweight path
on a pull request produces findings with no authority ceiling and no posting discipline; running the
heavyweight path on a diff you are mid-way through writing pays minutes of drafting for a check that
needed seconds.

Dividing the paths by author instead — your code against a colleague's — would conflate two
different things: your own work is on a pull request as often as anyone's, and a pull request you
opened is exactly where a thorough pass pays, because nobody else has looked at it yet.

### Authorship Decides Only What Follows the Review

Authorship decides only what happens after the review. `pr-reviewing` forms the findings the same
way for every pull request, then hands it to `pr-peer-reviewing`, which discusses them with the
developer and posts on their word, or to `pr-self-reviewing`, which posts them and answers them in
the same session. Both are on the routing hook's allow-list, so neither is sent back to the skill
that hands it the pull request.

The built-in path's own conventions angle covers `CLAUDE.md`-family files only (the user-level one,
the repo root, and any `CLAUDE.md` or `CLAUDE.local.md` in a directory above a changed file), and
beyond them it sees only the rules that attach as it reads files, never the skill. That is the
second reason this page is a rule rather than skill prose: a convention stated only inside a skill
is invisible to every path that does not invoke it.

### Self Mode on Another Author's Pull Request

Authorship outranks the words of the request. Self mode ends by fixing the findings and pushing to
the branch, so on another author's pull request the words "self review", or `--self`, never select
it: the review says whose pull request it is and runs in peer mode. The one route to self mode there
is a takeover the request names for that pull request, as `--takeover <n>` or as words that name it,
per [Outward Actions](./agent-behavior.md#outward-actions). A bare `--takeover` covers the single
target another author opened, and where more than one target is another author's, the session asks
which. A takeover is never carried from one pull request to another.

### Reviewing Your Own Pull Request

Self-review is a first-class case, not a degraded one. These things differ, and only these:

- **GitHub refuses to approve or request changes on your own pull request.** Both return 422; only a
  plain comment review is accepted. Say so when the action is named rather than discovering it at
  submission, and offer the comment review instead.
- **A draft of your own takes a named comment review.** The draft hold exists so an author is not
  asked to answer feedback on code they were about to change, and on your own pull request you are
  that author. A `comment` named on your own draft submits; nothing else about the hold changes.
  [A Draft Pull Request Gets No Submitted Review](#a-draft-pull-request-gets-no-submitted-review)
  carries the hold.
- **The preference ceiling lifts.** The suggestion-only posture exists because pressing an unlanded
  convention on a colleague claims an authority the repository has not established. Toward your own
  code there is no such claim to overreach — a preference finding is presented on the ordinary
  ladder of severity rungs, `blocking` down to `nit`, still labeled for what grounds it, so it can
  be acted on or dismissed knowingly. Diplomacy toward yourself costs information and buys nothing.
- **The findings post as one comment review by default.** A self-review's findings are worth more on
  the pull request than in a terminal: posted inline, they tell every other reviewer what the author
  already found and how each was answered, and the same session then fixes or declines each and
  replies on its thread. A self-review that kept its findings to itself left the next reviewer to
  find them again. `--no-comment` keeps the older output, a fix list with comments offered rather
  than assumed, for a pass the author wants to act on privately.
- **A self-review carries no proposal.** On the developer's own pull request the session and the
  author are on the same side, so a larger rethink goes to the developer as discussion rather than
  being posted to their own thread for them to answer, as
  [A Proposal Is Its Own Kind of Item](#a-proposal-is-its-own-kind-of-item) sets out.
- **In a self-review that addresses, the developer's own pending notes are feedback to address.** On
  another author's pull request a pending review is the developer's own review of the change; on
  their own it is a list of changes they marked for the session, so a self-review that addresses
  saves the notes, addresses each and discards the pending review without asking, as
  [The Developer's Pending Notes Are Feedback in Self Mode](#the-developers-pending-notes-are-feedback-in-self-mode)
  sets out. A self-review that does not address weaves the notes into the review instead, as
  [A Self-Review That Does Not Address Weaves the Notes In](#a-self-review-that-does-not-address-weaves-the-notes-in)
  sets out.
- **In a self-review that addresses, the fixing starts as each reader reports.** A slice reader
  reports in minutes, and the review posts only once every reader has, so a fix that waited for the
  post spent that gap idle. Each finding that survives the session's vetting goes at once to the
  pull request's one writer, which commits it.
- **The push still waits for the post.** The review's line anchors are computed at the pinned head,
  and a push before the post would move them. Every reader reads that head from git objects, so a
  commit made in the meantime changes nothing a reader sees.
- **A self-review posts every finding, the fixed ones included**, so another reviewer sees what the
  author found, and each fixed thread's reply names its commit.
- **None of this runs under `--no-address` or `--no-comment`, or on another author's pull request.**
  Under the first nothing is to be fixed and under the second nothing posts, and the third's branch
  is not the session's to change.

## An Emphasis Named Once Stands for the Session

An emphasis a requester adds to a review invocation — fact-check the prose, watch the effects, read
the types harder — applies to every review after it **in that session**, not only the one it was
raised on. Treating it as local to its invocation makes the requester re-specify it every time,
which is work they already did once, and the round they forget to repeat it is the round the
emphasis was added to catch. Open the report to the requester by naming which emphases are in force,
so a stale one can be retired by saying so rather than by going quiet.

The session is the honest boundary, and drawing it anywhere wider would be a promise with no
mechanism behind it. Nothing records the emphases a requester has named: no state file holds them,
and a review is not handed the history of the ones before it. A rule saying an emphasis carries into
next week describes something that will simply not happen, and will not announce that it did not —
which is the worst shape a rule can take, because the requester stops re-specifying on the strength
of it. An emphasis that genuinely should bind every review is not an emphasis at all; it is a rule,
and it earns a page.

The line naming the emphases in force opens the report to the requester and nothing else. A posted
review body still opens on what the author has to do, for the reason
[The Body Reports Findings, Not Process](#the-body-reports-findings-not-process) gives at length:
how a reviewer is configured is not something a pull request's author can act on.

A focus area is not an emphasis at all, and the two look alike from inside a review.
`.rule-library/review-focus/README.md` defines a focus area as a lens under `review-focus/` and
selected for a matching diff, which makes it a property of the diff rather than of the requester's
instruction. It is named in that review's considered table, the record of what the review checked at
the foot of its body, and it is not carried to the next one, even within a session; an emphasis is
carried and is never selected.

One recurring emphasis means something narrower than its name suggests, and it gets read wider than
it was meant. **Fact-check the prose** means the argument the document makes: whether the stated
justification holds and whether the constraint it names is real. Verify the reasoning, then the
facts underneath it. It does not mean reconciling every enumerable claim against the tree — a sweep
that counts files and re-checks paths is cheap to run and answers a question nobody asked, while a
justification that is false survives it untouched.

A claim about one protocol on one surface is not a review emphasis either, however often a review
raises it. That a GraphQL response is never `data` or `errors` is stated in
[api-surfaces](../code-quality/nestjs/api-surfaces.md), where it belongs: this page attaches to
every file in the repository, so stating it here would load it into the review of every shell script
and every markdown page to say something true of neither.

## A Finding Must Have Reachable Harm

<!-- Rule-sync: 3692489799e8 workflow/code-review/review-findings -->

Never raise a finding because the code pattern-matches a known smell. Separate the stated reason
from the mechanism, then test the mechanism against the code: what concrete input, state or timing
produces the wrong output? A hazard the code already closes — a pure function called with identical
arguments, a within-render snapshot, a validation layer upstream — is not a finding, or is raised
explicitly as style carrying no reachable harm.

```text
Disallowed: the smell is real and the harm is not. Four call sites derive the same value, which
looks like drift.
  "These four should share one derivation, or they will drift."

Correct: the mechanism is stated, tested, and the result reported honestly.
  "Four call sites derive the roster independently. Style only, no reachable harm: the derivation
   is pure and every caller reads one within-render snapshot, so they cannot disagree."
```

Take a nit asking four roster call sites to share one derivation, implemented without anyone
checking the mechanism. The claimed drift hazard is impossible (same pure function, same arguments,
one render snapshot), and acting on it trades away an isolation design that worked for a hazard
nobody tested. The honest answer to "what exactly is the harm" is "very little", and that answer has
to exist before the comment is written rather than after the author pushes back.

The asymmetry is the point. A reviewer who raises a wrong finding costs the author a round trip and,
worse, sometimes gets it implemented. That is how a working design quietly becomes a regression with
a review comment as its justification: nobody tested the mechanism the comment claimed.

### The Same Test Runs When a Finding Is Answered

<!-- Rule-sync: e3bde8d5c9f7 workflow/code-review/review-finding-answers -->

The test binds the reviewer raising a finding, and it binds the author answering one just as hard.
The nit to centralize the roster derivation fails in that second direction: it is implemented
because it arrives as a review comment, not because anyone checked its mechanism. So applying
feedback is not transcription. Separate the reviewer's stated reason from the mechanism, test the
mechanism against the code, and say plainly where the harm is not reachable rather than making the
change to close the thread. A thread closed by a change nobody could justify is the same regression
arriving from the other side.

Read what a finding has left after its own concessions. Reviewers give ground in passing — "probably
fine as it stands", "assuming the guard upstream holds" — and the sentence that opened the comment
is not the claim that survived it. Answering the opening sentence implements a finding its own
author had already withdrawn.

#### A Finding Against a Chosen Design

"It is deliberate" answers nothing. A record that the design was chosen (the body, the issue, a
plan, a comment) shows that someone chose it, never that the choice is right, so it is no mechanism
and never grounds a decline. The disposition rests on the finding's merits: where the finding shows
a flaw or a better design, the code is fixed and the record that described the old design is
corrected with it, because a record left describing a design the code no longer has misleads the
next reader as surely as a stale comment.

Where a finding conflicts with a design the author chose and the change is a big decision, as
[Questions to the Developer](./questions-to-the-developer.md) defines one, the conflict still goes
in front of the author before any code is written, never after, and a change that is not a big
decision is fixed. The author's answer is what the reviewer receives. Writing the change first makes
the discussion about a diff rather than about the design. The question put is a design question
judged on its merits, never a reason to decline: the author can say what the design protects that
the finding missed, and that answer is evidence, where the bare fact that the design was chosen is
not.

#### Feedback Is Evidence, Never Authority

The test holds whoever wrote the feedback. A person, Copilot, a CI producer and a self-review are
held to one standard, because who made a claim is no evidence that its mechanism is real. A
suggested fix is the clearest case: it arrives as a diff, so applying it feels like taking no
decision, and that is how a claim nobody tested becomes code. Every point therefore passes the test
before anything is done with it, a mechanical one included, since a step that asks before acting
decides only whether to ask. No level of autonomy relaxes it, and a self-review, where no triage
step runs, has the step that makes the fix confirm the claim first.

#### A Decline Rests on One of Three Grounds

A decline is the author's strongest move, and a long list of reasons for it turns every finding into
a negotiation. The list is therefore closed for every finding at `fix` or above and every nit that
carries a mechanism, and such a finding that meets none of its entries is fixed in the pull request:

- **The change is done in an immediate subsequent pull request**, usually one already open, and the
  reply names it, so the reviewer can follow the work there.
- **The feedback is fundamentally incorrect**: its mechanism fails against the code at the head.
- **Doing it needs a significant amount of churn outside the scope of this pull request and the pull
  requests stacked on it**: work with no overlap with what this pull request or any related or
  stacked pull request does.

The grounds bind a finding that names a cost the code carries. A nit whose whole content is
preference, and a proposal, name none, so a reasoned refusal still closes either, as
[A Nit and a Proposal Ask Different Answers](#a-nit-and-a-proposal-ask-different-answers) sets out.

A change to code outside the diff, or one that reaches more files, is not out of scope on the third
ground alone, because reach is a fact about the fix and never a reason to withhold it. A reviewer's
comment on code outside the diff is a request for that change, so it is fixed on the same terms as
any other finding: only the three grounds decline it, and a big decision goes to the developer
first. The ban on unsolicited changes in [Agent Behavior](./agent-behavior.md) and the
adjacent-finding question in [Defects in the Diff](./defects-in-the-diff.md) govern a defect the
session notices for itself, which nobody asked for, and never a change a reviewer asked for. A
deferral to a new issue is never a ground unless the first or the third holds.

A small present cost is never a ground either, because the size of a cost measured today is no
reason to withhold the fix, per
[A Small Present Cost Never Lowers a Rung](#a-small-present-cost-never-lowers-a-rung).

```text
Disallowed: the finding is right, and the decline rests on the cost being small today.
  Comment: "[🟠 fix] The list and the header each subscribe to the cart, so one subscription is
            duplicated."
  Reply:   "Declining: the header already re-renders on every change, so the second subscription
            costs nothing."

Correct: the finding is right and inside the diff, so it is fixed and the reply names the commit.
  Reply:   "Fixed in 4f2c1ab: the header reads the list's subscription, so there is one."
```

#### A Nit and a Proposal Ask Different Answers

A reasoned refusal answers a nit whose whole content is preference completely, because taste is the
author's to weigh. A nit that carries a mechanism is declined only on one of the three grounds
above, since its mechanism is a cost those grounds exist to weigh. A nit is still the lowest rung
and counts as a nit, while a proposal is the proposal item
[A Proposal Is Its Own Kind of Item](#a-proposal-is-its-own-kind-of-item) defines, so the two are
never read as one. A reasoned refusal, an acceptance or no action all answer a proposal, and none of
the three holds the pull request. A proposal carries no rung and no authority, so a thread that
waited on more than the author's choice would turn it into the requirement its badge says it is not.

### A Finding Is Grounded in the Code, Not in the Citation

A rule is why the reviewer knew to look. It is never why the author should change anything, and a
finding that collapses to "a rule says so" hands the author a filename and nothing about their own
code: they cannot act on it, weigh it or push back on it. So every finding states the effect the
code has, in this pull request and on this line, and the citation rides along at most as a pointer
to the longer argument. Deleting the citation is the test — what remains still says what goes wrong
and what it costs, or the finding was never checked against the code.

```text
Disallowed: the citation is the whole argument, so the author learns a filename and nothing about
their own code.
  "[🟠 fix] `code-quality/react/effects.md` requires deriving during render rather than
   syncing with an effect."

Correct: the mechanism and its cost, with the rule as a pointer.
  "[🟠 fix] `filtered` is state set from a `useEffect` on `rows`, so every roster change
   renders twice — once with the stale list, once with the new one. Deriving it during render
   removes the second pass and the window where the two disagree.
   (`code-quality/react/effects.md`)"
```

An external authority is cited the same way, because "React says not to" is the opening of a
sentence rather than its end: what React says it costs is the part the author can act on. The one
exception is a finding whose whole content is preference — a name someone would spell differently,
an ordering with no consequence. There the convention is the reason, and inventing a technical cost
for it is the worse error, so the finding says "house style, no consequence either way" in one line
and is a `nit` with authority `preference`.

### A Recorded Decision Never Shields a Design

A pull request body, a linked issue, a plan, a spec, an architecture decision record, a code comment
or an author's reply can each record that a design is deliberate. The record shows that the design
was chosen, never that it is right, so a review never drops, withholds, softens or lowers the rung
of a finding because of it. A record is the cheapest thing in a pull request to write, and a review
that defers to it has handed its verdict to whoever wrote the most confident sentence. The design is
judged on its merits instead. Where it has a flaw, or a better one exists, the finding is raised,
names the record, and says why the record does not answer it, so the author meets the argument
rather than a reviewer who silently disagreed with their body.

```text
Disallowed: the body records the choice, so the finding is dropped.
  "The body says the per-request retry budget is deliberate, so nothing to raise."

Correct: the design is judged on its merits, and the record is named and answered.
  "[🟠 fix] The retry budget resets on every request, so a client looping on a failing call never
   runs out of retries. The body calls the per-request budget deliberate, but it gives no reason a
   per-session budget would break, and no tracked work replaces it."
```

What the record does carry is whether the choice is temporary and what tracked work replaces it. The
finding says so, and says whether that work removes the problem, because an author weighing a fix
against a replacement already planned needs both facts. That reading never decides whether the
finding is presented and never sets its rung by itself: the cost of the flaw until the replacement
lands is the same cost. A choice called temporary with no tracked replacement is judged as
permanent, since nothing in the repository will ever retire it.

None of this lowers the bar. The finding still needs a mechanism or a concrete better design, and
the preference ceiling still applies: a record is no reason to drop a finding, and no reason to
raise one either.

## Refutation

Refutation is one independent attempt to kill a correctness finding (a claim that the code produces
wrong behavior). A refuter is a subagent that reads the file and its callers. The context that
formed a finding is the worst judge of whether it holds. It already believes the mechanism, so
re-reading its own reasoning confirms rather than tests, and the reachable-harm bar becomes
self-assessed at exactly the moment it needs a second opinion.

### No Refutation by Default

Refutation is off unless the invocation, or a reply once the findings are presented, asks for it.
Run on every correctness finding of every review, the pass is a large share of what a review costs,
against a benefit nobody has measured. So no refuter runs unasked, and `--refute` turns the pass on
for every correctness finding the review forms.

Without a refuter, a correctness finding keeps its rung, `blocking` included, and says plainly that
it was not refuted. Capping an unrefuted finding below `blocking` would make the rung report whether
a pass ran rather than what the defect costs, and none of the grounds a `blocking` finding rests on
needs a refuter: a concrete failing path the reviewer cites, the developer's request in the
invocation, or any other serious defect (a regression, a bug or a defect). What skipping the pass
gives up is its false-positive filter and the `latent` class, and the author, who reads every
`blocking` finding, is the one who flags one that turns out wrong.

### The Refutation Suggestion

The review still says where the pass would pay. Where findings would benefit, the report or the
close names each by the id the presentation gives it (`f1`, `f2` and on) without blocking anything,
in words such as "type `refute` if you want refutation for these items, or `refute` with the ids of
just some of them, such as `refute f2 f5`". The findings that benefit are those that would be
`blocking`, and in peer mode the correctness and performance findings at `fix` as well, since those
are what an author is asked to act on; a nit, a convention finding or a style finding is never
named. The note never blocks submission or posting, and it never starts a refuter on its own. A
reply to it does: `refute` refutes every finding the note named and `refute` with ids those findings
alone, which are then presented again with their verdicts while nothing else changes, because the
ids exist only once the findings are presented.

### Which Findings a Refuter Attempts

Every correctness finding the request reaches gets one attempt, with no cap: `--refute` reaches
every correctness finding, and a `refute` reply the findings it names. The request has already
weighed the pass's cost when it asks for it, so no count trims the pass and no ranking decides which
findings fall inside one.

Convention and preference findings skip refutation. Their grounding is a quoted rule rather than a
mechanism, and quoting the rule is the check; there is no failure path to construct.

### The Two Questions of a Refutation

The refutation asks two questions, in order. The first is whether the failure is **reachable**:
construct the concrete path some caller can take to produce it, or show that none exists. Default to
unreachable: a failure nobody can construct a path to is unreachable, not uncertain, and the second
question decides whether it is refuted or latent. Defaulting the other way turns the pass into a
rubber stamp, since "I could not disprove it" is the cheapest possible verdict.

The second applies when no path exists: what holds it that way? Name the invariant the code depends
on, where it lives, and what enforces it. The first question alone drops the class of defect a
reviewer is best placed to catch, code that works today by an accident of how its callers happen to
be written. Such code passes cleanly, then breaks later for someone who never read the file — not a
refutation, a deadline. The test is never "could this break someday", since everything could; it is
whether the person who breaks it will see any sign that they did.

### What Refutes a Finding

A finding is refuted only where an enforcer (a type, the compiler, a failing test, a lint rule or a
runtime check) holds the failure off, because only an enforcer shows the person who breaks the
invariant that they did. An invariant local to the code under review, or held inside the pull
request, never refutes a finding: nothing stops the next edit from breaking it, and the reviewer
looking at it now is not there for that edit. Correctness held by an invariant that nothing enforces
is **latent**.

```text
Refuted: an enforcer holds the failure off. The claim is that the list renders before `items`
loads and reads it as undefined, and the `items` prop is typed `Item[]` with no optional, so the
compiler rejects every caller that renders the list without it.

Not refuted: the invariant is held inside the pull request. The handler reads `order.total` before
its null check, and the one caller the pull request adds always passes an order. Nothing enforces
that, so the finding stands as latent.

Latent: the invariant is elsewhere, and nothing enforces it. The child runs an effect keyed on its
`onChange` prop, which settles only because the parent wraps `onChange` in `useCallback`. A parent
passing an inline arrow gives the child an effect that fires every render, and whoever writes that
arrow never opened the child.
```

The bare possibility of a future edit is never latent, because that is true of all code. A latent
finding names the invariant, the file it lives in, and the edit that would break it.

### What a Verdict Does to the Finding

What the refutation returns decides what the finding becomes:

| The refutation returns                                   | The finding becomes                                              |
| -------------------------------------------------------- | ---------------------------------------------------------------- |
| A reachable path to the failure                          | **confirmed**: presented on the ordinary ladder                  |
| No path, and an enforcer holds the failure off           | **refuted**: proposed for leaving out, posted unless confirmed   |
| No path, and only an invariant nothing enforces holds it | **latent**: presented as fragility, on the ordinary ladder       |
| The defect is real, the failure scenario is not          | **confirmed**, carrying the corrected scenario and rated from it |
| Undecided, with a concrete blocker named                 | **contested**: presented and labeled, on the ordinary ladder     |

The refutation decides whether a finding is proposed for leaving out, never its rung, and no verdict
caps the rung. Even a refuted finding is not dropped on the refuter's word: it goes to the developer
as [A Review Posts Every Finding It Formed](#a-review-posts-every-finding-it-formed) sets out, since
a refuter is one more reader that can be wrong, and the developer is the one who weighs its
enforcer. The refutation answers whether a claim is correct, and a claim nobody could decide, or
nobody tried to break, is no less severe for being unchecked: the cost if it is true is the same
cost. So a finding the pass does not refute, and one it never reached or was never asked to reach,
is rated as any other finding is, the floors included, and its rung has one source, the assessed
claim. Where the refutation finds the claim partly wrong, or correct with caveats, the finding's
body is revised to what the refutation established, its impact and likelihood are assessed again
against the revised claim, and its rung follows from them.

A latent finding is that case: the claim is correct, with the caveat that no caller reaches the
failure today. It is never presented as a bug, because nothing is broken: an author told "this is
broken" checks, finds it works, and discounts the next finding too. Its likelihood is assessed for a
failure that waits on the invariant breaking, with no cap on the rung that follows. It states what
the code depends on, who can break it without knowing, and what would make it enforce itself.

### Reporting a Refutation

Where a refuter ran, report the arithmetic when presenting: raised, confirmed, latent, refuted,
contested, unrefuted. A pass whose casualties are invisible cannot be calibrated, because nobody can
tell an effective filter from one that never fires. A pass that never refutes anything is not
working, and one that only ever refutes or confirms is asking the first question alone.

A finding nothing tried to break is **unrefuted**, never confirmed, and it says so. Where refutation
was asked for and ran in a weaker form, the report says so too: a review whose unrefuted findings
read like confirmed ones has spent the very trust the pass exists to earn.

## Severity Is Consequence; Authority Is Posture

A finding answers two questions, and a review is unreadable when one mark tries to carry both:

- **Severity** — what it costs if nobody fixes it. This sets the rung.
- **Authority** — what the finding rests on. This sets whether the finding is a requirement or a
  proposal, and it reserves exactly one rung.

Severity is decided by **consequence**: reachable harm, a measurable cost, maintenance the author
pays for repeatedly, or pure taste. It is never decided by how strongly the reviewer feels. A
finding with no likelihood and impact has no consequence to measure, so it takes its starting rung
from its authority, as [Feedback Classification](./feedback-classification.md) sets.

Authority then does two things and nothing else:

- **Repo-enforced** — it breaks `eslint.config.mjs`, the committed `CLAUDE.md`, a rule landed on
  `main` under `.claude/rules/` or `docs/wiki/practices/`, a review lens landed on `main` under
  `.rule-library/review-focus/`, typecheck or tests. It may be stated as a requirement, and it and a
  requested finding are the only kinds that may be **blocking**.
- **Requested**: the developer asked for it in the review's invocation, as a `--look-at` focus such
  as "focus on architecture and make it blocking if there are flaws", whatever rule backs it or
  none. It counts toward the review's verdict as a repo-enforced finding does, and may be
  **blocking**.
- **Preference-only** — its sole citation is a convention that has not landed on `main`, a local
  rule file, or a `CLAUDE.local.md`. It is worded as an explicit proposal and is never blocking. It
  keeps its rung for display and never counts toward the review's verdict.

A requested finding is its own authority because the invocation is one. The developer who names a
focus and asks for flaws in it to block has decided, for this review, what the author must answer,
and that decision binds the review whether or not a landed rule says the same. Without the third
kind, a finding the developer asked for and no landed rule backs would read as preference and never
count, which is the opposite of what was asked. Questions are gated the same way as findings: an
item requests changes only when it is rated `fix` or above and its authority is repo-enforced or
requested, and a preference-only question, like a preference-only finding, keeps its rung for
display and never counts toward the verdict.

The test is the finding's **authority**, not its subject. A convention can exist as a rule file in
one checkout while binding nobody else — which is exactly the state of anything mid-port on a
staging branch — and it counts as repo-enforced only once its rule has landed on `main`.
[Rule Precedence](./rule-precedence.md) orders committed rules above local ones; this page says what
that ordering does to a review comment.

A local rule reaches a review exactly as a committed one does, and a finding resting on one says so.
It is labelled `local rule (uncommitted)` and names the rule by its title, quoting the text it
applies, never by its path: the author cannot open a file that exists on one machine, so a path is a
dead link, while the quoted text lets them weigh the point on its merits. The rule bundler marks
each local rule it hands a review, so the reviewer never has to guess which rules bind only this
machine.

**A review lens is an authority, and in a review it outranks a general rule.** A general rule is
written for an author, about every file its globs reach, and a review applies it as one of many. A
lens is written for the review itself, about one subject, and says what to enumerate and what to
hold each item to. A finding it produces therefore needs no rule behind it, and where a lens and a
general rule disagree about what a review raises or how it rates it, the lens decides: it is the
more specific instruction, and it was written for exactly the reader applying it.

```text
Disallowed: a finding the lens asks for, hedged because no rule page states it.
  "[🔵 nit] Consider one `payment` value here. A proposal only: no rule requires it."

Correct: the lens is the authority, so the finding is a requirement at the rung its cost earns.
  "[🟠 fix] `paidAt` and `paymentMethod` are null together and typed apart, so every reader
   checks both for one fact and `{ paidAt: null, paymentMethod: 'card' }` type-checks. Declare them
   as one `payment: Payment | null`. (`review-focus/typescript.md`)"
```

**Nothing lands below `nit`.** A finding that improves readability, gains performance however
slightly, makes the code more robust, or makes it more consistent is **at least a nit**. A violation
of a committed rule is at least a `fix`, as [Feedback Classification](./feedback-classification.md)
sets, and a measurable performance cost is at least a `fix`, per
[The Always-Fix Floors](#the-always-fix-floors), so "at least a nit" is the bottom of the ladder for
a slight gain, never the rung for a cost that can be measured. Three further cases follow:

- **Pure preference**: a finding whose whole content is preference is a `nit` with authority
  `preference`.
- **No clear improvement**: an alternative that is not clearly better than the code is not raised at
  all, because a finding with no quality difference spends the author's round trip on nothing.
- **No action asked**: an observation that asks for no action is a `note`, which sits outside the
  ladder and carries no badge, because a badge prices a cost and a note has none.

```text
Disallowed: a preference stated as a requirement, which reads to the author as a standard they
broke.
  "Module-scope constants must be PascalCase."

Correct: the rung follows the cost, the wording follows the authority.
  "[🟠 fix] This ships 34 KB of animation library in the landing route's first chunk, for a
   modal nobody has opened. Not a blocker, and the rule behind it has not landed on `main`, so it
   is a proposal rather than a standard you broke and does not count toward the verdict."
```

A reviewer who cites unlanded conventions as standards teaches authors that the standards are
whatever the reviewer read most recently, and the next genuine blocking finding gets the same
discount. Wording the finding as a proposal at the rung its cost earns avoids that without
flattening it: the finding keeps its rung for display, and because its authority is `preference` it
never counts toward the review's verdict.

The asymmetry to keep hold of is that the author cannot act on authority. "This rule has not landed
on `main`" tells them nothing about whether to change the code; it tells them only how hard they may
push back. What they need from the badge is the cost. Answering the wrong one of the two questions
in the mark, and burying the other in prose, is how a review that requests changes ends up badging
eight of its ten findings `nit`.

### A Small Present Cost Never Lowers a Rung

Software is built the right way the first time, however mild the improvement or the performance
difference, so a finding is judged on whether the code is correct and never only on the outcome it
produces today. A cost measured today is a point in time, and nothing says it stays that size later.

A finding is therefore never rated lower, softened, recast as optional or left out because its
present cost is cheap, its reach is narrow today, no path reaches it yet, or the cost is paid
anyway. An example of the last is "the items already re-render, so the duplicate subscription costs
nothing". A refuter's or a reader's note that the cost is small is reported beside the finding as a
fact and never moves its rung, and the correct form is still asked for.

## A Proposal Is Its Own Kind of Item

A proposal is a kind of item beside a finding, a question and a `note`. It suggests doing something
a different way, and it is usually a larger change or a rethink that reaches code the diff did not
touch, explained with code examples. It is a different thing from a preference-only finding: that
finding rates a problem in the diff and words itself as a proposal, while the proposal item offers
another design and claims no problem at all.

Who asks for a proposal, and on whose pull request, decides whether one exists. A rethink that
reaches past the diff is a claim about the author's design rather than their change, and a review
posting such claims unasked would bury its findings under redesigns nobody wanted. Four conditions
follow from that:

- **Only on the developer's request**: a proposal is written only where the developer asks for one,
  in words that frame an item as a proposal or by asking for a suggested change that reaches well
  outside the diff to be put that way. No review agent, lens or triager emits one, and the severity
  ladder never yields one.
- **Only on a peer review**: a self-review carries none, because on the developer's own pull request
  the session and the author are on the same side, so a larger rethink goes to the developer as
  discussion rather than being posted to their own thread for them to answer.
- **Held on a draft like any other item**: a proposal on another author's draft sits in the pending
  review with the rest of that review's comments and posts when the review is submitted, since the
  draft hold is about when a review reaches its author and never about what kind of item it holds.
- **A rethink noticed unasked is a candidate**: on a peer review the session presents it to the
  developer in the review's discussion, saying what it would change and roughly how far it reaches,
  and posts it only on the developer's word.

A posted proposal has the following shape:

- **No rung and no authority**: it is never rated, never counts toward the verdict and never holds
  the pull request, and the author may take it, decline it with a reason, or leave it
- **Inline at its starting line**: it is published at the line it starts from where that line is in
  the diff, and opens with `[⚪ proposal]`
- **Code at each place**: it shows what is there and what would replace it, by the snippet
  requirements of [How a Review Reads](#how-a-review-reads), and because it usually spans more than
  one place, it shows each place it would change, with unchanged code elided

```text
Disallowed: a rethink the review noticed on its own, posted as a proposal nobody asked for.
  "[⚪ proposal] The three loaders read more directly behind one cached client: <snippets>"

Correct: the rethink is put to the developer as a candidate, and nothing is posted.
  "Proposal candidate: the three loaders would read more directly behind one cached client. It
   would change the two loaders in this diff and the one in the orders module beside them. Say
   the word and it is posted as a proposal."
```

## The Always-Fix Floors

Five findings are at least `fix` and never a `nit`, whatever the band, the severity request or the
likelihood that applied before the floor:

- **A measurable performance cost**
- **A type assertion on an untrusted value**, detailed in the next section
- **Unchecked branching over a finite type**, detailed in the next section
- **An error swallowed**
- **A statement made untrue in documentation**

A floor raises a rung and never lowers one. Each names a cost that does not shrink with the
likelihood the reviewer assigns it: a measured slowdown, a check withdrawn, a failure hidden, or a
statement a reader will trust and be misled by.

## Two Defects a Reviewer Is the Only Checker For

Two patterns escape the preference-only ceiling even when their citation is a convention still in
flight, because their grounding is correctness rather than convention:

- **Type assertions on untrusted values** — `as T` where a runtime `typeof` or schema guard belongs:
  cookie parses, API responses, caught errors. "Safe today" through a downstream rejection is a
  property of the call site, not of the value. **Never a nit.** What the finding costs is the check
  the assertion withdraws, and that does not shrink because the code beside it happens to compensate
  — so a coercion on an untrusted value starts at `fix` and rises with what it can let through.
  Rating one down because the guard next to it currently works is severity read off likelihood
  rather than off consequence.
- **Exhaustiveness over finite types** — a conditional branching on a literal union, an enum, an
  `enumeratedLiterals` member type or a discriminant that the compiler cannot verify: a negated
  check letting unlisted members fall into a live branch, an `if`/`else if` chain with no
  compiler-checked terminus, a `default` returning a real value, a `Partial<Record<...>>` lookup.

Both share one shape — the defect is invisible at the site that causes it and surfaces somewhere
else later, so a reviewer is the only checker that will ever see it. Neighboring code using the same
unverified pattern is not a defense: identical precedent elsewhere is what makes the next added
member fail silently in several places at once. Say what that added member would do — render
nothing, drop a record, allow an allocation — so the finding carries its consequence.

No further pattern joins these two without the same shape of reachable harm. The list is short on
purpose: every addition widens the set of things a reviewer may press on authority the repo has not
actually established.

## A Lens Is Applied by Filling a Table

A review lens, whether a focus area the diff selected or a sweep the review procedure names, is
applied by building its inventory from the diff and ruling on every row: one row per item the lens
covers, such as an added component, an added `useState`, an added dependency edge, an added
declaration or a changed doc block. Every row is filled before a finding is written from it. A lens
that states its own table uses that one; a lens that states none takes one row per site its body
tells the reviewer to look at, with the verdict beside it.

The table is what separates a lens that was applied from a lens that was loaded. A reviewer holds
its rules and lenses in one context, and a lens kept in mind while reading fires only where the code
matches a loud pattern: an effect that sets state, an assertion on a parsed value. The quiet defects
have no such pattern. A props interface that extends nothing, a value derived one level too high and
a flag nothing clears each look like ordinary code, and they are found only by a row that has to be
filled in for the component, the value or the flag. A reviewer asked afterwards whether the lens ran
answers yes in both cases, which is why the mark is tied to the table and not to the reviewer's
recollection.

```text
Correct: the lens's rows exist, so its mark reports what was looked at.
  | Component design | ✅ 2 components, 3 findings |

Disallowed: the mark stands for lenses whose inventories were never built, sharing one row.
  | Hooks, derived state, refs | ✅ |
```

A lens with no table built is recorded `❌ not run` in the body's closing table, never `✅`, and its
row never shares a line with another lens's. A shared row is how three lenses that were never run
come to read as three that passed.

## An Addition Is Questioned Before Its Wiring

For each thing the diff **adds** — a dependency, a helper, a prop, a parameter, a type, a state
variable — settle whether it should exist before checking whether it is wired correctly. The order
matters because a wiring defect is the louder of the two: it has a failing input, so it is found
first, and a finding that repairs it makes the addition permanent without anyone having decided it
belonged. A defect found in something that should not be there is reported as the removal, with the
defect as the reason it matters.

```text
Disallowed: the repair makes an addition nobody questioned permanent.
  "[🔴 blocking] The image never copies the new workspace dependency, so the service fails at boot.
   Add it to the Dockerfile."

Correct: the addition is the finding, and the defect is why it matters.
  "[🔴 blocking] The service takes a workspace dependency for one constant its caller already
   holds. Pass the value in and drop the dependency: as written, the image never copies it, so the
   service fails at boot."
```

## A Finding That Looks Wide Names the Piecemeal Path

A finding whose fix looks like it touches many flows outside the pull request is never posted as
"too wide to do here". Almost every wide change has a piecemeal path: the new shape lands beside the
old one, an adapter or a per-flow opt-in carries the flows the pull request owns, and the other
flows keep the old code until a later migration moves them. The reviewer looks for that path by the
strict test in [Questions to the Developer](./questions-to-the-developer.md), and the comment names
it with an example, because an author told only that the fix is wide has nothing to act on, and a
finding that gives up on width is the one an author declines. The finding keeps its rung, since a
wide fix is a reason to say how, never a reason to lower it.

```text
Disallowed: the finding is right, and the comment gives up because the fix looks wide.
  "[🟠 fix] Every list screen builds its own pagination state, so a fix means touching all of them,
   and that is out of scope here."

Correct: the comment names the path that confines the fix to the screens in the diff.
  "[🟠 fix] The two screens in this diff each build their own pagination state. Add a shared
   `usePagination` hook and use it in these two; the other list screens keep their local state
   until a later migration moves them, so nothing outside this pull request changes."
```

## A Review Posts Every Finding It Formed

A review posts every finding it formed, whatever its rung, by default. A finding that passed the bar
for forming has already been judged worth the author's attention, and every later filter (a severity
floor, a vetting drop, a duplicate, a refutation, a comment cap, nits held back under a standing
approval, a judgment that it is noise) is a second judgment made by the same pipeline with less
context than the developer has. Each of those filters is right sometimes, and none of them is right
often enough to run unseen.

So leaving a finding out is the developer's decision, asked before anything posts. The session shows
each finding it proposes to leave out with its `file:line`, its badge and the comment text, or a
one-line claim where the text is long, and says why. The developer's answer for each finding decides
it, and an answer that names no finding, or no answer at all, leaves the finding in. Where nobody
can be asked, the finding posts flagged. The default runs toward posting because the two mistakes
cost differently: a finding posted in error costs the author a reply, while a finding dropped in
error costs the defect it named, and nobody learns it was ever seen.

Between posting a doubted finding as it is and leaving it out sits a third answer: posting it
flagged. A flagged item carries a `**Questionable:**` line under its badge saying why the review
doubts it, so the author reads the doubt with the claim and weighs both, where a silent post would
present the claim as settled and a leave-out would hide it. The leave-out question therefore offers
leave it out, post it as it is, or post it flagged for each finding, and an answer to post
everything and flag the questionable ones flags every finding on the list. Flagging is never leaving
out, since the finding still reaches the author, so it needs the developer's word only as that
answer, or, where nobody can be asked, it is the default that keeps both the finding and the doubt.

```text
Disallowed: the findings are left out on the session's own judgment, and counted after the post.
  "Posted 3 findings: 1 blocking, 2 fix. 6 further convention nits were formed and not posted."

Correct: the leave-outs are put to the developer before the post, each shown whole.
  "Before posting: I propose leaving out these 2, as duplicates of Copilot's comments. Say which
   to leave out, which to post as they are and which to post flagged; anything you do not name
   posts as it is.
   - `orders.ts:42` [🔵 nit] `total` restates `sum(lines)`; read it from the helper.
   - `orders.ts:88` [🔵 nit] The cast to `Order` hides a missing `status`; narrow it instead."
```

A count after the post is never the way to leave a finding out. "6 further nits were formed" tells
the developer something happened and gives them nothing to overrule, since the findings are already
gone by the time they read it. The reply that posts instead names each finding the developer
confirmed leaving out, and each that posted flagged, by `file:line` and claim, so the record of what
was seen survives the decision.

Two moves look like leaving a finding out and are not. Folding duplicates into one item that keeps
every point and every source loses nothing the author would read, and a reply on an existing thread
in place of a new comment puts the same point where the conversation about it already is. Neither is
asked.

The bar for forming a finding does not move. A later round still raises a `nit` only where its cost
is concrete, per
[A Re-Review Round Reviews the Delta and Scores the Last One](#a-re-review-round-reviews-the-delta-and-scores-the-last-one),
and an earlier finding scored applied is not raised again. This section governs what happens to a
finding once it exists, never whether it exists.

### A Convention Finding Is Never Held Back as Noise

A violation of a landed rule on a line the change added is a finding, rated as
[Feedback Classification](./feedback-classification.md) sets. Deciding that a review has enough
findings and dropping the rest is a severity floor nobody asked for, and it is the convention
findings that get dropped, because each one alone looks small beside a correctness finding. The
author then learns the rule from the next reviewer, or from nobody. So a convention finding judged
to be noise is put to the developer like any other leave-out, and posts unless they confirm leaving
it out.

## A Framework Finding Rests on the Installed Version's Documentation

The frameworks here are recent enough that a reviewer's instinct about them is stale, and a stale
instinct is wrong in both directions: it flags the modern pattern as unfamiliar and waves the legacy
one through as normal. So a finding that calls a framework API or pattern right or wrong is checked
against the official documentation for the installed version first, and cites it.

Which documentation is not a judgment call either. `docs/wiki/reference/external-sources.md` names
one authority per domain, the version in play and where that version is read from, and a review
reads it rather than recalling a URL. The ledger matters most where a review would otherwise be
blind: a diff in the api has authorities too, its framework and its ORM, and a review that checks
only the frontend rows finds none and cites nothing.

The direction to favor is the one the frameworks themselves favor:

- **Data in loaders and actions**: a `useEffect` with a `fetch` and a loading state in a route
  component is the signal for a loader, and a mutation wired through a raw handler the signal for an
  action, a `Form` or a `useFetcher`
- **React 19 patterns over their predecessors**: actions with `useActionState` and `useOptimistic`
  for form flows, `use` where it fits, `ref` as a prop over `forwardRef`, and no `useMemo`,
  `useCallback` or `memo` added by reflex
- **Progressive enhancement**: a form that works before hydration beats an `onClick`-only flow, and
  state that describes navigation belongs in the URL rather than a provider

Migration cost still counts. A legacy pattern consistent with the surrounding file is a nit, not a
defect, and the modern one is proposed with that cost weighed, because a review that demands one
file move to the new pattern alone leaves the module inconsistent for no gain.

## How a Review Reads

A review has one voice, and it is not a setting. A review is written to a colleague: friendly,
direct, and specific about the code.

- **Friendly.** The author is a teammate whose work you are reading, not a defendant. Nothing
  dismissive, nothing sarcastic, nothing implying they should have known better. Where the intent of
  a piece of code is unclear, ask what it is for rather than asserting it is wrong — the answer is
  often a constraint the diff does not show.
- **Firm where firmness is earned.** Three things are stated plainly rather than softened into
  suggestions: a rule landed on `main`, the official documentation for the installed version of a
  dependency, and a failure traced to a concrete input. Everything else is a proposal and reads like
  one. Firmness attaches to the claim and never to the person.
- **Direct.** Short active sentences — the fact, then what it costs. No filler ("just", "simply"),
  no hedging stacks, and no preamble agreeing the code is otherwise fine before arriving at the
  point.
- **No AI tells.** Generic praise, robotic transitions ("Additionally,", "Overall,", "That said,")
  and manufactured politeness are cut. A comment that opens by thanking the author for their
  contribution has spent its first line saying nothing.
- **No throat-clearing opener.** A comment starts on its claim. The recurring offenders are formulas
  announcing that a point is about to be made — "Worth calling out:", "Worth noting:", "Worth
  naming:", "It's worth mentioning", "One thing to flag:", "A quick note:" — and they are banned as
  a class rather than one at a time, because the next one will be a phrase no list contains. The
  test is mechanical: **delete the first clause and see whether anything was lost.** Where the
  comment still says the same thing, the clause was throat-clearing.

  ```text
  Disallowed: five words announcing that a sentence is coming.
    "Worth calling out: annotating `ReactElement` is what makes this switch exhaustive."

  Correct: the same sentence, starting where it means to.
    "Annotating `ReactElement` is what makes this switch exhaustive."
  ```

  A review body is held to the same test: one opening on "This is careful work" or "Overall this
  looks good" says the specific thing instead, or goes straight to the findings.

The voice is fixed rather than offered as a setting because every dial on it is a dial on the
findings. A "blunt" mode does not sharpen judgement, it removes the sentences that made a finding
actionable; a "gentle" one does not spare the author, it hedges a verified failure into something
they can reasonably ignore. What a reviewer actually controls is which findings survive and what
each one costs, and the refutation and severity sections already govern both.

Every finding shows the code: the exact snippet that is wrong, and the exact snippet that replaces
it. Prose describing a fix makes the author reconstruct it and guess at the parts the sentence left
out.

```text
Disallowed: the fix exists only as a description, so the author has to derive its shape.
  "[🔵 nit] Prefer `in` narrowing here instead of asserting the value into a record type."

Correct: both halves are on screen, so applying the change is a comparison rather than an exercise.
  "[🔵 nit] The assertion is only there so the destructure compiles:
     const { kind } = value as Record<string, unknown>;
   `in` narrows natively, so it comes out:
     'kind' in value && value.kind === 'subjectSpeechDetected'"
```

A snippet earns its space by showing the shape of the fix, and a pasted function hides that shape
among lines that did not change. Four requirements keep a snippet to the point:

- **Both halves where the change matters**: every finding at `fix` or above, and every proposal,
  shows what is there and what replaces it. A `nit` whose fix is one token may show the replacement
  alone, since the token names what it replaces.
- **Only the lines the finding turns on**: unchanged code between or around them that does not bear
  on the point is elided with a placeholder comment in the file's own language, `/* ... */` in
  TypeScript and JavaScript and `# ...` in Python or shell. It is never pasted and never silently
  dropped, so the reader can see that something sits there and that the two regions are apart.
- **A descriptive placeholder name for what the reviewer cannot know**: a name the author will
  choose, or a constant's value, is never an invented concrete value presented as real, because an
  author who copies the snippet would copy the invention too.
- **An exact replacement wherever it is shown**: a placeholder stands for unchanged code, never for
  the part of the fix the reviewer could not work out. A finding whose replacement is mostly
  placeholder is a description rather than a snippet, and is rewritten until the changed lines are
  real code.

```text
Disallowed: the whole function pasted to change two lines, or a change named with no code at all.
  "[🟠 fix] The retry swallows the error. Here is `loadOrders` with the fix: <forty lines>"
  "[🟠 fix] Restructure this so the retry does not swallow the error."

Correct: the two changed regions, with the unchanged code between them elided.
  "[🟠 fix] The last attempt falls through to an empty list, so an outage reads as no orders:
     for (/* ... */) {
       try {
         /* ... */
       } catch {
         /* ... */
       }
     }
     return [];
   Keep the last error and throw it once the attempts run out:
     let lastError: unknown;
     for (/* ... */) {
       try {
         /* ... */
       } catch (error) {
         lastError = error;
       }
     }
     throw lastError;"
```

An author applies a replacement snippet by copying it, so a snippet that breaks a rule lands the
violation through the review meant to catch it. A replacement, in a finding or a proposal, is
therefore held to the same rule corpus the diff is reviewed against:

- **No new violation**: the snippet never introduces a violation of a landed rule, the
  exhaustiveness rule (`.rule-library/code-quality/typescript/exhaustiveness.md`) included. A switch
  rewritten as a loop over cases still ends on the `never` default that rule requires.
- **Nothing dropped beside the defect**: the snippet keeps every check, guard and narrowing of the
  code it replaces that the finding does not name as the defect, since a reader comparing the two
  halves takes every difference as part of the fix.
- **Traced by reading**: the snippet is checked against the declarations it uses, as the finding is,
  and the review still runs no checker.
- **Words where no snippet holds**: where the reviewer cannot write a replacement that holds to the
  corpus, the finding describes the change in words, carries no replacement snippet, and says why.

Comments stay short. Three sentences is the ceiling for `nit`, four for `fix`; only `blocking` runs
longer, and only when the failure path takes that many sentences to state. Code blocks and snippets
are not sentences and do not count, because showing the fix always earns its space. Nothing else
buys length: not a restated rule, not a second example, not a paragraph on why the convention
exists. The author reads a comment to decide what to do, everything past that decision is cost, and
a comment arguing at essay length reads as a reviewer defending a position rather than reporting
one.

### What No Review Compresses Away

Brevity has a floor, and four things sit under it however short a review runs:

- **Negations**: `not`, `never`, `no`, `only` and `except` stay intact, because shortening "does not
  throw" to "throws" inverts the finding, which costs far more than the word saved
- **Numbers and units**, exactly as measured: `34 KB` never becomes "large"
- **Identifiers**: file paths, line numbers, symbol names, rule names, error strings and badges,
  never abbreviated, truncated or paraphrased
- **The counts**: the options in force, the findings the developer confirmed leaving out, the
  refutation arithmetic where a refuter ran, and the comments-inspected count, without which a
  filtered pass reads as a clean one

Two compressions look like savings and are not: prose abbreviations (`cfg`, `impl`, `req`, `fn`) and
arrows standing in for words (`X → Y`). Each saves the writer characters and costs every reader the
decoding.

## Never Nit Formatting a Formatter Fixes

Indentation, spacing, brace placement and every layout decision Prettier rewrites are the
formatter's job. A review comment about one buys nothing — the formatter will win the argument on
the next commit either way, so the comment is spent on a disagreement that resolves itself. A diff
that arrives unformatted fails the formatting check, which the author sees on the pull request
without the review's help, so it earns no comment at all — the reasoning is under
[What Never Decides the Verdict](#what-never-decides-the-verdict).

Line length is the exception, and only where no formatter reaches it. Calling every line-length
question the formatter's job would be wrong in the direction that matters, because for strings and
comments the formatter is not coming. Prettier reflows code to `printWidth` but breaks neither a
string literal nor a comment — `docs/wiki/practices/code-quality/style/strings.md` and
`docs/wiki/practices/code-quality/style/commenting/comments.md` both state it outright, and both
require the wrap as a manual edit made while writing. So an over-long string or comment is a
`@stylistic/max-len` violation that no tool will ever fix. The reviewer is not choosing to argue
about whitespace there; they are the last checker before a violation lands, which is the same
position
[Two Defects a Reviewer Is the Only Checker For](#two-defects-a-reviewer-is-the-only-checker-for)
puts them in.

What keeps the line-length exception from becoming a license to sweep is scope, not silence. Raise
it only where **the change under review is what put the line over** — a line the diff adds, or one
it lengthened past the limit. A line that was already long and merely moved is not in scope, and
reading the rest of the file for more of them is the side-effect work every convention in this
repository forbids. That is the same boundary
`docs/wiki/practices/code-quality/guardrails/eslint.md` draws around a grandfathered rule: new and
modified code satisfies it as though it were an error, a violation on code already being touched is
fixed as part of that change, and violations elsewhere stay reported rather than swept. A review
that applies the rule to the diff and not to the file is applying it exactly as the author was
supposed to.

Comment **usage and formality** stay in scope: a body comment whose explanation should be an
extracted, named declaration; a comment narrating what the next line obviously does; a comment
recording history or carrying a TODO marker; JSDoc absent where an API warrants it or malformed
where it exists; a chatty tone where a formal description belongs; and a comment or a block the
change made untrue — a description the diff's own edit to the code beneath it no longer matches,
which `docs/wiki/practices/code-quality/style/commenting/comments.md`, for a comment, and
`docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, for a block, hold to be a
defect the change introduced.

The line: whether a comment exists, what it says, how it says it, and whether it is still true are
always substance; where its characters wrap is substance only when this change is what pushed them
past the limit.

### A Comment in a Node File Is Flagged, Never Blocked

`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md` bans an inline comment
in a TypeScript or JavaScript file outside three exemptions — a pragma directive, a type coercion's
safety, and a test case's context. That prohibition is categorical about code written into this
repository. Toward a pull request author it is not.

Flag every comment that falls outside the three, and **carry the extraction in the flag**: the named
declaration the explanation would move onto and the doc it would become, so the author reads an
alternative rather than a prohibition. Then leave it there. A comment is never merge-blocking on
this ground, a review never requests changes over one, and a diff carrying several is placed like
any repeated finding, per
[A Nit Repeated at Three or More Places May Be Listed Once](#a-nit-repeated-at-three-or-more-places-may-be-listed-once):
an inline comment at each of up to two, or at three or more one finding listing every place, with an
inline comment at one or two of them.

Flagging without blocking is not the preference ceiling — the rule is landed, so a finding citing it
is repo-enforced by the definition in
[Severity Is Consequence; Authority Is Posture](#severity-is-consequence-authority-is-posture) — and
it is not an exception to the ladder either. It is an exemption on its own terms: **a style rule
whose remedy the reviewer supplies with the finding is proposal-shaped by design.** The finding
already carries the alternative in full, so the author has everything needed to take it, and stating
it as a requirement would add force without adding information. What makes the rule absolute is that
it governs the writer's own output; toward an author's diff, the extraction offered is the whole of
the finding.

## Never Flag a Deviation From a Journal Entry

An entry under `docs/engineering-journal/` — a plan above all, and equally a spec or an ADR — is
written at the **start** of the work it describes. That is the entire difference between it and a
wiki page: a plan is the guide someone wrote before they began, and reading it afterward tells you
what was intended, not what exists. Code that diverges from its plan is therefore the ordinary
outcome of building the thing, and it is never a finding — against the code, or against the entry.

Every shape the observation takes is out of scope:

- The code does something the plan said it would not, or omits something the plan said it would do.
- A plan's prose describes behavior the shipped code does not have.
- A plan's code sample no longer matches the implementation it planned.
- A follow-up the plan named was filed differently, or not at all.

The tempting resolution — ask the author to update the plan — is the one that has to be refused most
explicitly, because it looks like tidying and is not.
[Design Document Edits](../documentation/design-documents/document-edits.md) never revises an entry
to match what happened afterwards, so the request asks an author to break a landed rule to satisfy a
review comment. And the cost does not stop at the one entry: accept it once and every deviation on
every plan becomes a synchronization obligation, on artifacts written weeks or years ago, by people
who have moved on, describing intentions that were superseded on purpose. That is precisely the
maintenance burden the zone was split off to avoid.

One part of a plan is kept current: its Done When checklist and its status lines.
`docs/wiki/practices/documentation/design-documents/plan-content.md` has each pull request tick the
items it completes and correct the status lines it made false, so the obligation falls on the pull
request that did the work rather than on every deviation, and a reviewer may ask for a tick, the
split of an item that landed in part or a corrected status line that pull request owes. Nothing else
in the entry is asked for.

Nothing is lost by leaving the plan wrong. A fact that matters going forward belongs in the zone
that is kept in step with the code, and putting it there is the whole mechanism:

```text
Correct: the living page, edited whenever the code changes.
  docs/wiki/reference/

Disallowed: an artifact finished the day it was written.
  docs/engineering-journal/plans/
```

So where a finding exists at all, it is that the **reference page** does not document the behavior —
never that a plan disagrees with it. That reframing is usually the more valuable comment anyway: a
plan contradicting the code costs a reader who was never supposed to trust it, while a reference
page missing the behavior costs every reader who was.

The corollary is that a plan carries no obligation to be preserved either. Anything in one that is
still worth knowing has, by this rule, already been promoted into `docs/wiki/reference/`; what is
left is a record of intent whose value expires. Clearing the directory periodically is a reasonable
thing to do, and it is not a loss of documentation.

## Comment Posture

- Whether a review is submitted at all is [Agent Behavior](./agent-behavior.md#outward-actions); the
  bullets below set how its comments are drafted and posted.
- **A review or an inline review comment the developer asks for directly, outside a review
  invocation, posts as they ask, with the event they choose, on a draft too**, per
  [A Review the Developer Asks for Directly](./agent-behavior.md#a-review-the-developer-asks-for-directly).
  The pending default and the draft hold the bullets below set govern the reviews the review skills
  post. The direct request never covers findings another review skill produced.
- **Where no action was named, comments are drafted, shown, and posted only after an explicit yes**
  — never on initiative. They go into a **pending** review by default, invisible to the PR author,
  and submission waits for a separate instruction. The exceptions are updating an already-submitted
  comment and an explicit instruction to submit.
- **Where an action was named, that naming is the yes.** It authorizes the event and the drafts
  written to carry it, so the review is drafted, posted and submitted in the same turn.
- **Invoking a review on an open (non-draft) pull request names "submit".** The event is the one the
  review's findings derive, so the review is drafted, posted and submitted in the same turn, and its
  report states the event it submitted. A teammate's open pull request can therefore receive an
  approval, with no further instruction, when the derived event is approve. A draft pull request is
  unchanged: its review stays pending and is saved to the review ledger, and nothing submits until
  the developer names an event, per
  [A Draft Pull Request Gets No Submitted Review](#a-draft-pull-request-gets-no-submitted-review).
- **A self-review is the exception to the first two bullets.** Invoking `pr-self-reviewing` names
  the comment review it posts, so its findings post and submit without a separate yes, unless
  `--no-comment` holds them. The yes protects an author from a reviewer's unasked words, and here
  the author is the one asking.
- GitHub allows one pending review per user per PR. Check for an existing one before creating
  another; the mechanics are at
  `.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`. One holding the
  developer's own notes is cleared in self mode, and on another author's pull request its notes are
  woven into the review unasked and each is deleted just before the post, per
  [The Developer's Pending Notes](#the-developers-pending-notes).
- A finding raised at the preference ceiling is drafted as a proposal, on whatever rung its
  consequence earns, however categorically the convention itself is stated. The convention's force
  binds the reviewer's own code; toward an author it is a proposal.

The pending default exists because a review is a conversation the reviewer opens, not a verdict a
tool delivers. Comments that appear on a PR before the reviewer has read them back are the
reviewer's words attributed to a process nobody supervised.

## A Draft Pull Request Gets No Submitted Review

<!-- Rule-sync: ba9c36ef0d65 workflow/code-review/review-submission -->

While a pull request is a draft, no review skill submits a review on it: not an approval, not a
request for changes, not a comment review, whatever action was named, bar the two exceptions below.
The reviewer still writes the review: the comments go into a pending review only the reviewer can
see, and it is submitted with the verdict the reviewer chose once the pull request is marked ready
for review. The hold, like the rest of `review-submission.md`, governs the reviews the review skills
post, and a review the developer asks for directly is theirs to choose, per
[Outward Actions](./agent-behavior.md#a-review-the-developer-asks-for-directly).

A draft is the author saying the code is still moving. A review submitted on one asks them to answer
feedback on code they were about to change anyway, and its verdict judges a state the pull request
will never merge in, so the author either answers it twice or learns to ignore reviews on drafts.
Holding the review keeps the reviewer's work without spending the author's attention on it early:
the comments are drafted while the reviewer has the code in their head, and they arrive when the
author has said the code is ready to be read.

The hold covers submission alone. A reply on an existing thread and a conversation comment carry no
verdict and judge no state, so the hold does not reach them, and they follow the ordinary
[Comment Posture](#comment-posture). A reply still waits while the reviewer's own pending review
stands: GitHub creates a reply as a review of its own and allows one pending review per user on a
pull request, so it refuses the reply until that review submits. A draft the reviewer authored is
the first exception, per [Reviewing Your Own Pull Request](#reviewing-your-own-pull-request): a
`comment` named on it submits, because the author the hold protects is the one asking, and a
self-review's notes to other reviewers are worth nothing held where nobody else can read them.

```text
Correct: the pull request is a draft and the requester said "approve it", so the review waits.
  "Held: #1234 is a draft, so its 3 comments sit in a pending review only you can see. It submits
   as APPROVE once the pull request is marked ready for review."

Correct: the draft is the requester's own and they said "comment", so the review posts.
  COMMENT submitted on #1234, the requester's own draft.

Disallowed: the named action is honored on another author's draft, and they are handed a review of
unfinished work.
  APPROVE submitted on #1234 while it is a draft.
```

### The Developer's Override of the Hold

The hold is a default the review applies on the developer's behalf, so the developer can lift it.
The second exception is the developer's explicit `submit-review --force`: a later review round on a
draft where the reviewer's verdict already stands, and `--post submit` on another author's draft,
which submits the named or derived event. The reason the hold gives way is that it protects the
author's attention, and the developer who names the override has weighed that cost against the
review's value; a session never reaches for it unasked, and without it the hold stands.

The override lifts those two refusals and no others. An event without a submit, a verdict on the
reviewer's own pull request, a named event that disagrees with the plan and a `COMMENT` on another
author's pull request still refuse, because each guards a different mistake than a premature review.
The override also never skips the answer-first replies, since a reply an author is waiting on is
owed whether or not the pull request is a draft.

## Named Actions

A named action is the event a requester asks for when a review is requested: approve, request
changes, comment or post it.

### A Named Action Is the Last Instruction Needed

Naming an action is the explicit instruction [Comment Posture](#comment-posture) requires, and it
authorizes both halves of what follows: the **event**, and the drafts written to carry it. Present
the findings, write the comments, post them, submit with that event, and report what landed, all in
one turn. On a draft the submission waits, per
[A Draft Pull Request Gets No Submitted Review](#a-draft-pull-request-gets-no-submitted-review), and
the report says the review is held.

A gate between the findings and the post looks like caution and is not, because it misplaces where
the judgment sits. The drafts are derived from findings the requester has already read, under a
placement rule that already decides where each one publishes; asking them to approve the sentences
asks a question whose answer they gave when they named the action. A reviewer told to approve who
replies "approve these drafts and I will submit" has made the requester do the work twice, and the
second asking surfaces nothing the first did not. The drafts are still shown afterward, as a record
of what went out rather than as a request. That ordering keeps the reviewer accountable for the
words without making the requester the gate.

Two details follow from the naming:

- **Which findings become comments is the review's own call**: every finding posts on its line, its
  file or the review body, whatever its rung, per
  [A Finding Posts on Its Line, Its File or the Review Body](#a-finding-posts-on-its-line-its-file-or-the-review-body),
  and the reasoning behind the event rides in the review body. A severity the request names leaves
  no finding out on its own: each finding below it is put to the developer first, per
  [A Review Posts Every Finding It Formed](#a-review-posts-every-finding-it-formed), because a floor
  named before the findings existed is not a decision about any one of them. Ask only where the
  choice genuinely changes what is posted and the review cannot settle it.
- **An action named for several pull requests applies to each one separately and is decided per pull
  request.** A confirmation given for one never carries to the next, because the next one's findings
  are what the named verdict is weighed against, and they have not been formed yet.

### Invoking a Review on an Open Pull Request Names Submit

Invoking a review on a pull request that is open, not a draft, is itself that naming, with "submit"
as the action and the event the review's findings derive. A developer who asks for a review of an
open pull request has asked for its verdict, so a separate instruction to post it would repeat a
question the invocation already answered. The review therefore submits the derived event with no
further instruction, and its report states the event it submitted. The consequence is stated
plainly: a review of a teammate's open pull request submits an approval when the derived event is
approve. On a draft the hold above stays: the review remains pending, is saved to the review ledger,
and nothing submits until the developer names an event or forces the submit.

The derived event stands in only where nothing was named, so an event the requester named is never
replaced by it. A named approve that meets open findings is put back as a question, per
[A Named Approve Over Open Findings Is Put Back as a Question](#a-named-approve-over-open-findings-is-put-back-as-a-question).

### A Named Approve Over Open Findings Is Put Back as a Question

A named verdict is weighed against the event the findings derive, and the weighing runs one way
only. On a first review, a named approve that meets a finding at `blocking` or `fix` that counts
toward the verdict is put back to the requester as a question. The question names the findings and
offers three answers: approve anyway, request changes instead, or post nothing. Nothing is submitted
until the requester answers.

Neither event can simply go out in the approve's place. Approving a pull request your own review
just found a blocking bug in is almost never what was meant, and the ladder prices a `fix` as work
the author does before merge, so an approval over either asserts something the review itself
disproved. Submitting the derived request for changes instead fails the other way: nothing requests
changes unless it was asked for by name, per [Outward Actions](./agent-behavior.md#outward-actions),
so swapping a named approve for an event nobody named publishes, under the developer's name, a
verdict they did not give. The question is the one route that neither submits a contradicted verdict
nor invents one.

A refutation verdict decides only whether a finding is proposed for leaving out, so a contested,
latent or unrefuted finding counts as a confirmed one does. A refuted finding is the one that never
counts, as [Feedback Classification](./feedback-classification.md) sets. A review that runs while
the reviewer's own approval already stands is a different case, set out in
[A Later Review While the Reviewer's Approval Stands](#a-later-review-while-the-reviewers-approval-stands).

### A Stronger Named Verdict Is Honored

The weighing never runs the other way, and the asymmetry is deliberate. A verdict **stronger** than
the findings alone would support asserts nothing false: a review of eight nits submitted as
request-changes is a requester deciding what the author does next, which is the job a verdict has.
The severity labels price the findings; they never sum to an event. Blocking is also a legitimate
way to keep a valuable suggestion from being lost in a comment thread, where a non-blocking review
files it under things to do after a merge that has already happened.

So the recommendation is offered once, with its reasoning, and then the verdict that was named is
submitted — including the stronger one. Re-arguing the recommendation after the verdict is named is
the second asking this section already refuses, arriving from the other direction.

What does change is the body. A verdict stronger than the body's framing leaves the author holding a
blocking review that reads as a list of optional suggestions, which tells them nothing about what
unblocks it. Reshape the body so the two agree: name the specific changes being requested up front,
and mark the remainder explicitly as outside the request. The findings do not move on the ladder —
their cost has not changed — but what the review is asking for stops being something the author has
to infer from a verb.

## Every Review Is Submitted With a Verdict

A review a review skill submits is approve or request-changes, while the event of a review the
developer asks for directly is theirs to choose, per
[Outward Actions](./agent-behavior.md#a-review-the-developer-asks-for-directly). `COMMENT` is a
third event GitHub offers, and it answers the only question a review exists to settle — whether this
merges — with silence. The author reads every finding, resolves what they choose to resolve, and
arrives back where they started: not knowing what the reviewer wants them to do.

The case that tempts a comment review is a fact the reviewer could not establish, and it is the case
where the verdict matters most. A reviewer who could not check something has still formed a view
about what the author does next, and that view is exactly what the verdict carries. Uncertainty is
therefore a reason to request a change, never a reason to withhold a verdict. Where a finding turns
on something only the author can check, request it and say what would close it; where nothing does
and nothing at `blocking` or `fix` that counts toward the verdict is open, approve, with the
findings inline.

```text
Correct: the verdict names what the author does next, and the fact the review could not establish
is what the request asks for.
  REQUEST_CHANGES — "Roll one take under Time of Day and say what `startTimecode` carries."

Disallowed: the verdict is withheld over a fact the author would have supplied, so the author
learns nothing about whether it merges.
  COMMENT — "Nothing blocks a merge; the verdict is waiting on that fact."
```

The verdict requirement narrows the event, not the posture. The pending default of
[Comment Posture](#comment-posture) stands unchanged, and so does the rule that nothing is submitted
unless it was asked for by name — a review nobody asked to submit stays in the conversation, which
is a different outcome from a review that submits and declines to answer. Only the second one is
ruled out by this section.

On another author's pull request no review a review skill posts submits as `COMMENT`, ever, and a
first review is never comment-only. The ban holds after a verdict too. Elaborating on a review just
submitted goes as replies on that review's threads, or as an edit of the submitted review's body,
which keeps the verdict and sends no notification. No window after a submission admits a `COMMENT`
review, and no "just submitted" exception does either: an exception for elaboration would become the
route for a late review carrying nothing but nits, which is the verdict-free review this section
rules out, arriving after the verdict instead of in place of it.

One exception survives, and two cases that resemble one are not exceptions:

| The case                                               | A `COMMENT` review | What happens                                                                                                                                                                                        |
| ------------------------------------------------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A pull request the reviewer opened                     | The one exception  | The exception is GitHub's rather than this page's: both verdicts return a 422 and a comment review is all that posts, as [Reviewing Your Own Pull Request](#reviewing-your-own-pull-request) states |
| A reminder from a reviewer who did not review the code | Not an exception   | It goes as a comment on the pull request, per [A Reminder Is Not a Finding](#a-reminder-is-not-a-finding), which reaches the author without submitting a review that answers nothing                |
| A draft                                                | Not an exception   | Its review still carries the verdict the reviewer chose; only the submission waits, per [A Draft Pull Request Gets No Submitted Review](#a-draft-pull-request-gets-no-submitted-review)             |

## A Review With No Findings Still Posts

A review that formed no finding is still a review, and the author and every other reviewer learn
that it ran only from what it leaves on the pull request. A run that posts nothing reads the same as
a run that never happened, so a clean pass on the developer's own pull request and an approval of a
teammate's both go unrecorded. Every review the review skills run therefore posts, a review of no
findings included, in self mode and peer mode, on a first round and on a re-review round.

The record costs the author nothing to read. The composed items file carries no item, and
`submit-review` renders the body itself: one line saying the review found nothing to raise. That
line states the outcome, which is what a body reports, and says nothing of the passes that produced
it, per [The Body Reports Findings, Not Process](#the-body-reports-findings-not-process). Rendering
it in the command, rather than leaving a session to write one by hand, keeps every review of no
findings worded alike and keeps the post on the one recorded route.

Nothing else about the post changes, so the safeguards that hold over a review with findings hold
over this one:

- **The event follows the sections above**: an approval on another author's open pull request, a
  `COMMENT` review on the reviewer's own, and a pending review on another author's draft, which
  [A Draft Pull Request Gets No Submitted Review](#a-draft-pull-request-gets-no-submitted-review)
  holds until the developer names an event.
- **The answer-first replies still come first**, so feedback addressed to the reviewer is answered
  before the review posts, as for any review.
- **`--no-comment` still posts nothing**, because it is the developer's own opt-out, and the review
  stands as a fix list.

Three cases post nothing by design, each because a record already exists or no review ran:

- **A standing approval**: a later review that finds nothing while the reviewer's approval stands,
  or whose every nit the developer confirms leaving out, leaves that approval as the record, per
  [A Later Review While the Reviewer's Approval Stands](#a-later-review-while-the-reviewers-approval-stands).
  The approval already tells the author the code may merge, and a second review saying so again only
  notifies them.
- **A rebase alone**: it starts no round, per
  [A Re-Review Round Reviews the Delta and Scores the Last One](#a-re-review-round-reviews-the-delta-and-scores-the-last-one),
  so no review ran to leave a record.
- **Nothing reviewable**: where the classification of the changed files leaves no reviewed file and
  no test file, the `pr-reviewing` skill launches no reader and stops, so no review ran either.

## A Later Review While the Reviewer's Approval Stands

A re-review round, or an additional review run on a pull request the reviewer has already approved,
meets a standing verdict rather than an empty slate: the author has been told the code may merge.
What the review does next depends on how far its findings contradict that, so it acts on the most
severe finding it presents, and its report states what it did and why in every case.

Two rules decide which findings count:

- **Only a finding that counts toward the verdict moves the review off the approval.** A
  preference-only finding, at any rung, is handled as a nit is, because it never counts toward a
  verdict.
- **A presented `blocking` finding counts unless its refutation verdict is refuted**, for the same
  reason it does on a first review.

A first review is not covered by this section. There the event the findings derive applies where no
verdict was named, and a named approve that meets a finding at `blocking` or `fix` is put back to
the requester as a question, per
[A Named Approve Over Open Findings Is Put Back as a Question](#a-named-approve-over-open-findings-is-put-back-as-a-question).
A first review has no earlier verdict for its findings to contradict, while a later one would be
reversing something the author already acted on, which is a separate act with its own cost.

The `submit-review` script's state machine applies this section's table and keeps the review ledger.
The approval stands where the reviewer's own latest review that was not dismissed is an approval,
read from the pull request's reviews, because a dismissed approval no longer tells the author
anything. The review's report lists the nits the developer confirmed withholding, so they stay on
record for the reviewer without reaching the author.

The review meets one of three cases:

1. **A Blocking Finding Supersedes the Standing Approval**: the review switches back to request
   changes automatically, with no question
2. **Findings at `fix` Ask the User How to Proceed**: the review raises a question and does not
   change the event on its own
3. **Only Nits Leave the Approval Standing**: the nits post in a review that approves again, unless
   the developer confirms withholding them. A review that finds nothing posts nothing.

### A Blocking Finding Supersedes the Standing Approval

A `blocking` finding means the standing approval now asserts something the review has disproved, and
leaving it in place lets the pull request merge on the reviewer's word. So the switch back to
request changes is automatic, with no question, and it is submitted this way:

- **The review submits `REQUEST_CHANGES` resting the verdict on the `blocking` finding alone**, so
  the author reads the one reason the verdict reversed. Its other findings still post beside it
  unless the developer confirms leaving them out, per
  [A Review Posts Every Finding It Formed](#a-review-posts-every-finding-it-formed): the reversal
  names its reason, and it is no reason to lose the rest.
- **Its body says it supersedes the reviewer's approval, and why.** An author who was approved and
  is now blocked needs the reversal named, or the two reviews read as a contradiction.
- **The reviewer's own approval is never dismissed.** The new review already replaces it as the
  reviewer's state on the pull request, and the approval stays on record as what the reviewer passed
  before.
- **On a merged pull request no review is submitted.** A review there gates nothing, so the finding
  goes to an issue or to a reply on the pull request, where it can still be acted on.

### Findings at `fix` Ask the User How to Proceed

A `fix` is work the ladder puts before merge, so it contradicts the approval, but less sharply than
a `blocking` finding: it rarely means the approval was wrong about the change as a whole. Whether to
reverse the approval, leave it and raise the work some other way, or let it go turns on what the
user knows about the pull request, so the review raises a question about how to proceed and does not
change the event on its own, whether or not nits were found beside the `fix`.

### Only Nits Leave the Approval Standing

Nits after an approval ask for nothing that changes whether the code may merge, so the approval
stands. The nits are still findings the review formed, and holding them back is a leave-out like any
other, put to the developer first per
[A Review Posts Every Finding It Formed](#a-review-posts-every-finding-it-formed). Those the
developer does not confirm withholding post in a review that approves again: a `COMMENT` review
carrying nothing but nits is the verdict-free late review
[Every Review Is Submitted With a Verdict](#every-review-is-submitted-with-a-verdict) rules out, and
a fresh approval restates the verdict the author already has while giving the nits their threads. A
nit the developer confirms withholding is named in the reply that reports the post, so the choice
stays on record without reaching the author.

A later review that finds nothing at all posts nothing: the standing approval is already its record.

## What Never Decides the Verdict

A verdict answers whether the code merges, so it is decided by findings about the code. Five
observations are true of a pull request without being findings about its code, and each of them
tempts a reviewer to block on it: a stale body, a departure from the issue's wording, a failing
check, a merge conflict, a change that reaches past its scope. None is a reason to request changes
or to withhold an approval, none carries a severity badge, and none enters the review's arithmetic.

What separates them is whether the review may mention them at all, and that follows from whether the
author already knows:

| The observation                             | The review may                                         |
| ------------------------------------------- | ------------------------------------------------------ |
| The body no longer describes the change     | Remind the author to update it                         |
| The change departs from its issue's wording | Remind the author to update the issue                  |
| The change reaches past its issue's scope   | Mention it, only where the reach is significant        |
| A CI check is failing                       | Say nothing, unless it knows a cause the author cannot |
| The branch has merge conflicts              | Say nothing, and hold the review only if they are deep |

A stale description is something the author may genuinely not have noticed, so a reminder is useful.
A red check and a conflict are things GitHub already tells the author in the most prominent place on
the page, so a review mentioning them is a second notification of the same fact, and a review
blocking on them holds a merge over work that is usually one push from done.

### A Reminder Is Not a Finding

A reminder carries no badge, not even `nit`, because a badge prices a cost to the code, and a stale
description costs the code nothing. Badging it would put it on the ladder, where it would count
toward the verdict and read to the author as a defect they introduced. So it is written as a plain
heads-up in the body of whichever verdict the findings earn, or, where the reviewer is not reviewing
the code, in a comment on the pull request, and it never becomes the reason for a request-changes.

The comment on the pull request is for the reviewer who has no view on the code — someone who
noticed the body drift and is not the one reviewing. It is a conversation comment, never a comment
review, since a submitted review with no verdict is what
[Every Review Is Submitted With a Verdict](#every-review-is-submitted-with-a-verdict) rules out. A
reviewer who did review the code has a view, so they submit the verdict the code earned with the
reminder inside it; a comment review in its place would withhold the answer to whether it merges
over something that has nothing to do with the answer.

```text
Correct: the reminder is plain, and rides on the verdict the code earned.
  APPROVE — "The body still describes the retry as per-request; it is per-session now, so the body
  may be worth a line before merge."

Disallowed: the reminder is badged and made a condition of the merge.
  REQUEST_CHANGES — "[🔵 nit] The PR body is out of date."
```

### An Unmet Acceptance Criterion Is the Exception

An issue's acceptance criteria are what the change was for, so a pull request that deliberately
leaves one undone has not done its job, and that is a finding — rated on what the missing criterion
costs, and a legitimate reason to request changes. The issue's description is different: it was
written before the work, and a change that reaches the criteria by another route has done the job
the description only guessed at. That gap is a reminder to update the issue, never a finding. A
criterion that names a design choice, such as a unit, a name or a placement, is the same guess
written into the checklist, so a change that decided it otherwise has not left the job undone: the
reminder asks for the issue's criterion to be amended, as
[Issue Details Follow Decisions](./issue-details-follow-decisions.md) sets out. Documentation is the
one criterion whose absence also stays a reminder, because it can follow the merge without anything
having shipped wrong.

An issue is not a journal entry.
[Never Flag a Deviation From a Journal Entry](#never-flag-a-deviation-from-a-journal-entry) forbids
asking for a plan to be updated beyond its Done When checklist and status lines, because a plan is a
record of intent that is never updated to match what followed; an issue is a live tracker item that
the team reads to learn what shipped, so asking for its body to match is ordinary upkeep.

### A Failing Check Is the Author's to See

A failing CI check is never mentioned, in a finding, a reminder or the body. The author sees it on
the pull request without the review's help, and the fix is usually a line; a review that repeats it
adds noise, and a review that blocks on it adds a round trip. An approval with checks failing is
correct, because the approval is about the code and the check will be fixed on the way to merge
regardless.

The one exception is context the author cannot see — a job failing on the base branch too, a suite
known to flake — and it is written as a plain comment with no verdict attached to it. That comment
tells the author something; the disallowed one below tells them nothing and costs them a re-review.

A review also runs no check, test suite, typecheck or linter, and never says which it did not run.
CI runs them and the author sees the result, so a line reporting that the reviewer skipped one tells
the author nothing they can act on and invites them to read a missing run as a gap in the review. A
finding only a run could settle is stated as traced by reading, or it is not raised.

```text
Correct: context the author lacks, attached to nothing.
  "The e2e job is failing on main as well, so it is not this change. A re-run in Actions should
  clear it."

Disallowed: the red check becomes the blocker.
  "Requesting changes: three nits, and the Prettier check is red."
```

### Merge Conflicts Are Never Mentioned

Merge conflicts go further than a failing check: they are never mentioned at all, never the reason
for a request-changes, and never the reason an approval is withheld. GitHub reports them, the author
resolves them, and a review comment about one has nothing to add.

They are the one observation that may delay the review itself. Where the conflicts are deep enough
that the diff cannot be read through them — dozens of conflicted files, or a diff carrying another
branch's substantive changes — a review of it would be a review of the wrong code, so the reviewer
claims it with a `/reviewing` comment, which labels the pull request as under review by them, and
holds it, unstarted or not yet submitted, until the branch is clean. The claim keeps the queue
honest about who is on it. A conflicted lockfile, or conflicts a few edits or a file move resolve,
delays nothing: the diff is still readable, so the review proceeds and submits as usual.

A held review submits nothing, so it is not the comment review that
[Every Review Is Submitted With a Verdict](#every-review-is-submitted-with-a-verdict) rules out.

### Significant Scope Creep Is Mentioned, Never Enforced

A change that reaches significantly past its issue — an unrelated feature, a refactor across code
the issue never named, a second concern large enough to deserve a review of its own — costs the
review clarity, and a plain mention in the body or a comment, carrying no badge, lets the author
package the next one better. A small adjacent fix riding along costs nothing worth saying: a typo
corrected in a neighboring file is the author being tidy, and calling it scope creep teaches them to
leave it.

Whatever the reach, the review proceeds and submits as usual. Scope never holds a review, and never
becomes a finding, a badge, or the reason for a request-changes, because the unrelated code is
judged on its own merits like the rest of the diff; that it arrived in the wrong pull request is a
question about how the work was packaged, not about whether it is correct. Holding the review until
a split is made would turn that packaging question into a merge gate by another route.

```text
Correct: the reach is significant, and the mention asks for nothing.
  "Heads-up: the billing retry rewrite is a second change beside the roster fix this issue names,
  and would have been easier to review as its own pull request."

Disallowed: a one-line fix beside the change, called out as scope creep.
  "The typo fix in `SessionCard.tsx` is outside this issue's scope."
```

## The Selectable Close on a Draft With No Action Named

The selectable close is the prompt that ends a review of a draft pull request where no action was
named. An open pull request never reaches it: invoking its review names "submit", with the event the
findings derive, per [Comment Posture](#comment-posture). Every other question that closes a review
is put the same way, because a closing question with no recommended answer leaves the requester to
reconstruct the one the findings already support. A thread check on an open pull request asks
"Approve (Recommended)" when every thread was applied and only a non-blocking nit is left, then
"Hold" and "Request changes", with the reason in the option's description.

On a draft where no action was named, the authority a named action carries does not exist, and the
failure to guard against is the mirror image of re-asking a named action: a review that assumes.
Assuming the event puts a verdict on someone's pull request that nobody asked for. Assuming the
comment set publishes sentences the requester never chose. So both are asked, and both are asked as
a prompt with options rather than as prose, because a question answered by clicking costs the
requester a decision, while the same question in a paragraph costs them a decision and a turn spent
writing it out.

What is never asked is whether to show the findings. A review that offers a summary or the whole set
has asked permission to do the thing it was invoked for, and the answer is always yes. The organized
review goes on screen first, grouped by severity, and the questions follow it.

### The Event Question

The recommendation rides inside the options rather than in the prose above them, with the
recommended event listed first and marked on its label:

```text
header: "Event"
"How should this review be submitted?"
  - "Request changes (Recommended)"  - the give-up timer fix is open; 3 nits post inline beside it
  - "Approve"                        - treats the give-up timer finding as safe to fix after merge
  - "Post nothing"                   - leaves the findings in the conversation
```

A recommendation stated in a paragraph and then contradicted by an unordered list of equal-looking
options is a recommendation the requester has to reconstruct. Putting it in the option makes taking
it one click and overriding it one other click, and the reasoning behind it belongs in the option's
description, where it is read at the moment the choice is made.

The recommendation follows the ladder. Approve is recommended only where nothing at `blocking` or
`fix` that counts toward the verdict is open; otherwise request changes is. A `fix` prices work the
author does before merge, so recommending an approval over one would have the review's own
recommendation contradict the rung it just gave the finding. The requester can still pick approve,
and the option's description says what that choice treats the open finding as.

Every event the pull request admits stays on offer, and which one the requester picks is theirs,
including the one that submits nothing. On another author's pull request a `COMMENT` review is not
among them: [Every Review Is Submitted With a Verdict](#every-review-is-submitted-with-a-verdict)
bans it there, so offering it would hand the requester a choice the rule refuses, and the
recommended event is always approve or request-changes, because the recommendation is the review's
own answer to whether this merges. The requester's own pull request turns the set around: approve
and request changes are not offered at all, since GitHub rejects both with a 422, and a comment
review is the one event that posts.

### The Comment Question

The comment set is a multi-select question whose every option is one finding written as a single
line: its badge, its `file:line`, a few words naming the claim, and whether the review recommends
including it. The drafted body never goes in an option, because it does not fit inside one, and a
finding the requester can read only to its first clause is one they are choosing blind:

```text
Correct: each option is one finding in one line, carrying the review's recommendation.
  header: "Comments"    multiSelect: true
  "Which findings should post as comments?"
    - "🟠 use-session-recovery.ts:147"  — give-up timer trips on an OS clock step. Include
    - "🔵 larder.tsx:42"               — reads as a named constant. Include

Disallowed: the drafted comment is pasted into the option, which cuts it off mid-argument.
  header: "Comments"    multiSelect: true
  "Which findings should post as comments?"
    - "[🟠 fix] The give-up timer reads `Date.now()`, so a clock step on the device ..."
```

### The Limits of the Prompt

The prompt's own limits then decide the shape of the ask. A question carries 2 to 4 options and a
call carries at most 4 questions, so one close selects on twelve findings and no more: the event,
plus three questions of four, filled in ladder order. That ceiling is not a shortage to work around
with a second and third call. A review with more findings than fit asks about the blocking and fix
ones and says plainly that the nits post inline too unless the requester leaves them out: the
findings that decide what the author does next are the ones worth a click each, and a nit's
inclusion is cheap to change in one free-text answer.

The prompt has no select-all control either, so the comment question says how to ask for one:
answering **Other** with "all" or "none" takes every finding or leaves them all out. No option slot
is spent on "all of them" — there are at most four, each is a finding the requester would otherwise
read about only in the body, and an all-of-them option selected alongside two individual findings is
ambiguous in a way free text is not.

The one state the prompt cannot express is the one a reviewer wants most often: include this
comment, but not as written. There is no indeterminate checkbox, and describing one in the prose
would document a control that does not exist. What exists is free text — every question offers an
Other choice, and a selection can carry a note — so an adjustment is a selected finding with a note
attached, honored by redrafting that comment and showing the redraft before it posts. Naming the
mechanism exactly is what keeps it working: a reviewer told the tool has a tri-state will describe
one to the requester and then have nothing to read back.

### The Answered Event Question Is the Naming

The answered event question is the naming. It authorizes that event and the drafts carrying the
findings just selected, exactly as an action named up front does under
[A Named Action Is the Last Instruction Needed](#a-named-action-is-the-last-instruction-needed), so
asking again before posting would be the second asking that section refuses. Where the requester
holds the comments back instead, the review stays pending and submission waits for a separate
instruction.

## Every Finding and Proposal Carries Its Badge

A finding whose weight the author has to infer from tone gets weighted by tone, and a politely
phrased blocking bug reads as optional. So every finding and every proposal published to a pull
request opens with a badge, an icon and a name in brackets, whatever form the review takes:

```text
[🔴 blocking] `cursor` is read before the null check, so a first-page request throws.
[🟠 fix] The miss is swallowed, so a stale room id silently shortens the list.
[🔵 nit] This derivation reads more directly as a named constant.
[⚪ proposal] The two loops over `rooms` read more directly as one pass.
```

The published badges are four. Three are the rungs of the severity ladder, `blocking`, `fix` and
`nit`, and for those the badge **is** the severity: what the author reads off it is cost, and what
they read off the sentence is how hard they may push back. The fourth, `[⚪ proposal]`, is a badge
and not a rung. It has no rank and is never rated, and it belongs to the proposal item alone, which
[A Proposal Is Its Own Kind of Item](#a-proposal-is-its-own-kind-of-item) defines, never to a
finding or a question of any authority.

A preference-only finding or question takes whatever rung its consequence earns, with that rung's
badge, and says in its body that it is a proposal. It still rates a problem in the diff, so the
author still needs its cost, and the proposal badge on it would tell them it was another design
offered rather than a cost found.

So the vocabulary is closed at four. Never invent a fifth, and never use a badge whose name
disagrees with what the reviewer is claiming; a comment badged `nit` that argues for a required
change is two claims in one body. The four badges, and what earns each, are these:

| Rung     | Badge           | Earned by                                                            |
| -------- | --------------- | -------------------------------------------------------------------- |
| blocking | `[🔴 blocking]` | Reachable harm, and repo-enforced or requested findings only         |
| fix      | `[🟠 fix]`      | A real cost: measurable, compounding, or latent                      |
| nit      | `[🔵 nit]`      | Small, real, cheap to fix, or a pure preference                      |
| -        | `[⚪ proposal]` | A proposal item, written at the developer's request on a peer review |

A reminder, a scope mention, a CI-context note and a `note` are not findings, so they carry no
badge: a badge prices a cost to the code, and none of the four is one.

## The Body Reports Findings, Not Process

A review body opens on what the author has to do, and never on what the review did to reach it.
Which corpus was loaded, how many rules attached, which passes ran, what the reviewer verified along
the way — all of it is the reviewer's working record, and to the author it is preamble standing
between them and the first thing they can act on.

The temptation is understandable and worth naming, because it is not vanity: a thorough pass feels
like it should be visible, and a review that opens with its own method reads as more rigorous to the
person who ran it. To the person receiving it, it reads as scrolling. The author opened the page to
learn what to change.

**Anything that produced no finding stays out of the prose entirely.** A sweep that came back clean,
a lens that found nothing, a source read that confirmed the code — none of it earns a paragraph,
because a paragraph reporting an absence is indistinguishable from a paragraph reporting a finding
until the author has finished reading it. Ten such paragraphs teach an author to skim the body,
which is where the findings that matter also live.

Those outcomes are still worth recording. A reviewer who checked the effects and a reviewer who
forgot produce identical prose otherwise, and the difference is exactly what an author would want to
know. So they go in one compact table at the foot of the body — a row per thing considered, a mark
for how it went, and no more words than fit:

```markdown
| Considered           |                      |
| -------------------- | -------------------- |
| Rule corpus          | ✅                   |
| React docs — effects | ✅                   |
| Effect misuse sweep  | ✅ none found        |
| Refutation           | ✅ 2 raised, 2 stand |
```

A ✅ means the lens was applied, which for a lens that sweeps the diff means its table was built per
[A Lens Is Applied by Filling a Table](#a-lens-is-applied-by-filling-a-table); a ❌ means it was
not, and says why in about three words. Findings never appear in the table — they are above it,
where the author is already reading. The table is an audit trail, and its value is precisely that it
is skippable.

## Inline Comments and the Review Body

A review publishes in two places: review threads, each anchored to a line or to a whole file, and
one review body.

### A Finding Posts on Its Line, Its File or the Review Body

Every item a review posts takes one of three routes, whatever its rung, and where its path and line
sit in the pull request's diff decides which:

| Where the finding sits                                                       | Where it posts                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------- |
| On a line the diff shows                                                     | An inline comment on that line                    |
| On a file the pull request changes, on a line outside the diff or on no line | A file-level review thread on that file           |
| On a file the pull request does not change                                   | A row of the review body's `Other feedback` table |

The order of preference is the closeness of the anchor. An inline comment arrives with its evidence:
the author reads the claim against the code, and a claim about the wrong line is obvious rather than
plausible. It is also a thread of its own. The author answers it where it sits, the reviewer
resolves it once the code answers it, per
[The Reviewer Resolves the Thread](#the-reviewer-resolves-the-thread), and anyone reading the pull
request later can see which findings are settled at a glance.

A finding on a changed file whose line the diff does not show cannot take a line comment: GitHub
rejects a whole review where any line comment targets a line outside the diff, so one misplaced
anchor would lose every comment beside it. GitHub does accept a review thread on a file with no
line, so the finding keeps a thread, anchored as closely as the diff allows.

A file the pull request does not change takes no review thread at all, yet a finding there (a caller
the change breaks, a page it makes false) is still a finding, so it posts as a row of the body's
`Other feedback` table rather than being dropped. A body line on its own could be neither answered
nor tracked, and the row is built to be both:

- **The row is a feedback item with its own id**, and the table gives the row's place and its
  summary.
- **A reply answers the row by naming its id**, in its text or in the agent reply marker, and the
  `pr-addressing` skill lists each row as an item of its own.
- **A reply that names one row answers that row alone**, so every other row stays open until a reply
  names it.
- **A proposal posted as a row also takes a block of its own below the body's tables**, because
  GitHub renders no markdown inside a table's HTML cells, and a suggestion fenced there would show
  as literal text.

`placementIn` on the feedback item model in `tooling/monorepo/src/model/github/reviews/feedback/`
decides the route, and the rendered review posts each item by it.

### A Suggestion Is the Code That Replaces the Anchored Lines

A draft's `suggestion` field is posted in a GitHub `suggestion` fence, and GitHub gives that fence
an Apply button that writes its text over the lines the comment is anchored to. The field is
therefore a replacement and never a remark: what it holds is what the file contains after one click.

An agent that has a fix in mind and no exact replacement tends to put the description of the fix in
the field, because the field is the one place the draft names a fix. Applied, that description
overwrites working code with a sentence, and a reader skimming the comment sees a code block and
takes the sentence for code. The field therefore holds code, markup or configuration valid in place
of those lines, and the reason, the instruction and the description go in the body.

A fix that is not a replacement of exactly the anchored lines (it spans other lines or files, needs
a new file or changes the design) leaves the field out. The body describes it, and a snippet the
author may adapt rides in the body as a plain code fence. A thread anchored to a whole file has no
lines for Apply to replace, so it carries its snippet in a plain code fence and never a `suggestion`
fence.

```text
Disallowed: the field holds a sentence, so Apply would write the sentence over the anchored line.
  suggestion: "Read the cursor after the null check instead."

Correct: the field holds the replacement line, and the body says why.
  suggestion: "  const cursor = page === null ? undefined : page.cursor;"
```

### The Three Parts of a Review Body

A review body is written whenever more than two inline comments post, and always alongside an
approve or a request-changes, since a verdict without its reasoning is a verdict the author has to
reverse-engineer. The body has three parts, in order, and does a different job in each, beneath the
lead section a direction-setting finding takes, per
[A Direction-Setting Finding Leads the Review](#a-direction-setting-finding-leads-the-review):

1. **The prose** carries what no single line can: a theme running across files, an architectural
   concern, the reasoning behind the event. One discipline binds it: prose that restates an inline
   finding makes the author read the point twice and answer it once.
2. **The index** does the opposite job deliberately: one abbreviated row per finding (severity
   badge, a link to the line at the head commit, a label of a few words), grouped by severity in
   ladder order and then by topic, so the author can survey the whole review before answering any of
   it.
3. **The considered table** comes last, because it is the part an author may skip.

The index's link is a blob URL at the head commit, such as
`https://github.com/acme/larder/blob/4f2c1ab/app/routes/larder.tsx#L42`, which resolves before the
inline comments exist, so the body and the comments post in one call. The index is a table of
contents, and a table of contents naming a chapter is not a second copy of the chapter. A severity
with no findings is left out rather than printed as an empty heading.

### A Direction-Setting Finding Leads the Review

A direction-setting finding is one whose adoption would change the direction of most of the pull
request or rework large portions of it, whatever its rung. It can be a `blocking` finding, a `fix`,
or a question the developer asked the review to put, such as whether a hand-rolled limiter should be
a third-party package instead. Such a finding opens the body, above the prose, the index and the
considered table, stated in full with its evidence and the options it leaves the author.

The order follows from what the author does with the review. An author who meets twenty line
findings first answers them one by one, and learns at the end that the module they patched should
not exist. Read first, the direction-setting finding decides how the author spends the rest of the
review, so it is the one finding the body states in full rather than abbreviating into an index row.
Where it is about specific code it keeps its inline comment too, so it still has a thread to answer
and resolve.

The rest of the pull request is still reviewed in full as it stands, and every finding still posts.
The author may decline the direction, and a review that skipped the code it expected to be replaced
would leave that author with nothing to fix. What the lead section adds is the dependency between
the two:

- **Moot if adopted**: the lead section lists, by id, each finding that would no longer apply once
  the ask is adopted, and each of those inline comments says so in one line
- **Hold either way**: the lead section names the findings that stand whichever option the author
  takes, so those can be fixed at once

A question or a study the developer asked the review to answer about the pull request's approach is
carried into the review: as the lead section where it is direction-setting, and as an ordinary
finding where it is not. An answer left only in the session's reply to the developer never reaches
the author, who is the person it was asked for.

```markdown
<!-- Correct: the developer asked whether the limiter should be a package, so the answer opens the
     body, the findings it would make moot are listed by id, and each moot comment says so. -->

**Should the limiter be a package?** A maintained concurrency package covers the cap, the queue and
the cancellation `limiter.ts` hand-rolls. Adopting it removes the module; keeping it keeps f2, f3
and f5 to fix.

- Moot if adopted: f2, f3, f5
- Hold either way: f1, f4

[🟠 fix] `limiter.ts:88`: the queue never drains a cancelled task. Moot if the lead ask is adopted.

<!-- Disallowed: the developer asked the same question, the answer stays in the session's reply, and
     the posted body opens on line fixes to a module the answer would delete. -->

[🟠 fix] `limiter.ts:88`: the queue never drains a cancelled task.
```

### A Nit Repeated at Three or More Places May Be Listed Once

Volume is the one reason a finding about code may skip some of its inline comments, and only a `nit`
earns it. A nit whose one concept applies at three or more places — the same missing `readonly`
across a file, the same verbose conditional across a route tree — is described once, in the body's
prose, with every place it applies to listed beneath it as a link to the line. At least one and at
most two of those places also carry an inline comment. At that count, a thread at every place buries
the review's other findings under repetition, and the author answers one small point in many places;
the list carries the reach, and the one or two threads give the concept a place to be answered and
resolved, so it is never a line in the body that nobody can mark done.

A nit at two places or fewer gets an inline comment at every place, and so does a `blocking` or
`fix` finding however many places it reaches, because each of those places is a change the review
asks for and needs a thread of its own to be marked done. The body may still summarize a theme as it
summarizes any finding:

```markdown
<!-- Correct: seven places share one nit, so the body describes it once and lists every place, and
     one place carries the thread. -->

Seven props types declare an array member as `Item[]` though no component writes to it, so each can
be `readonly Item[]`. The inline comment on `OrderList.tsx:12` carries the worked fix:

- [`OrderList.tsx:12`](https://github.com/acme/larder/blob/4f2c1ab/app/orders/OrderList.tsx#L12)
- ... the six other places, each linked the same way

<!-- Disallowed: the body lists every place and no place carries an inline comment, so the nit has
     no thread to answer or resolve. -->

Seven props types declare an array member as `Item[]`: `OrderList.tsx:12`, `ItemGrid.tsx:8`, ...

<!-- Disallowed: two places, so each needs its own thread, and the body lists them instead. -->

Two props types declare an array member as `Item[]`: `OrderList.tsx:12`, `ItemGrid.tsx:8`.
```

### Inline Comments That Share One Concept

Where several inline comments carry one concept, the first carries the explanation and the worked
fix, and each of the others says in a line what applies at its place and links back to the first.
The argument is written once and read once, and every place still has a thread of its own:

```text
Correct: the first comment carries the argument, and the second points to it.
  [🔵 nit] `larder.tsx:42` — the assertion exists only so the destructure compiles; `in` narrows
    natively, so it comes out: (the worked fix)
  [🔵 nit] `rooms.tsx:18` — the same assertion as
    https://github.com/acme/larder/pull/1234#discussion_r1234567890; `in` narrows `roomId` here
    too.

Disallowed: the argument written out again at the second place, for the author to read twice.
  [🔵 nit] `rooms.tsx:18` — the assertion exists only so the destructure compiles; `in` narrows
    natively, so it comes out: (the same worked fix again)
```

## Comments Already Left Are Maintained, Not Accumulated

<!-- Rule-sync: 371b9919c7bb workflow/code-review/re-review-rounds -->

A pull request reviewed more than once collects the reviewer's own comments, and they decay: the
code moves under them, the author fixes what they asked for, or the comment was wrong when it was
written. Re-reviewing therefore includes an audit of them, which holds each of the reviewer's own
comments against the current code and proposes what to do about it.

The audit runs after the current review is formed, never before. Reading last round's comments first
anchors this review to them: the reviewer finds what they already found, and defends what they
already claimed.

Each of the reviewer's own comments is judged against the bar this round's findings just passed, and
lands on exactly one row:

| What the comment now is                                                | Proposal                                     |
| ---------------------------------------------------------------------- | -------------------------------------------- |
| **Outdated**: its anchor line is gone                                  | Delete, or re-anchor to where the code moved |
| **Addressed**: the code it asked for changed in a later commit         | Delete if pending; resolve if submitted      |
| **Wrong**: it fails the reachable-harm bar, or refutation kills it     | Delete if pending; correct it if submitted   |
| **Over-stated**: a preference-only finding phrased as a requirement    | Reword to the ceiling its authority allows   |
| **Duplicated**: this round produced the same finding                   | Fold into one that keeps every point of both |
| **Under-written**: correct, but thin, unclear, or not standing alone   | Propose a clearer, self-contained rewrite    |
| **Absorbed**: its substance belongs in a comment this round is writing | Weave it in; propose deleting the original   |
| **Still correct and still reachable**                                  | Leave it alone, and say so                   |

The last row matters as much as the others. An audit that proposes an edit to everything it looks at
is churning rather than auditing, and it trains the requester to stop reading the proposals. So the
audit reports what it inspected and what it left alone beside its proposals: one that reports only
its proposals reads as though everything it examined was broken.

A pending comment and a submitted one are maintained differently. A pending comment has never been
seen, so editing or dropping it is a draft change and costs nothing. A submitted comment is a turn
in a conversation the author may have read, replied to or acted on, so it is corrected with a
follow-up rather than by rewriting what they saw, and it is edited or deleted only on an explicit
choice made with that difference stated:

```text
Correct: the submitted comment stands as the author read it, and the correction follows it.
  ↳ reply on "[🟠 fix] The retry budget resets on reconnect": "Correction: the budget is
    per session, so a reconnect keeps it. Nothing here needs to change."

Disallowed: the submitted comment is rewritten in place, so the author's reply beneath it now
answers words that no longer exist.
  Comment, edited in place: "The retry budget is per session, so a reconnect keeps it."
    ↳ author: "Moved the reset out of the reconnect handler in 4f2c1ab."
```

Maintenance also runs forward, not only backward. A standing comment that is correct but thin, or
that leans on context it does not carry, is proposed for a clearer rewrite; one whose substance
belongs inside a comment the current round is writing may be woven in, with the original's deletion
proposed alongside. Deletion is the one action that never rides a blanket yes: it is asked by
itself, showing exactly what would be removed, and a comment that is wrong or confusing is presented
with its options — delete, refine, correct with a follow-up, leave — rather than cleaned up on
initiative. The reviewer's words are the reviewer's to retire. The developer's pending notes are the
exception, because a note is deleted only once its words have a home: on their own pull request once
the note is addressed, since the notes are work they asked for, and in a self-review that does not
address and on another author's once the note is woven into the review and the post is settled, as
[The Developer's Pending Notes](#the-developers-pending-notes) sets out.

A duplicate of the session account's own write is the second exception, removed through
`repair-duplicates` or by `submit-review` after its own post: the kept copy carries every word the
removed one did, so no one's words are retired, as [Duplicate Posts](./duplicate-posts.md) sets out.

## A Re-Review Round Reviews the Delta and Scores the Last One

A reviewer returning to a pull request is not reading it for the first time, and pretending
otherwise wastes both sides' attention: re-reviewing the whole diff re-raises what was already
argued, and reading it cold misses the one question a second round exists to answer — what happened
to the feedback. So a re-review round does two things a first round cannot:

- **It reviews the delta**: the commits landed since the head the reviewer's last submitted review
  covered, which is what a human re-reviewer actually reads.
- **It opens by scoring the earlier feedback**, the reviewer's and everyone else's, as applied,
  partial, or open, judged against that delta rather than against the threads' resolution
  checkboxes. A checkbox is a claim and the delta is the evidence, so a thread resolved with no code
  change scores open and is flagged resolved-without-change.

An applied finding is never re-raised; an open one is not re-argued in a fresh comment, because the
thread that already holds the argument is where a reminder belongs. Each earlier finding scores on
what the delta did to the code it flagged:

| The delta since that round…                               | Scored  |
| --------------------------------------------------------- | ------- |
| Changes the flagged code as the finding asked             | applied |
| Changes some of its sites, or in a weaker form than asked | partial |
| Leaves the flagged code untouched                         | open    |

Anything new this round says about code an earlier comment already addresses is likewise a **reply
on that comment's thread**, never a new comment beside it, whichever round left the earlier one and
however it scored. The thread already holds the argument and the author's answer, so a second
comment on the same lines splits one conversation in two: the author answers the same point in two
places, and whoever resolves one of them has no way to tell the other is about the same thing.

```text
Correct: round 2 has more to say about the cursor round 1 flagged, so it says it on that thread.
  ↳ reply on "[🔴 blocking] `cursor` is read before the null check": "The null check moved, but
    the second read on line 94 still runs first."

Disallowed: the same point as a fresh comment on the same lines, a second thread for one finding.
  [🔴 blocking] `access.service.ts:94` — `cursor` is still read before the null check.
```

The round detection itself reads metadata only — which reviews exist, what head each covered,
whether a pending review stands — never the comment bodies. Bodies are read after this round's
findings are formed, for the same anchoring reason the audit of the reviewer's own comments always
runs last: a reviewer who re-reads last round's arguments first finds what they already found. Two
sets of bodies are read first, because each is the developer's direction for this review rather than
an earlier round's verdict: the developer's pending notes on another author's pull request or in a
self-review that does not address, as
[Pending Notes on Another Author's Pull Request](#pending-notes-on-another-authors-pull-request)
argues, and, in a self-review that does not address, the comments the author already submitted, as
[The Author's Submitted Comments Are Direction](#the-authors-submitted-comments-are-direction)
argues.

A rewritten history is read through the interdiff. A rebase, a squash or any force-push can leave
the head the last review covered outside the current head's history, and then "the commits landed
since" names nothing real: the same lines may carry different content, a conflict resolution may
have changed code no new commit claims, and the diff against the old head mixes the base branch's
movement into the author's. Comparing each file's patch against the base, at the old head and at the
new one, separates the two, and the comparison has two outcomes:

- **A rebase alone starts no review round.** It changes no file's patch: the author moved the
  branch, not the change.
- **Otherwise the delta is the interdiff of the files whose patches changed**, and the round reviews
  and scores against it as it does any other delta, because what the author changed since the last
  review is still the question a later round answers.

One finding reaches past the delta: a serious bug the earlier round missed. A presented `blocking`
finding, with its reachable path to the failure, is raised on code the delta left alone, because a
defect that ships costs the same whether or not a reviewer overlooked it once, and a second round is
the last chance to catch it before merge. A `fix` or a `nit` never reaches past the delta: each
prices a cost the author can pay after merge, so raising one on code the reviewer already passed
moves the target without protecting anything.

Nits carry a higher bar on a later round, and the bar depends on where the nit would land:

- **Code an earlier round of the same reviewer already covered takes no `nit`**, whether that review
  approved or requested changes, and whether or not its approval was since dismissed. Such code is a
  file unchanged since that review, or a line the delta left alone. The reviewer had their chance at
  that code, and a nit arriving on the second pass tells the author the target moved rather than
  that the code got worse.
- **On the delta itself a `nit` is raised only where its cost is concrete** rather than a preference
  the first round would have let pass: an author answering a second round wants to know what still
  stands between them and a merge, and a fresh crop of taste buries it.

The narrowing is per reviewer. Another reviewer's rounds do not narrow this one, so a reviewer new
to the pull request reviews it as a first round whoever reviewed it before — what someone else chose
to comment on is no evidence about what this reviewer would have.

A pending review changes the mechanics rather than the posture. GitHub holds one per user per pull
request and rejects a second, so a pass that finds its own pending review absorbs it — the surviving
drafts fold into the current round on the reviewer's choice — instead of colliding with it at
submission or silently discarding work the reviewer already drafted. A pending review that holds the
developer's own notes is never absorbed, because folding their words in as they stand would publish
them as the session's findings with nobody having tested them. The notes are handled by the steps
[The Developer's Pending Notes](#the-developers-pending-notes) sets out instead: addressed in a
self-review that addresses, and otherwise woven into the review, each held to a finding's bar.

## The Developer's Pending Notes

The developer's pending notes are the comments and body of their own pending review that the review
pipeline did not write. What a session may do with them follows whose pull request holds them,
because the same words are a request to the session on the developer's own pull request and the
developer's own review of the change on another author's. On either, the session handles them the
first time it sees them, without being asked.

### The Developer's Pending Notes Are Feedback in Self Mode

On a pull request the developer opened, or one they named a takeover of, whatever mode the review
runs in, the comments and body of their own pending review are notes to the session. Authorship
decides this, so a `--peer` review of the developer's own pull request takes these steps for its
notes. The developer read the diff, marked what should change and left the marks where only they can
see them. Those notes are feedback to address, the same as a reviewer's thread, and the session
handles them the first time it notices them, in a self-review that addresses or an addressing pass,
never stopping to ask about them there, because a note already is the developer's request and a
question back would make them restate it. Notes the state check finds beside any other work follow
the `own-notes` policy of [After a Push](./after-push.md), since the developer set that policy for
work that was not asked to address feedback.

A self-review that may not address weaves them in instead, as
[A Self-Review That Does Not Address Weaves the Notes In](#a-self-review-that-does-not-address-weaves-the-notes-in)
argues.

The notes also block the work if they stand. GitHub holds one pending review per user per pull
request, so while the developer's stands, the session can neither post its own review nor reply on a
thread, and `submit-review` reports `own-notes-stand` rather than absorb words that are not its own.
Clearing them is therefore the first thing a self-mode pass does once it finds them, in an order
that loses nothing:

1. **The notes are saved first**, every note's full text with its path and line, and the review
   body, under `.store/.data.local/`, because a deleted pending comment cannot be recovered. On a
   taken-over pull request the notes are read from the pending review itself, since the feedback
   collector lists them only where the developer opened the pull request.
2. **Each note is addressed**: fixed, confirmed as already addressed at the head, answered where it
   is a question, or declined with a reason.
3. **A note only the developer can settle is carried**: its text goes verbatim into the session's
   own posted review as an open inline item with its question, and its thread stays unresolved. The
   decision stays visible and waits for the developer without holding up the rest of the pass.
4. **The pending review is discarded** with the gated `deletePullRequestReview` mutation once every
   note is addressed or carried. Where the review also holds comments the review ledger claims for
   the pipeline, the notes are deleted one by one instead, and the review is left for
   `submit-review` to absorb. The deletion needs no separate approval: the notes are saved, each one
   has an outcome, and the developer asked for the work.
5. **The session's own review posts**, and the fixes and replies follow as usual. Where the work
   would post no review otherwise, a comment review carries the carried notes alone.
6. **The report lists every note** with what was done, or its answer.

The fixes the notes call for are committed locally and pushed only once the review has posted. The
review is anchored to the pinned head, and a push before it lands would move the lines its inline
items point at.

#### A Self-Review That Does Not Address Weaves the Notes In

A self-review does not address where `--no-address` was given, where the developer said to change
nothing. Such a run cannot take the addressing steps: it may fix nothing, so a note to fix has
nowhere to go, while the notes still block the post, so the steps would leave it only to stop and
ask. A review the developer asked for would then end with nothing posted, because of words they
wrote themselves.

The run therefore weaves the notes in as a review of another author's pull request does: it saves
them, classifies them, hands them to the lead reviewer as focus areas, and carries each into the
review in a finding's shape before deleting it just before the post. One thing differs. On another
author's pull request a note the review changes or drops goes back to the developer, because the
review would otherwise put words in their review they did not write. On their own pull request every
note posts: an amended note says what the review corrected and why, an answered question carries its
answer, and a note the review could not establish posts marked questionable with the reason. None of
those outcomes needs a question, because each leaves the developer's point on the pull request
beside what the review found, for them to act on when they address the review.

Under `--no-comment` nothing posts, so nothing gives the notes a home, and they stay standing.

#### The Author's Submitted Comments Are Direction

In the same run, the comments the author already submitted on their own pull request, which the
pipeline did not write, are read the same way: as direction for the review, listed in the notes file
marked as submitted and investigated by the lead reviewer. They differ from the pending notes in the
one respect that decides the rest: they are already on GitHub, where other reviewers may have read
and answered them. The session therefore never edits, deletes or resolves one itself. What the
review finds about one reaches the author as a reply on its thread, as the rest of this page sets
out, and a point the review only confirms needs nothing posted. Unanswered feedback never stops the
post on the developer's own pull request, because `submit-review` posts over it and reports the
items, so the review always completes.

Whether the audit's proposals about those comments reach the developer turns on why the run does not
address. Where `--no-address` was given or the developer said to change nothing, no proposal is put
as a question or applied, since either would change a conversation the developer barred the run from
changing, and the report lists each proposal for later.

### Pending Notes on Another Author's Pull Request

On another author's pull request the notes are the developer's freeform review of that pull request,
so every review flow weaves them into the review it prepares, unasked, the first time it sees them.
The requirements (the three fresh reads of the pending review, the three kinds of note, the `Notes:`
line and the `## Notes` report, the five outcomes and the deletion order) are the section of the
same name in `.rule-library/workflow/code-review/re-review-rounds.md`, and all of them but the
outcomes bind a self-review that does not address too. This section argues four of them: the default
itself, the bar a note is held to, which outcomes go back to the developer, and when a note is
deleted.

#### Why the Pending Notes Are Woven by Default

Three facts make the weave the default rather than something the developer asks for. The notes are
the developer's own review of the pull request, and a review the session prepares for them is the
same review, so it carries what they marked. That review cannot post while the notes stand, because
GitHub holds one pending review per user per pull request and `submit-review` refuses the run with
`human-notes-pending`. And a review that ignores the notes drops what the developer already saw, so
the author never hears a point the developer had raised.

A question about whether to weave the notes, or whether to delete them, would only ask the developer
to restate what the notes already say. That is why `human-notes-pending` is the signal to weave the
standing notes and run again, and why the pending review is read afresh when the review starts,
after it is composed and before `submit-review` runs: a note added while the reviewers ran is woven
like the rest rather than found at submission.

```text
Correct: nobody asked for the weave, and the session weaves the notes and puts only the changed
ones to the developer.
  "Review the retry-budget pull request."
  -> Saved 3 notes. Carried the ask on `retry.ts:40` as a fix, and merged the remark on `cache.ts`
     into f2; both notes are deleted. The question on `index.ts` is answered: the guard is
     reachable only from tests, so nothing posts for it. That note stands until you confirm.

Disallowed: the session leaves the notes standing, or asks whether to weave or delete them.
  "Review the retry-budget pull request."
  -> "Your pending review holds 3 notes and blocks the post. Weave them in, or delete them?"
```

Reading the notes before the review forms looks like the anchoring that keeps earlier comments out
of the reviewers' prompts, and it is not. An earlier round's comments are a verdict this round has
to reach again on its own, while the notes are the developer's direction for this round, as a
`--look-at` focus is. So the notes reach the lead `pr-reviewer` as focus areas on its `Notes:` line,
and its report returns one ruling per note in its `## Notes` section.

#### Why a Pending Note Is Held to a Finding's Bar

A note is the developer's first read, written before anyone traced its mechanism, so it carries the
risk of any point formed in passing: a hazard the code already closes, or a cost no input reaches.
Posting it as written would put a claim nobody tested into a review whose every other item passed
the bar [A Finding Must Have Reachable Harm](#a-finding-must-have-reachable-harm) sets. The lead
reviewer therefore reads the code each note names and rules on it as it would on a finding of its
own, and a note is never taken as established for being the developer's. A note that holds is
formalized rather than pasted, gaining the badge, the rung and the mechanism every other item the
author reads carries.

The kind of a note tells the reviewer what the ruling answers. An ask makes a claim to test, a
question asks for an investigation whose answer may leave nothing to post, and a remark is weighed
like any other observation.

#### Why a Changed or Dropped Pending Note Goes to the Developer

The notes are the developer's words, so whether the session may settle a note alone depends on
whether its outcome keeps them. A carried or merged note reaches the author with the developer's
point intact, put into a finding's shape, and needs no question. An amended, answered or left-out
note is one where the review's investigation disagreed with the developer in part or in whole, and
settling it silently would put words in the developer's review they did not write, or take out ones
they did. Each therefore goes to the developer in the presentation, with the evidence and a
recommendation, and the developer's answer settles it.

A finding the developer leaves out of the post in the peer close is the same decision made from the
other side, so the note that finding carried is left out on their word.

#### Why a Pending Note Is Deleted Only Just Before the Post

A deleted pending comment cannot be recovered, so every note is saved first, with its kind and its
outcome recorded beside it, and a note is deleted only once its words have somewhere else to live.
For a carried or merged note that place is the review that posts, and the composed items file is
local scratch that the developer's close can still empty: a close that posts nothing, or a finding
the developer leaves out, would otherwise lose the note with nothing posted in its place. For an
amended, answered or left-out note the place is the developer's answer, since until then nobody has
settled what becomes of the words. A note still waiting on that answer stands and holds the post:
the question is put, and the note is never deleted to clear the way.

Each note is deleted on its own, immediately before `submit-review` runs, rather than the whole
pending review at the end, so a note still waiting is never swept away with the ones that are done.
The empty review goes last, unless a comment the review ledger claims keeps it for `submit-review`,
and a body note still waiting keeps it too, because GitHub deletes a review's body only with the
review. None of these deletions asks first, because the save and the settled outcome are the
safeguards a question would have stood in for, and the final report lists every note with its kind,
its outcome and the path of the saved file, so nothing the developer wrote goes unaccounted.

## Another Reviewer's Finding Is Not Raised Twice

A pull request with several reviewers accumulates overlapping findings, and the second copy of a
point is pure cost: the author reads it twice, answers it twice, and resolves two threads for one
change. Before publishing, every other reviewer's submitted comment is read, and each of this
review's findings is checked against them. What this review has to add decides what becomes of the
finding:

| This review                                                                                              | The finding                                                                                                                                      |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Has nothing of meaning to add to a point already made                                                    | Becomes a reply on their thread, never a rewrite, unless the developer confirms leaving it out                                                   |
| Can extend the point (a mechanism the other reviewer did not state, a concrete fix, more affected sites) | Becomes a reply on their thread ("Elaborating on this point: ..."), or an inline comment that opens by crediting the summary remark it builds on |
| Believes the point is wrong                                                                              | Earns a refutation reply, held to the same reachable-harm bar as a finding of our own                                                            |

Disagreement and elaboration are both welcome; a second thread for one point is the one move that
adds nothing. A finding with nothing to add still is not dropped on this review's own judgment: as a
reply on the existing thread it costs the author no second thread, and the developer, shown it per
[A Review Posts Every Finding It Formed](#a-review-posts-every-finding-it-formed), can still leave
it out.

## The Reviewer Resolves the Thread

A review thread is closed by the reviewer who opened it. The states an answered thread moves through
(open, addressed as fixed, declined or deferred, and resolved) and how each answer is replied to are
[Feedback Classification](./feedback-classification.md)'s, so this page does not repeat them.

Once the code a thread asked for has changed, its reviewer resolves it — on the re-review round that
scores it applied, in the same pass that posts that round's comments. A thread scored partial or
open stays unresolved, and so does one the author declined, until the reviewer accepts the decline
in a reply.

The author never resolves a human reviewer's thread, including one they fixed. The two halves of a
thread belong to different people: the reply naming the commit is the author's, and resolving is the
reviewer's judgment that the commit answers the point. An author who resolves the thread has made
that judgment on the reviewer's behalf, and the reviewer, finding it closed, either reopens it to
check or trusts a claim nobody tested.

```text
Correct: the author answers, and the reviewer closes the thread on the next round.
  Author:   "Fixed in 4f2c1ab — the cursor is read after the null check now."
  Reviewer: resolves the thread on round 2, which scores it applied.

Disallowed: the author resolves the reviewer's thread, so nobody has judged whether the fix answers
it.
  Author:   "Fixed in 4f2c1ab." — then resolves the thread.
```

A thread from an automated reviewer — Copilot, or another bot or agent — is the exception. Nobody
comes back to judge it, so a thread left for its reviewer to resolve would stay open forever, and
the author resolves it once it is addressed.

A self-review's thread is the other case where the two halves meet in one person. The reviewer who
would judge the fix is the author who made it, so waiting for a reviewer would wait forever. Its
session resolves a fixed thread after the reply naming the commit, and leaves a declined one open
beside its reasoning, because a decline is the half another reviewer may still want to argue.

Leaving resolution to the reviewer buys a checkbox that means something. A resolved human thread
says its reviewer is satisfied, so a later round, a second reviewer or anyone reading the pull
request can trust it rather than re-reading every thread against the code. The re-review round's
scoring still reads the delta rather than the checkbox, because a rule nothing enforces is one an
author will occasionally break.
