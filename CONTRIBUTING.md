# Contributing

This guide describes how a change gets from a clone to `main`, and how the people making those
changes work with one another. The second half is written down precisely because nothing enforces
it: no linter reports an unanswered review comment, and no pipeline fails because a disagreement
went unresolved.

Read the culture sections even if you have contributed to a hundred repositories. The git workflow
in this repository is ordinary and you will recognize most of it; the working agreements are the
part specific to us, and they are what make the mechanics pleasant rather than merely survivable.

## Preparing to Contribute

Install Node 24.15 or later and run `yarn install` from the repository root. The [README](README.md)
names the commands that test, typecheck, lint and run each workspace.

## Git Workflows

This section describes what a change carries as it moves through git, from the issue that justifies
it to the pull request that lands it, in five parts:

1. **Where the Rules Live**: the corpus every change is held to, and how two rules that disagree are
   settled.
2. **Work Tracking**: the issue and the milestone every change is attributed to.
3. **Branches**: how a branch is named.
4. **Commits**: how a commit is typed and sized, and what never goes into one.
5. **Pull Requests**: what the body carries, what runs before a push, and how a review is conducted.

### Where the Rules Live

This guide names the rules that govern the steps below, and it names only a few of them. The rest
live in one corpus, written three times over for three readers:

```text
docs/wiki/practices/<path>.md                      The argued form, for a person reading why
.rule-library/<path>.md                     The imperative form, which Claude Code reads
.github/instructions/<path>.instructions.md        Generated for Copilot, and never edited by hand
```

Start at [the practices index][practices] when you want to know whether a convention exists before
you invent one. A change to a rule edits the library file and the wiki page together, and
`yarn rules:build` regenerates the third copy.

When two sources of guidance disagree, [Rule Precedence][rule-precedence] settles it: a direct
instruction from whoever asked for the work, then the committed rules, then any local uncommitted
ones, then the official documentation for the installed version of a dependency, then the code
already in the tree. That last place surprises people. Much of this repository predates the rules,
so a pattern repeated across a dozen files is evidence of its age rather than a precedent to follow.

Three invariants reach every change, whichever file it touches:

1. **One version per dependency.** An external package shared by two or more workspaces is declared
   once in the `catalog:` section of `.yarnrc.yml`, per [Single Version Policy][single-version], and
   `yarn constraints` fails CI on a second copy.
2. **A shared library reaches every consumer.** A change to `@larder/units`, `@larder/pantry` or
   `@larder/node-lib` gates every workspace that imports it, so find the call sites before editing,
   per [Change Scope][change-scope].
3. **The three rule trees stay in step.** A rule edited in one tree and not the others is two rules,
   and `yarn rules:check` reports the drift.

### Work Tracking

Open no pull request without an issue, and leave no issue without a milestone. The reason is not
process for its own sake: work that lands attached to neither cannot be traced to a deliverable, and
the person who picks it up a year from now has to reconstruct the intent from commit messages
written by someone who has since moved on. An issue costs a minute to open and is the only durable
record of _why_ a change was wanted, as opposed to what it did.

The full rule, including what a closing keyword does and where the milestone comes from, is [Work
Attribution][work-attribution].

### Branches

Branch from `main`, named for the type of work and the issue it closes:

```bash
git checkout -b docs/1258-pantry-reference
```

### Commits

Use conventional commits. The type is a classification rather than a style choice, and it states
what the change did rather than how significant it felt:

| Type           | Means                                          |
| -------------- | ---------------------------------------------- |
| `feat`         | Functionality that did not exist before        |
| `fix`          | A defect in functionality that already shipped |
| `refactor`     | Restructuring that adds no functionality       |
| `chore`, `ci`  | Tooling, configuration, pipelines              |
| `docs`, `test` | Documentation and tests                        |

The table is the short form of [Work Attribution][work-attribution].

Commit each piece as it lands rather than assembling one commit at the end, and push the branch once
the set is complete rather than after every commit. A commit is a unit of review as much as a unit
of history: a reviewer who can read your change in five labeled steps will give you better feedback
than one handed a single commit touching forty files.

No commit carries a `Co-Authored-By` trailer naming an AI tool, and no pull request body carries a
generated-with footer. A tool that helped write a change facilitated it; the person who commits it
is accountable for it, and that accountability does not divide.

#### Secrets

Never commit a secret. That covers an API key, a token, a password, a private key or a credentialed
connection string, and it covers a `.env` file of any kind. What gets committed is `.env.example`,
carrying every variable the workspace reads with placeholder values. A variable added to a
workspace's configuration is added there in the same change, or the next person's environment is
missing it with nothing to say so.

A secret that does get committed is **rotated, not deleted**. Removing it in a follow-up commit
takes it out of the working tree and leaves it in history, where it stays readable, and if the
branch was ever pushed it has already been distributed. Treat it as compromised from the moment it
landed: rotate it at the provider first, then clean the tree, then say plainly what was exposed.

Nobody is in trouble for committing a secret. Committing a key is a thing that happens to careful
people on a Friday afternoon, and the only version of it that causes real damage is the one somebody
hides because they were embarrassed. Say it immediately and the team will handle it together. The
full rule is [Secrets][secrets].

### Pull Requests

A pull request is where a change stops being yours and becomes the team's. Most of what makes one go
well is decided before anyone reviews it, and this section covers that in three parts:

1. **Pull Request Body**: what the body states, and how it is written.
2. **Before Pushing**: the gates the repository runs, and the standard they stand behind.
3. **Pull Request Culture**: how a review is answered, and how a review is given.

#### Pull Request Body

The body states the problem, the change, and whatever a reader of the diff would otherwise have to
reconstruct: a constraint that ruled out the obvious approach, a migration that has to run first, a
behavior that deliberately did not change. It does not restate the commit list, which GitHub renders
directly above it and which goes stale the moment you push again.

Write the body for the reviewer you want. What they are least able to recover from the diff is what
you considered and rejected, so a paragraph naming the approach you did not take, and why, saves an
entire review round. The same is true of the things you are unsure about. Flagging your own doubt is
not a weakness in a pull request; it is the fastest way to get the specific attention you want.

Never hard-wrap a pull request body, an issue body or a review comment. Write each paragraph as one
long line and let GitHub wrap it: author-inserted breaks land mid-sentence at some viewport widths,
and any later edit re-flows every line below the one that changed, so a one-word fix arrives as a
rewritten paragraph. The full rule is [PR Descriptions][pr-descriptions].

#### Before Pushing

The repository runs its own gates, and `checks.config.mts` decides what each one runs.
`.husky/pre-commit` formats, lints and spell-checks the staged files, checks them against the rules
that govern them and, where the change touches a documentation page, runs the section structure
validator; `.husky/pre-push` runs the Git LFS guard and, on a push to a pull request open for
review, the typecheck. A machine turns more on (the suites at a push) in its own
`checks.config.local.mts`, and
[Check Schedule](docs/wiki/reference/workflows/checks/schedule/index.md) lists every cell. A commit
therefore runs no typecheck by default. What you write has to satisfy the type checker, the ESLint
configuration and the existing tests whether or not a gate ran them, so the gates are a safety net
rather than the standard. The standard is that you reasoned about correctness while writing.

Which checks are worth running by hand, and when each one earns its cost, is [Verification
Commands][verification-commands].

#### Pull Request Culture

Two expectations govern how a pull request is reviewed, and nothing enforces either of them:

1. **A Pull Request Is Mergeable Once All Review Is Addressed**: every comment gets an answer, and
   every answer gets acknowledged.
2. **Reviewing Is a Contribution**: a review names the harm, shows the replacement, and says what
   was good.

##### A Pull Request Is Mergeable Once All Review Is Addressed

Every inline comment gets a reply. A reply is not necessarily a code change: disagreeing with the
finding, explaining why the existing code is already correct, or deferring the point to a follow-up
issue all count. What does not count is silence, because silence leaves the reviewer unable to tell
whether they were wrong, ignored, or unread.

The expectation cuts both ways, and the reviewer's half is the half people forget. If you raised
something and the author answered it, close the loop: say "makes sense" and resolve the thread. A
pull request stalls far more often on unacknowledged answers than on unaddressed findings.

##### Reviewing Is a Contribution

Reviewing someone else's work is real work, and it is worth doing well rather than quickly. Three
habits make the difference:

1. **Say what the harm is.** A finding that names a concrete input, state or sequence that produces
   a wrong result is one the author can act on immediately. A finding that says a pattern looks
   wrong sends them hunting for a problem that may not exist.
2. **Show the replacement.** Prose describing a fix makes the author reconstruct it and guess at the
   parts the sentence left out. A two-line snippet turns the whole exchange into a comparison.
3. **Say what was good.** A review listing only defects misreports the change and trains the author
   to read every comment as an accusation. When someone makes a decision that will still be paying
   off in six months (a seam that holds as the code grows, a type that makes an invalid state
   unrepresentable), say so on the line that holds it.

Each habit is easiest to see beside the comment it replaces:

```text
Disallowed: a verdict with no harm attached, so the author has to find the problem first.
  This null check looks wrong.

Correct: the input that breaks it, and a question that leaves room for the author to know more.
  This branch looks unreachable when `session` is loaded by `loadSession`, which already throws on
  a missing row. Am I reading that right, or is there a caller that passes null?
```

```text
Disallowed: the fix described, so the author has to reconstruct it and guess at the rest.
  You should probably narrow the type before reading the field here.

Correct: the fix shown, so the exchange becomes a comparison.
  if (result.error !== undefined) {
    return renderUnavailable(result.error);
  }
  return renderTranscript(result.data);
```

```text
Disallowed: a compliment with nothing in it, which teaches nobody what to repeat.
  Nice work!

Correct: the decision named, and what it buys.
  Keying the lookup by the `Status` union means a new status fails to compile here instead of
  rendering an empty badge. That will save someone an afternoon.
```

Be clear about what is blocking and what is not. A reviewer who marks everything as equally
important has told the author nothing about what to do first, and the nit that reads like a blocker
is what turns a one-hour review into a three-day one. The full discipline, including the severity
ladder, is [Code Review][code-review].

## Team Culture

This section holds the parts of the work no tool checks, and they are written down for that reason.
Each one is a default that holds unless someone says otherwise, rather than a rule anything
enforces, and none of them is a test you can fail. They exist to make the work feel the way good
work feels: unhurried, candid, and shared. There are seven of them:

1. **Assuming the Best Intentions**: read a message as hurried before you read it as hostile.
2. **Ask Early and in the Open**: a question costs a message, and the same question later costs the
   work.
3. **Automation as a Habit**: fix the problem, then stop it from happening again.
4. **Document the Important Things**: spend the words where the code cannot speak for itself.
5. **Second Guess Everything**: a widespread pattern is evidence of its age, not its merit.
6. **Leave the Egos at the Door**: expect to be partly wrong, and treat a better idea as the process
   working.
7. **Disagreements**: argue on the merits, look for the blend, and write the outcome down.

### Assuming the Best Intentions

Assume the best in people. A message written in a hurry, or between two other things, lands
differently than it was meant. Text strips tone out of a sentence and the reader supplies their own,
and the one they supply on a bad day is rarely the one that was intended. Everyone on this team
means well, so read a terse comment as hurried before you read it as hostile. If a comment genuinely
lands badly, the cheapest possible next move is to ask what was meant rather than to answer what you
inferred.

Separate the person from the computer. We use automated review, and nothing an automated reviewer
says is personal. It has no opinion of you, no memory of yesterday, and no stake in being right. It
is also wrong often enough that disagreeing with it is normal and needs no defense beyond the
reason.

### Ask Early and in the Open

Being stuck is not a status to manage. If you have been circling something for an afternoon, ask in
a channel rather than a direct message where you reasonably can, because the answer is useful to the
next person who gets stuck, and a direct message buries it for good.

The same goes for direction. A question asked before the work costs one message, and the same
question asked after the work costs the work. If you are unsure whether an approach is the one the
team wants, the moment to say so is while it is still a sentence rather than a diff.

### Automation as a Habit

Keep automation in the back of your mind while working. Two questions are worth asking routinely:

1. **How do I define this so that AI uses it going forward?** A convention that lives only in your
   head has to be re-explained in every review. Written into the rule corpus, it is applied before
   the code is written rather than caught after.
2. **How do I automate what I just did by hand, so it becomes part of a workflow?** If a sequence of
   steps was fiddly enough to get wrong once, it is fiddly enough to get wrong again, and the next
   person to hit it will not have your context.

Most of the tooling in this repository exists because somebody asked the second question after doing
something tedious twice. None of it was a project; each piece was a by-product of ordinary work.

The habit generalizes past tooling, and the generalization is the part worth internalizing:

> When you hit a bug, a problem, a hiccup or anything that costs you time, the first question is how
> to fix it. That question is natural, and engineers ask it without being told.
>
> **The second question matters more: how do we stop this from happening again?**
>
> That answer takes many forms: a Claude rule, a skill, a workflow constraint, **a test**, clearer
> documentation, or logic rewritten so the mistake is no longer expressible. Tests especially,
> because a test is the only one of those that fails loudly the next time.
>
> Solving the problem is never enough on its own. A fix that leaves the door open is a fix the team
> pays for again, and usually at a worse moment.

### Document the Important Things

Document, and document the things that matter. AI produces markdown effortlessly and will happily
document everything, which is its own failure mode: documentation nobody can find anything in is
documentation nobody reads, and a page that restates what the code already says will be wrong within
two sprints and believed anyway.

Let the code speak for itself where it can, and spend the words where a reader would otherwise have
to reconstruct a constraint, a decision or a sequence. The test is whether the reader could have
worked it out from the code alone: a function's name and signature do not need a paragraph, and the
reason a timeout is thirty seconds rather than five is invisible forever unless someone writes it
down. How the wiki is divided, and which half a page belongs in, is [Prose Style][prose-style] and
[Document Placement][document-placement].

### Second Guess Everything

Always be looking for ways to improve what you see. Nothing in this repository is sacred, and much
of the code predates conventions the team has since settled, so a pattern being widespread is
evidence of its age rather than of its merit.

The caveat is the important half: before proposing a change, have at least a mental model of how the
team migrates toward it. A direction nobody can describe a path to becomes a third competing pattern
rather than a replacement for the first two, and competing half-finished directions are worse than
either direction pursued on its own. "We should do X everywhere" is the beginning of the proposal,
and "here is how the existing call sites get there" is the rest of it.

### Leave the Egos at the Door

Come to every technical conversation expecting to be partly wrong. That is accuracy rather than
modesty: situations where one person is right and the other is wrong are rare. The ordinary case is
that both people are partly right, each from a vantage point the other cannot see from, and the
argument is really about which parts to keep.

Vantage point therefore matters more than conviction. The person who wrote the subsystem knows what
it already survived; the person seeing it for the first time knows what it fails to explain; the
person who will maintain it next knows what will age badly. None of those three can reach the best
answer alone, and each of them will mistake their own view for the whole picture if nobody else is
in the room.

A great product is rarely one person's vision carried through intact. It is what happens when
several partial views are argued into something none of the individuals would have produced, and the
argument is the mechanism rather than an obstacle to it. Treat being shown a better idea as the
thing working rather than as a loss, and hold your own ideas loosely enough that a good objection
can actually land.

### Disagreements

Disagreements will happen, and a team that never has them is one where somebody has stopped saying
what they think. They are a sign of engagement rather than dysfunction. Hold on to four things when
one comes up:

1. **The smartest people recognize where someone else fills a gap in their knowledge.** Changing
   your position when presented with a better argument is the behavior the team wants, not a
   concession you are owed something for.
2. **Seniority carries no weight in a technical argument.** The argument is decided on its merits,
   and the newest person on the team is frequently the one who can see the thing everyone else has
   stopped noticing.
3. **The best ideas are usually a blend.** Look for the synthesis rather than a winner: most
   disagreements on this team turn out to be two people optimizing for different constraints, both
   of which are real.
4. **A genuine stalemate is the repository maintainer's call.** Escalating is not a failure to
   collaborate; it is what keeps a decision from costing a week.

Whatever the outcome, the decision gets written down where the next person will find it: in the
issue, in the pull request body, or as an entry in the engineering journal if it shapes anything
beyond the change at hand. A disagreement resolved in a thread nobody can find is one the team gets
to have again in six months.

[change-scope]: docs/wiki/practices/workflow/change-scope.md
[code-review]: docs/wiki/practices/workflow/code-review.md
[document-placement]: docs/wiki/practices/documentation/document-placement.md
[pr-descriptions]: docs/wiki/practices/workflow/pr-descriptions.md
[practices]: docs/wiki/practices/index.md
[prose-style]: docs/wiki/practices/documentation/prose-style.md
[rule-precedence]: docs/wiki/practices/workflow/rule-precedence.md
[secrets]: docs/wiki/practices/workflow/secrets.md
[single-version]: docs/wiki/practices/monorepo/dependencies/single-version-policy.md
[verification-commands]: docs/wiki/practices/workflow/verification-commands.md
[work-attribution]: docs/wiki/practices/workflow/work-attribution.md
