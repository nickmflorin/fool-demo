<!-- Rule-sync: aee9934a2ae6 -->

# Feedback Classification

A review item is a finding, a question, a note or a proposal. A finding or a question cites its
property answers with evidence, is attributed to one classification tag, and takes its rung from
those answers rather than from the reviewer's judgment of the whole; the open items decide the
review's event, every finding and question gets a reply, and nothing merges while one is open.

## Content

A review is only as useful as the agreement between what it says and what happens next. This page
argues for a review vocabulary in which two reviewers who see the same code reach the same rung, the
same event and the same expectations of the author's answer.

### What Belongs Here

This page sets what a review item is, the properties it cites, how those properties decide its
severity, how the set of items decides the review's event, and the states a finding or a question
passes through until it closes.

### What Does Not

Two neighboring subjects have pages of their own:

- **What a finding shows before it is raised, how it is refuted and worded, and how a review is
  posted and submitted**: [Code Review](./code-review.md)
- **When a question reaches the developer at all**:
  [Questions to the Developer](./questions-to-the-developer.md)

## The Values Live in Code

The rungs, the badges, the property answers, the grid, the floors, the `affects` caps and the
classification registry are declared as typed constants in `tooling/monorepo/src/config/` and in
`tooling/monorepo/src/model/github/reviews/feedback/`. The rule names those files rather than
copying their lists, because a table that restates a typed constant drifts the first time the
constant changes and nothing compares the two. What the rule does carry is what the constants
cannot: what each answer means, what evidence selects it, and the order the adjustments run in. The
code enforces the rule and the rule documents the code, so a reviewer reading either one reads the
same model.

## The Severity Ladder

The ladder has three rungs. Each answers one question an author asks of a comment: whether it stops
the merge, and if not, whether it can be argued away.

| Rung       | What it rests on                                                                    | How it closes                                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `blocking` | A concrete failing path, a request from the developer or another serious defect     | Only when it is fixed                                                                                                                                                             |
| `fix`      | A real cost, so where it rests on `repo` or `request` authority it requests changes | The author fixes it, or declines it on one of the three grounds [Code Review](./code-review.md#a-decline-rests-on-one-of-three-grounds) sets, with reasoning the reviewer accepts |
| `nit`      | Something small and real                                                            | The author fixes it, declines one that carries a mechanism on one of those grounds, and answers one that is preference alone any way; it never touches the outcome                |

No rung exists below `nit`. An alternative that is not better than the code is not raised at all, so
a fourth rung would only hold comments that should not exist. The reviewer may withdraw an item at
any rung, because a reviewer who learns they were wrong should not need the author's help to close
the thread.

A `fix` is never closed by deferring it to an issue alone, because an issue filed for later lets a
real cost leave the pull request unpaid with nothing tying it to the work that pays it. Where the
change genuinely belongs to the next pull request, that is one of the three grounds, and the reply
names the pull request rather than an issue.

## Review Items

A review item is one thing a reviewer raises on a pull request. Every item has a kind, and a finding
or a question is also attributed to one classification tag.

### Item Kinds

A question carries the rung its feared answer would earn. Were a question its own severity, a
question about possible data loss would sit below a nit, and the author would treat it as optional.
A note asks for nothing, so it sits off the ladder and never affects the outcome; giving it a badge
would make the author read a cost into an observation. A proposal, a suggestion to do something a
different way that the developer asked for on a peer review, carries no rung and no authority for
the same reason: it opens with `[⚪ proposal]` so the author reads it as an offer they may take,
decline or leave, and it never affects the outcome. [Code Review](./code-review.md) sets when one is
written.

Kinds sit beside the classification tag rather than inside it. A tag names a type of review that
should load a rule, such as `security` or `correctness.typing`, and a question about security is
still a security review's concern. Keeping the two apart is what lets a question inherit its tag's
band and floor.

### Classification Tags

A rule may carry several tags, because several review types should load it. A finding, however, is
about one problem, and the band that rates it has to be one band. Attributing the finding to exactly
one surviving tag of its rule gives that band: a sequential run of independent awaits is a
performance finding with a performance floor, while an unhandled rejection in the same rule is a
correctness finding rated from the grid.

The alternatives each fail on a real rule:

- **The widest band**: lets a naming nit be called blocking
- **The most severe band**: makes a pure aliasing finding request changes
- **The first-listed tag**: makes the rung depend on the order an author happened to write the tags
  in

A node's band can also be narrower than its root's, where one kind of finding under the root costs
more or less than the rest. `simplicity.complexity` takes exactly `fix`, because code harder to
follow than it needs to be is a cost every later reader pays, while the other simplicity tags stay
at `nit`. `documentation.bookkeeping` takes exactly `nit`: a plan's ticked item, landing note,
status cell, Files tree, or a rewording that changes no fact about the code or the design, is a
record of the work rather than a claim about the repository. That is why it never counts as
`documentation.truth`, whose floor would otherwise rate a stale checkbox like an untrue statement
about the code.

## The Properties an Item Cites

Every finding and question carries property answers for what it affects, its authority and its
verdict, and a defect also carries likelihood and impact. Each takes one answer from a fixed list,
apart from `affects`, which takes every value that applies, and the item names the evidence that
selects it.

A defect is a regression, a bug or unintended behavior, and the model that forms the item judges,
per item, whether it is one. Only a defect is rated for likelihood and impact, because only a defect
has a failure whose odds and consequence can be stated. A convention, style or organization item has
no failure to measure: asked for a likelihood, a reviewer invents one, and the grid then rates taste
as though it were risk. Such an item carries neither answer, and its comment shows a dash for each.

### Likelihood

"Every current call site is safe" describes the code as it stands, and the failure a review guards
against comes from the code as it will be: a new caller, a slower network, a retry, a second user at
the same moment. Likelihood therefore measures what lies outside the code. An assumption that only
the current callers happen to honor is `likely` to break, because nothing will complain when it
does, while an assumption a type, a test or a lint rule enforces is not a finding at all. The
answers are named triggers rather than percentages, because reviewers cannot reliably tell a 30%
chance from a 40% one but can agree on whether real use produces the input.

### Impact

Impact admits only a consequence two reviewers who disagree about style would still agree follows
from the code: a duplicate charge under retry, a checkout hook two seconds slower on every run, a
submit button that stops disabling during loading. Complexity, naming and duplication are real
concerns, and they still reach a review through a node whose band rates them, but they are no defect
and carry no impact, so they never borrow the weight of a failure.

### Affects, Authority and Verdict

Three further properties qualify the item. `affects` names who or what the problem reaches, every
value that applies: `user`, `cost`, `ci`, `workflow` or `codebase`. The values name distinct things
that no longer overlap, and one item carries every one that applies, because one problem can reach a
user and the CI bill at once, and a single answer would hide the second.

Authority is the property that decides whether the item can require a change, by saying what a
finding rests on. A `repo` finding rests on a rule or a lens landed on `main` or a check the
repository runs, and a `request` finding rests on the developer having asked for it in the review's
invocation; both may require a change. A `preference` finding rests on the reviewer's taste or a
convention not yet landed. It keeps the rung its consequence earns, so the author still sees the
cost, but it is left out of the event, because a reviewer's preference is not a standard the author
broke. It is still a finding or a question, never the `proposal` kind.

## The Rung an Item Takes

A rung chosen by feel varies between reviewers and between rounds of the same reviewer, and the
author cannot argue with a feeling. A rung computed from named answers can be argued: the author
disputes the likelihood or the impact, with evidence, and the rung follows. The grid follows the
shape of the Open Worldwide Application Security Project (OWASP) risk rating, where impact and
likelihood together set the risk.

### An Item That Is No Defect Starts From Its Authority

An item with no likelihood and impact has no grid cell, so its starting rung comes from its
authority: `repo` and `request` start at `fix`, and `preference` at `nit`. A non-defect therefore
never rates above `fix` on its own, because a broken convention is a cost to the code rather than a
failure. A violation of a committed rule is still at least `fix`, even where a band such as
simplicity's would cap it at `nit`, because the repository already decided the rule binds; a rule or
a lens that declares its own band explicitly overrides that, and so does a tag that holds against
the floor. `documentation.bookkeeping` is that tag: a plan's own bookkeeping breaks a committed rule
about plans without making anything in the repository wrong, so it stays a `nit`, though a floor
class the item lists, such as an untrue statement in documentation, still raises it. A defect keeps
the grid, and both then take the same band, request, floor and cap adjustments.

### The Adjustments Run in a Fixed Order

Six adjustments follow the starting rung: the source band, the developer's severity request, the
classification's allowed rungs, the always-fix floors, the developer-only cap and the
classification's floor. The order matters because each clamp can undo the one before it. The floors
run after the bands so that a narrow band can never push a measurable performance cost, an assertion
on an untrusted value or a violation of a committed rule down to `nit`. The developer-only cap runs
after them so that a defect whose every `affects` value is `ci`, `workflow` or `codebase` requests
at most a `fix`, unless it is critical, such as a build down for everyone; a defect that also
reaches a user or the bill is not capped.

The classification's floor runs last, because a node declares a floor for a kind of finding that is
never minor wherever it lands: a swallowed error, a branch over a finite type the compiler does not
check, an untrue statement in documentation. Applied any earlier, a band, a request or the
developer-only cap could still lower such a finding, and the tag would promise a floor the rating
did not keep.

### No Verdict Caps the Rung

Refutation decides whether a finding is proposed for leaving out, never how severe it is. A refuted
finding posts unless the developer confirms leaving it out, labelled as refuted, and it never counts
toward the review's outcome. A latent finding is rated by the grid with its likelihood assessed for
the path no caller takes today, and a contested or unrefuted one keeps its rung while saying plainly
what it is. Capping by verdict would rate a real, unenforced fragility below the cost it carries,
simply because no caller has hit it yet.

## How the Item Set Decides the Event

The event follows from the items rather than from a separate judgment: any open finding or question
of `repo` or `request` authority at `fix` or above requests changes, and otherwise the review
approves. A reviewer who wants to request changes therefore has to point at an item that earns it,
and a review that approves cannot be hiding a `fix` it raised. How the event is submitted, and when
a draft or a self-review holds it, is [Code Review](./code-review.md)'s.

## Why Every Finding and Question Is Answered

A finding or a question is `open` until the author answers it, `addressed` once the author has
fixed, declined or deferred it, and `resolved` once it is closed. Each addressed substate carries
what a reviewer needs to check the answer:

| Substate | What the reply carries   |
| -------- | ------------------------ |
| Fixed    | The commit that fixes it |
| Declined | Its reasoning            |
| Deferred | The issue that holds it  |

An answer without that evidence ("will do") leaves the reviewer to rediscover whether anything
happened.

Every finding and question gets a reply, a nit included, because a silent thread is
indistinguishable from a missed one. A note takes no reply and holds no merge, because it asks for
no action and never affects the outcome. A pull request never merges with an `open` finding or
question, because an unanswered one is a question the merge answered by default.

```text
Correct: the reply names the substate and what backs it.
  "Fixed in 4f2c1ab: the cursor is read after the null check now."
  "Declined: the value comes from our own enum, so the cast cannot see an untrusted value."

Disallowed: the reply closes the item with nothing a reviewer can check.
  "Good point, will do."
```

### Every Active Item Is Answered Before a Round Closes

An active item is a finding or a question raised in an inline thread, a review summary body or a
conversation comment addressed to the answering side, with no reply after its latest message. A note
is never one, since it asks for no action. No flow that answers feedback or re-reviews finishes or
reports a round complete over one, because a silent item cannot be told from a missed one at any
surface. A summary body or a conversation comment is the surface a pass most easily skips, because
it is not a thread, so the requirement names it beside the inline thread.

A reply that asks a question counts as a reply, and it is the one form of reply that leaves the
conversation open. Resolving the thread is not what makes an item answered; the reply is. An item
held for the developer's decision holds the round, and the report names the item and its question
rather than listing it as an aside, because an item listed as an aside is one nobody decides.

No flow posts over an active item either, apart from a review submitted on the developer's own pull
request, since holding that one would only delay it. A new pending review there is still held back
because GitHub refuses a thread reply while it stands, and a pending post over one already standing
goes ahead, since holding it back would reopen nothing. A re-review replies to every author reply
and question on its own threads before its review posts, acknowledging a fix, answering a question
or answering a decline, and a force argument never skips those replies. A review that posts over an
author's unanswered reply leaves silence as the reviewer's answer to it.

```text
Correct: the re-review answers the author's reply on its thread, then its review posts.
  Author: "Declined: the queue already caps the retries. Does that cover your case?"
  Re-review: replies "It does; withdrawn.", then posts its review.

Disallowed: the re-review posts its review over the author's unanswered reply.
  Author: "Declined: the queue already caps the retries. Does that cover your case?"
  Re-review: posts its review, and the author's reply is still the thread's latest message.
```

## What It Costs

The cost is the work of stating the property answers with evidence for every finding and question,
and of attributing each to one tag. In return, a disagreement about a rung becomes a disagreement
about a fact, which the evidence settles, and the event becomes a consequence of the items that
anyone can recompute.
