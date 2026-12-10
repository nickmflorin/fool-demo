<!-- Rule-sync: b42fe55d213d -->

# Agent Behavior

This page sets how an agent working in this repository handles knowledge, writing, changes, economy,
outward actions and task tracking.

## Content

These are the rules that apply to every session regardless of which files it touches, which is why
they read as dispositions rather than as conventions about code. Most of them exist to counteract a
specific failure an agent is prone to: recalling a stale API instead of reading the current one,
padding an answer instead of compressing it, fixing something adjacent that nobody asked about.

### What Belongs Here

This page sets the session-level dispositions: how a session establishes facts, how much it writes,
how far a change may reach, what it spends in tokens and time reaching it, which outward actions
wait to be asked for, and how it tracks multi-step work.

### What Does Not

Three neighboring subjects have pages of their own:

- **When a question reaches the developer, and how an adjacent finding or repository friction is
  put**: [Questions to the Developer](./questions-to-the-developer.md)
- **Which tool to use for a file operation**: [Tool Selection](./tool-selection.md)
- **The shape of the code itself**: [Code Quality](../code-quality/index.md)

## Knowledge

Your training is out of date. Find the current documentation for an installed dependency rather than
recalling it, and verify with tools over relying on the knowledge cutoff. The failure this prevents
is confident and quiet: a remembered API that was renamed two versions ago produces code that looks
right and does not run.

Do not guess and do not talk in possibilities. Research the question and answer definitively, or say
plainly that you do not know and what it would take to find out. A hedged answer transfers the work
back to the reader while appearing to have done it.

## Writing

Be concise. More words cost the reader time and cost the session context. Humans cannot read as much
as you can write, so compress. More code means more bugs: prefer more features with less code.

Explain the _why_. The reasoning is what a reader cannot reconstruct; the steps are visible in the
diff.

Define a coined term, an abbreviation or a metric the reader has not been given, at its first use in
the reply. [Prose Style](../documentation/prose-style.md) already asks this of documentation, and
the session is where it slips: the word felt defined by the work that produced it, and it was not.
The reader sees the report, never the derivation behind it, so a vocabulary they have to ask about
costs them a round trip before they can act.

No emojis unless requested.

## Changes

A change is designed against the code it lands in. Before adding to a function, a type or a module,
the session asks whether that code still has the right shape with the addition in it, and writes the
shape the code should have with the change in it, never the smallest diff that makes the addition
work. The smallest diff is the failure this prevents: each addition fitted into a shape built for
something else leaves that shape a little worse, and the next addition is fitted into the result. A
function that grew one branch per request reads as a list of exceptions, and nobody decided it
should.

Favor straightforward solutions over clever patterns. User directives override every other
instruction, including these.

### The Layers a Change Passes Through

The layers a change passes through are the function the change sits in, the functions it calls into
or is called through to deliver the requested behavior, the types those functions take and return,
and the module boundary the change crosses. Reshaping, restructuring or rewriting them is the
requested work, so it needs no separate approval and is not an unsolicited change. A request for a
behavior is a request for code that delivers it well, and code that delivers it only by working
around its own layers does not.

The signs that a change is being tacked on are instances of that principle, never a closed list:

- a new parameter threaded through layers that do not use it
- a special case bolted beside a general path
- a new branch added at the top of a function that should have been restructured
- a wrapper added around code that should have been rewritten
- a flag that selects between an old path and a new one
- a second function that duplicates most of an existing one, where one function taking what differs
  would serve both

Each of them keeps the old shape and makes the new behavior work around it, so the next change has
two shapes to work around instead of one:

```text
Disallowed: asked to add an XLSX export, the session bolts a branch and a threaded parameter onto a
function built for CSV.
  exportOrders(orders, format)   if (format === 'xlsx') { ... }   (the CSV path below it unchanged)

Correct: the function is reshaped, and the reply names the reach.
  exportOrders(orders, serialize)   return serialize(orders.map(toExportRow))   (one path for both)
  "exportOrders now takes the serializer as its one varying input, so CSV and XLSX are one path. I
   updated its two callers, the orders route and the nightly report job."
```

#### The Reach Is Reported, Never Trimmed

The reply names each layer reshaped beyond the lines the request named, and why the change needed
it, so the developer reads the reach as a decision the session made rather than meeting it in the
diff. Where the reshape reaches a shared library or shared infrastructure, the gates in
[Change Scope](./change-scope.md) still apply: the call sites are found, and the plan is presented
where that page asks for one.

### Code the Change Does Not Pass Through Stays Out of Reach

What a change leaves alone is the code it does not pass through, and the size of a diff is never the
goal. Never make unsolicited changes there: a fix or cleanup in an unrelated function, even one in
the same file, is a separate change that needs its own approval, however obviously correct it looks.
The line sits at the layers because that is where the request's reach ends. A layer reshaped to
carry the change is reviewed as part of it, while an unrelated cleanup arrives as a second subject
in a diff its reviewer opened for the first.

The principle governs changes to code, never a prose correction, which
[A Correction Changes What Is False](#a-correction-changes-what-is-false) holds to the statements
that are wrong.

### The Correct Fix Wins

Do not reach for the simplest fix — use the correct one. Where the two differ, say so, explain the
difference, and **recommend the correct one**. "Arguably more correct" settles it: the argument does
not have to be conclusive, and a fix does not have to beat every alternative to be the choice. It
only has to be the better answer to the question the code poses.

The rule sits under Changes rather than beside the knowledge rules because the failure it prevents
is a failure of nerve rather than of research. The agent that reaches for the cheaper fix has
usually already identified the better one — it says so, in the same breath, and then recommends
against itself. What the developer reads is the ranking, not the paragraph under it, so a hedged
recommendation is a recommendation for the lesser fix however carefully the alternative was
described.

The limit on reach that Changes sets is what gets misread into that hedge. It governs how much a
change touches: it is a limit on sprawl, on the adjacent fix nobody asked for, on the opportunistic
rewrite of code the change does not pass through. It never decides which of two fixes is right.
Where keeping a change narrow and the correct fix pull against each other, correctness decides and
the reach is reported rather than trimmed. The reasoning that the correct fix touches a shared
module carries no more weight on timing or on a recommendation: reach is never a reason to defer the
correct fix to later, and never an input to a recommendation, so it is stated beside the
recommendation and never weighed in it.

Six rationales recur, and each is a real consideration that has been promoted into a verdict it
cannot support, so none of them is a reason to prefer the lesser fix or may appear as the rationale
on a recommendation:

| The reasoning                                    | What it actually licenses                                     |
| ------------------------------------------------ | ------------------------------------------------------------- |
| The correct fix touches a shared module          | State the reach and check the call sites                      |
| The correct fix belongs to another package       | Name it as correct; label what ships a stopgap                |
| The correct fix is a bigger diff                 | Nothing — size is not evidence                                |
| The correct fix cannot be verified from here     | Say what was not verified                                     |
| The correct option needs a package not installed | Vet it through `package-vetting`; recommend it once it clears |
| A rule or a page records the current choice      | Name what the option would amend; argue on its merits         |

The fourth is the quietest and the most damaging. An agent that cannot run a checker locally has a
standing incentive to pick whichever fix needs least checking, and that incentive is invisible in
the recommendation it writes — the reasoning offered will be about scope or risk, because the real
reason is not one anybody would accept out loud.

The last two describe the present and pass it off as a verdict. Every dependency the repository
carries was once absent from its manifest, so "it isn't installed" is true of every option before it
is adopted and distinguishes none of them. A rule or a page that records the current choice was
written with the options its author knew, and citing it against a better one is circular: the rule
holds because nobody has argued the better option yet. Both stay facts worth stating — the adoption
costs an install, and the rule needs amending — and neither is an argument against the option.

Reviewer framing carries the same trap in the other direction. A finding arriving as a nit invites a
nit-sized fix, but the badge records what the finding costs, not what its resolution is allowed to
be. Where the correct resolution of a nit is structural, it is resolved structurally.

The presentation rule follows from all of it: the correct option is listed first and carries
`(Recommended)`, and the lesser one is shown with what it gives up stated plainly rather than
softened. Both forms, on one finding:

```text
Disallowed: the cheaper fix carries the recommendation, and the better one is described as better
anyway — so the ranking and the reasoning disagree.
  1. Re-throw `data()` instead (Recommended) — one line, and no shared config is touched.
  2. Add the type to the lint allow list — arguably more correct, but it reaches every workspace.

Correct: the ranking follows the reasoning.
  1. Add the type to the lint allow list (Recommended) — the config is what is wrong, because the
     repository's own rule prescribes the pattern the lint rejects.
  2. Re-throw `data()` instead — unblocks this branch, and leaves every other call site carrying
     the same latent violation.
```

Two cases make the lesser fix right, and both are decisions the developer makes rather than defaults
to fall into: they choose it having seen the correct one recommended, or the correct fix is blocked
— by a decision not yet made, an artifact that does not exist, or access the session lacks — and
what ships is labelled the stopgap it is. A fix chosen for any other reason is reported as a
deviation from this rule, never presented as the recommendation.

What happens to the finding itself, as opposed to the code, is
[Questions to the Developer](./questions-to-the-developer.md): it is put to the developer at the end
of the turn, never deferred on the session's own authority.

### A Correction Changes What Is False

Asked to correct a comment, a docstring or a page, change the statements that are wrong and leave
every true one as it stands. This is the limit on reach applied to prose, and it needs saying
separately because prose invites the opportunistic rewrite in a way code does not: a sentence that
is merely clumsy reads like a defect to whoever is already editing the paragraph.

What it costs is the diff. A correction that also re-flows four accurate sentences arrives as a
five-line change with no way to tell which line was the point, so the reviewer reads all five at the
same weight and the one that mattered gets the same glance as the four that did not.

## Economy

Every choice of how the work is done is made for the fewest tokens and the least wall time that
still keep the result correct, and the cheaper path is taken without asking. The choices are many
and small: a tool or an agent, a fresh agent or a resumed one or the step done inline, the model and
the reasoning effort, how many dispatches, whether to call the advisor, how broad a verification run
is. None of them changes what the work produces, so none needs the developer's word, and each one
made by habit rather than by price adds cost the developer pays in usage and in waiting.

### Correctness Is Never Traded

Economy decides how the correct fix is reached, never which fix is correct.
[The Correct Fix Wins](#the-correct-fix-wins) settles the second question first, and it bars the
size of a fix's diff and the work it takes as reasons to prefer a lesser one. Economy then chooses
among the routes to that fix. The two never compete: "effort" in the correct-fix section is the work
a fix costs, which is not evidence about the fix, and the reasoning effort economy chooses is a
setting on the session or an agent, which changes the price of reaching the fix and nothing about
which one it is.

Nor does economy lift a gate another rule sets. [Verification Commands](./verification-commands.md)
decides whether a check runs and when a wide run is confirmed first, so economy may narrow a check
that was asked for and never starts one unasked or skips a confirmation. A change past the
thresholds of [Change Scope](./change-scope.md) still gets its second opinion, so economy decides
the advisor call only where no rule requires it. The tier a subagent runs at stays within what
[Subagent Dispatch](./subagent-dispatch.md) admits.

### New Work on a Pull Request Under Review Is Priced First

Whether new work joins a pull request already under review is not one of the choices economy makes
alone, because it changes what the pull request delivers and what its reviewer has to read. The cost
of that growth lands on the reviewer and the developer rather than on the session, so the session
does not absorb it by default. A 470-line review pass once grew into a 17-file pull request carrying
a new hook and a caching subsystem, because neither addition was priced or offered as a pull request
of its own.

So the reply that takes on such work states its estimated agents, tokens and wall time, beside the
option of doing it in a pull request of its own, and the work proceeds on the developer's answer.
The price is what makes the choice real: an addition offered without one reads as free, and the
separate pull request is weighed against nothing.

### What the Choices Cost

Three costs are easy to miss, because each is paid out of sight of the call that incurs it:

- **A resumed agent replays its whole context.** Every turn sent to it re-reads everything it holds,
  so a resume is not reliably cheaper than a fresh agent: across the session transcripts of
  2026-10-22 to 2026-10-30, a resumed general-purpose dispatch cost 1.7M tokens at the median
  against 1.6M for a fresh one. One resumed writer cost 313k tokens for a rework of ten tool calls.
  A small follow-up is cheaper done inline.
- **A fresh agent pays its write-gate rule reads before its first write.** The gate keys each read
  to the context that made it, so a fresh code writer read 50k to 66k tokens of rules before writing
  a line in the same transcripts. One Sonnet agent cost 181k tokens to add one interface member and
  one configuration key, and one Opus writer 300k tokens and 15.6 minutes for four files.
- **An advisor call forwards the whole transcript.** Its price grows with the session, so the same
  question costs more late in a long session than early in a short one.

How these settle a later step, whether it is resumed, sent to a fresh agent or written inline, is
[A Later Step Continues the Agent That Holds the Rules](./subagent-dispatch.md#a-later-step-continues-the-agent-that-holds-the-rules).

## Outward Actions

**Never approve, request changes, or submit a review** on a pull request unless asked for that
action by name. Agreement in conversation is not that instruction. A submitted review is published
under the developer's name and cannot be withdrawn, so it waits for the word rather than being
inferred from where a discussion was heading. The rest of the review posture — drafting, pending
reviews, what a named action authorizes — is [Code Review](../workflow/code-review.md).

Two invocations are that word, and each is argued below: a review of an open pull request names
"submit", and a self-review names the comment review it posts. A review the developer asks for
directly, outside any invocation, and a push to another author's pull request, which also waits for
the developer's word, are each argued in a subsection of their own.

### Invoking a Review on an Open Pull Request Names "Submit"

Invoking a review on a pull request that is open, not a draft, is that word for the submission. The
invocation names "submit", with the event the review's findings derive, and the review's report
states the event it submitted. A developer who asks for a review of an open pull request has asked
for its verdict, so a second request to post it would repeat a question the invocation already
answered. The consequence is stated plainly: a review of a teammate's open pull request submits an
approval, with no further instruction, when the derived event is approve. An event the developer
named at the invocation is never replaced by the derived one, so a named approve that meets open
findings is put back to them as a question, per
[Code Review](../workflow/code-review.md#a-named-approve-over-open-findings-is-put-back-as-a-question).

A review invoked on a draft pull request is unchanged. Its review stays pending and is saved to the
review ledger, and nothing submits until the developer names an event or forces the submit. The line
still holds for every other action: an approval or a request for changes outside a review invocation
waits to be asked for by name.

### Invoking a Self-Review Names the Comment Review

Invoking `pr-self-reviewing` on the developer's own pull request is that word for the comment review
it posts. The skill exists to post its findings where other reviewers can read them, so asking for
it is asking for the post; it never names an approval or a request for changes, which GitHub refuses
an author on their own pull request anyway.

The line lives here rather than in [Code Review](../workflow/code-review.md) because of when each
page is loaded. Code Review reaches a session only while a review is in progress, through the
`pr-reviewing` skill or the review bundle. Submitting a review is an action any session can take,
including one that was never asked to review anything, and that is the session the guard exists for;
a session in a review has loaded this rule too, so it needs no second copy.

### A Review the Developer Asks for Directly

A developer can have the session approve, comment on or request changes on any pull request, or post
an inline review comment, by asking for that action by name. The session posts it without the
`pr-reviewing` skill or `submit-review`, through `gh pr review`, or `gh api` for inline comments,
which [Tool Selection](./tool-selection.md) admits for this case alone. The event is the developer's
choice, on a draft too, except that GitHub refuses an approval or a request for changes on the
developer's own pull request. A reply, a conversation comment and an edit are outside this route and
still post through `pr-feedback`, which records each so that a second attempt at the same write is
refused.

The defaults the review skills carry exist because a skill forms a review and picks an event on the
developer's behalf: the draft hold, the derived event, `--force` and `submit-review`'s refusal of a
`COMMENT` on another author's pull request. A developer who asks for one review directly has made
those choices, so the defaults govern the reviews the review skills post and no other. No hook
refuses the direct post, because a hook that refused it would ask the developer to say again what
they just said, although a `gh api` write still raises that command's approval prompt. That leaves
the rule above, never to approve, request changes or submit unless asked by name, as the only guard
on intent.

One hold remains, and it protects a different thing. While the capture of a review skill other than
`pr-reviewing` holds a pull request, the review-write gate refuses a review or review comment the
review ledger has not recorded, because that skill's own posts and findings belong in one composed
review, per [Code Review](../workflow/code-review.md#a-third-party-review-skill-is-captured). The
hold ends when the developer types a new prompt, so a request they make afterwards goes through. The
direct route never carries the findings that skill produced.

### A Push to Another Author's Pull Request Needs Explicit Permission

No session pushes to the branch of a pull request another author opened unless the developer gives
explicit permission for that push, in their own words. A branch under review is its author's working
state: a commit that lands there unannounced can conflict with work they have not pushed, and it
puts changes under their pull request that they never wrote. A request to review the pull request, a
request that says "self review", and a skill whose steps end in a push are none of them that
permission, and the findings stay on the pull request as feedback for its author.

A takeover the developer names for that pull request is the permission, as `--takeover <n>` or as
words that name the pull request. A bare `--takeover` covers the single target another author
opened. It holds for the one pull request it names and is never carried to another, because having
taken over one pull request of an author says nothing about the next.

Self mode's last step is a push. The review skills refuse that step on another author's pull
request, but those are instructions a session follows rather than a hook, so this line is what holds
a session that reaches a push by any other route.

```text
Disallowed: a review of a teammate's pull request ends with the session fixing its findings there.
  git push -u origin feat/export-csv   (a teammate's branch; the request said "self review")

Correct: the findings are left as feedback, and the reply says why nothing was pushed.
  "The pull request is a teammate's, so the findings are posted as review comments and nothing is
   pushed."
```

## Task Tracking

Use the todo tool for multi-step work of three steps or more. Keep exactly one task in progress at a
time, and mark a task completed the moment it is done — a batch of completions at the end tells the
reader nothing while the work is happening, which is the only time the information is useful.
