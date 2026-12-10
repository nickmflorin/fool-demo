# The `pr-reviewing` Skill

`pr-reviewing` reviews a pull request, another author's or the developer's own. It reads the
repository's whole applicable rule corpus before it reads the diff, forms findings, tries to
disprove its correctness findings where refutation is asked for, audits the comments already on the
pull request, and publishes severity-badged comments. An invocation that names an action is drafted
and submitted in one turn. In peer mode, one that names none shows the developer the review and asks
which event to submit under, and which findings ride with it; in self mode it posts a comment
review. A pull request the developer reviewed before gets a re-review round rather than a second
first read.

Every pull request is reviewed the same way, by agents of its own: one `pr-reviewer` for the pull
request, and beside it a `pr-rule-reviewer` for each slice of a rule corpus too large for one reader
and one more as the test reviewer over the test files, as
[Splitting the Reading Between Readers](runtime.md#splitting-the-reading-between-readers) describes.
The pull request is then handed to one of two modes: `pr-peer-reviewing` for another author's, which
discusses the findings and posts on the developer's word, and `pr-self-reviewing` for the
developer's own, which posts the findings inline and answers them in the same session.

It is slower than a built-in review, and that is the design rather than a defect. What the time buys
is described under [Why it takes a few minutes](runtime.md#why-it-takes-a-few-minutes).

## When to Use It, and When Not To

The division is **whether the work is on a pull request yet**, not whose work it is:

| The work is                                                     | Use                         |
| --------------------------------------------------------------- | --------------------------- |
| Not on a pull request: uncommitted, unpushed, or a branch alone | The built-in `/code-review` |
| On a pull request, the developer's or another author's          | `pr-reviewing`              |

A diff still being written gets the built-in, which spends its effort on correctness and returns in
seconds, which is what a check inside an edit loop has to do. Nothing hands it the rule corpus, so
the whole of its context goes to finding bugs, which is also why this skill runs it on every pull
request it reviews, except one with no reviewable file.

A pull request is a different object (a settled changed-file set to gate the corpus on, an author to
address, comments that persist and get read later), so it gets the exhaustive pass whoever opened
it.

### Reviewing the Developer's Own Pull Request

A self-review is supported, and worth doing: a pull request the developer opened is the one nobody
else has looked at yet. Four things differ in what it publishes:

- **Neither approve nor request changes is available.** GitHub rejects both on the author's own pull
  request with a 422, and a plain comment review is all it accepts. An invocation naming either is
  told so before the review runs and offered the comment review instead; the skill never discovers
  this at submission or substitutes silently.
- **A named comment on the developer's own draft posts.** The draft hold keeps a review off code its
  author is still changing, and on their own draft the developer is that author, so "comment"
  submits instead of waiting for the pull request to leave draft.
- **Preference findings stop hedging.** The "consider / optionally" posture exists so an unlanded
  convention is not pressed on a colleague as a standard. A self-review has nobody to overreach
  toward, so those findings arrive on the ordinary ladder, still labeled with what grounds them.
- **The findings post, and are answered.** `pr-self-reviewing` posts every finding as an inline
  comment of one comment review, then runs `pr-addressing --self`, which fixes or declines each,
  pushes, replies on every thread and resolves the fixed ones. `--no-comment` keeps the output a fix
  list, and `--no-address` stops after posting.
- **Verification follows the request, then the setting.** `--no-verify`, or words that ask not to
  verify, pushes with no check and reports the tree unverified; `--verify`, or words that ask to
  verify, runs the local check before the push; without either, the `addressing-feedback` value of
  the check config's `verification.localVerification` setting decides, as for any other answering
  pass, where `run` verifies before the push, `ask` asks the developer first, and `off` pushes with
  no check and reports the tree unverified. The committed value is `run`, and
  [What Starts a Local Verification](../../../workflows/checks/schedule/index.md#what-starts-a-local-verification)
  describes the setting.
- **A pull request the developer took over takes the same flow with a takeover that names it.** The
  takeover is `--takeover <n>` or words that name the pull request, and a bare `--takeover` covers
  the single target another author opened; where more than one target is another author's, the
  session asks which. It is never carried from one pull request to another.
- **Without a takeover, self mode is refused on another author's pull request.** `--self` or "self
  review" there makes the skill name the author and review in peer mode, because self mode pushes to
  the branch.

The rule that governs both modes is
[`workflow/code-review`](../../../../practices/workflow/code-review.md).

## Invoking It

Everything after the skill name is free text. There is no flag grammar, no ordering requirement and
no syntax error to hit: what the developer writes is resolved, and the resolution is echoed back
before anything happens. The resolution holds for the whole review and for every re-run of a step:
the PR numbers, the options, the action, and any model or effort the request names. Each step runs
as the agent the skill names: the `pr-reviewer`, a `pr-rule-reviewer` for each slice of a split rule
corpus, the lens reviewers the `pr-reviewer` launches under `--lenses=agents`, the built-in
`/code-review` pass, and, under `--refute`, the refuters for the findings of the `pr-reviewer` and
of that pass. A diff read by hand replaces none of them.

```text
/pr-reviewing
/pr-reviewing 1427 1429
/pr-reviewing PR 1427, the guardrail hooks one
/pr-reviewing 1202
/pr-reviewing the two capture PRs, skip the nits
/pr-reviewing 1427 approve it
```

Invoked bare, it lists every open pull request, the developer's own included, with the ones they did
not author first, and asks which to review, as a multi-select so several can be checked at once.

### What a Target Can Be

A target is resolved against the repository by what the invocation names:

| The invocation names  | It resolves to                                                             |
| --------------------- | -------------------------------------------------------------------------- |
| A pull request number | That pull request                                                          |
| An **issue** number   | The pull requests that close it, confirmed with the developer first        |
| A branch name         | The pull request opened from that head                                     |
| A description         | A match against the open list by title, author or branch, shown before use |
| Several of the above  | All of them, handed to `pr-managing`, which runs every review at once      |

A bare number is checked against both pull requests and issues rather than assumed to be either, so
`1202` reviews the pull requests closing issue 1202 rather than pull request 1202. Where a number is
both, it asks.

### Options

The behaviors below are adjustable, in the same free text or as flags. Everything unset takes its
default. How a review is _written_ and where its findings post are not among them: both are fixed,
and are described below.

A review runs three checks, the rules check, the lenses and the correctness check. Each is on or off
for one review and has its own test scope for which changed test files it reads. The checks, their
test scopes, the lenses mode and refutation take their defaults from the `review` key of
`pr-workflow.config.mts`, which a machine overrides under `review` in its
`pr-workflow.config.local.mts`:

- **The committed defaults**: every check runs, the correctness check on every changed test file and
  the rules check and the lenses on the triggered ones, with the lenses inline and refutation off
- **A check is never off in a config**: a check's `run` is `true` or `'ask'`, so leaving one out is
  chosen for each review
- **A setting left as `'ask'`**: it is put to the developer before any reader starts, and where the
  session cannot ask it falls back to the committed value, or to the built-in default where that is
  `'ask'` too
- **The resolved grid**: it is written to `checks.json` in the review's output directory, and the
  review's opening line states it and names any setting that fell back
- **The `parallel` key**: it sets how the units of one request run together, and it belongs to
  `pr-managing`'s operation plan and its review plan rather than to one review. It has three
  members, and each has a flag that overrides it for one run:

  | Member                  | Committed default | Flag              | What it sets                                              |
  | ----------------------- | ----------------- | ----------------- | --------------------------------------------------------- |
  | `parallel.mode`         | `auto`            | `--parallel`      | The policy: `auto`, `sessions`, `agents` or `pool`        |
  | `parallel.maxSessions`  | `4`               | `--max-sessions`  | The most sessions running at once under `sessions`        |
  | `parallel.maxSubagents` | `6`               | `--max-subagents` | The most subagents the orchestrating session runs at once |

  The rule that turns the mode into a shape is
  [The `pr-managing` Skill](../pr-managing.md#the-rule-that-chooses-the-shape).

| Option                 | Default                       | Say something like                                          | Effect                                                                                                                                                                                                |
| ---------------------- | ----------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Mode**               | by authorship                 | `--self`, `--peer`, `--takeover <n>`                        | Which mode takes the pull request after its review; self mode on another author's needs its takeover named                                                                                            |
| **Comment**            | on, in self mode              | `--no-comment`, "don't comment"                             | Self mode presents a fix list instead of posting                                                                                                                                                      |
| **Address**            | on, in self mode              | `--no-address`, "just review"                               | Self mode stops after posting                                                                                                                                                                         |
| **Verify**             | the setting                   | `--verify`, `--no-verify`, "skip verification"              | Self mode runs `local-verifying` before its push, or skips it, whatever the `addressing-feedback` setting                                                                                             |
| **Correctness source** | the built-in review at `high` | `--code-review=captured`, "use the review I just ran"       | What fills the correctness part: the built-in `/code-review` at `high`, or with `captured` the review skill the session already ran on the pull request, whose capture is read in its place           |
| **Severity floor**     | everything                    | "skip nits", "fix and up"                                   | Proposes leaving out the findings below a rung; each posts unless the developer confirms leaving it out                                                                                               |
| **Checks**             | the review config's grid      | "correctness only", "no rules", "no lenses", `--lenses=off` | Which of the rules check, the lenses and the correctness check run for this review; "correctness only" is the correctness check alone, with the lenses off too, and a check that is off reads nothing |
| **Test scope**         | the review config's grid      | "skip the tests", "all the tests"                           | Which changed test files each check reads, `none`, `triggered` or `all`; the phrase sets every check's scope, and one that names a check and its test files sets that check's alone                   |
| **Lenses mode**        | the review config's grid      | `--lenses=agents`, `--lenses=inline`, "lens agents"         | Runs the focus areas inside the `pr-reviewer` (`inline`) or one `pr-lens-reviewer` each (`agents`)                                                                                                    |
| **Refutation**         | the review config's grid      | `--refute`, "refute f2 f5"                                  | Refutes eligible findings, or the ids a later `refute` reply names; the rest are `unrefuted`                                                                                                          |
| **Intended action**    | none: ask at end              | "approve it", "request changes", "comment"                  | The event to submit with. Naming one authorizes the drafts too                                                                                                                                        |

Two properties hold across all of them, and they are what keeps an adjusted review honest:

- **An option never silently weakens the output.** A severity floor leaves out only the findings the
  developer confirms, once each has been shown to them before anything posts; a review that ran no
  refuter labels its correctness findings; a check that was off is named in the review's opening
  line. A review that used an escape hatch never reads like one that did not.
- **Naming an action is the last instruction needed.** It authorizes the event and the drafts
  written to carry it, so the review is presented, posted and submitted in one turn, and the drafts
  are shown afterward as a record of what went out.

A named verdict is still weighed against the findings, and what happens depends on the review:

| The review                                                     | What it finds                                                       | What happens                                                                                                                    |
| -------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| A first review with a named `approve`                          | A blocking finding, or a fix finding that counts toward the verdict | The review asks whether to approve anyway, request changes instead, or post nothing, and submits nothing until the user answers |
| A first review with a named verdict stronger than the findings | Anything                                                            | The verdict is honored as named                                                                                                 |
| A later review while the reviewer's approval stands            | A blocking finding                                                  | The review switches to request changes                                                                                          |
| A later review while the reviewer's approval stands            | A fix finding                                                       | The review raises a question                                                                                                    |
| A later review while the reviewer's approval stands            | Only nits                                                           | The nits post in a review that approves again, apart from any the developer confirms leaving out                                |

## How a Review Reads

The voice is fixed rather than adjustable. A review is written to a colleague (friendly, direct, and
specific about the code), and three things follow from that.

It is **friendly without being soft**: the author is a teammate, so nothing is dismissive or
sarcastic, and where the intent of some code is unclear the review asks rather than assumes. It is
**firm where firmness is earned**: a landed repository rule, the official documentation for the
installed version of a dependency, and a failure traced to a concrete input are all stated plainly,
while everything else reads as the proposal it is. And it is **short**: three sentences for a nit,
four for a fix, with code blocks exempt because showing the fix is the one thing that always earns
its space.

Every finding carries the snippet that is wrong and the snippet that replaces it, rather than a
description the author has to reconstruct the fix from. Good decisions get comments too, on the line
that holds them, earned by a specific decision rather than written to balance the ledger, and absent
entirely on a pull request that had no standout call.

The voice has no setting, deliberately, because any setting on it is a setting on the findings: a
blunt mode does not sharpen judgement, it strips the sentences that made a finding actionable, and a
gentle one hedges a verified failure into something easy to ignore. What an invocation steers is
which findings survive and what each one costs, and the options above already do that.

## How a Review Is Published

Every published finding opens with a badge naming its rung, so an author who has never read this
repository's conventions can weigh a comment before reading its sentence. The ladder has three
rungs, and a proposal, an item a peer review carries only where the developer asked for one, opens
with a fourth badge that is not a rung:

| Badge           | Means                                          |
| --------------- | ---------------------------------------------- |
| `[🔴 blocking]` | A defect to fix before merge                   |
| `[🟠 fix]`      | A real problem that does not block the merge   |
| `[🔵 nit]`      | Small, real, and cheap to fix                  |
| `[⚪ proposal]` | A different approach to take, decline or leave |

The rung follows what a finding **costs**, never what it rests on. A finding that improves
readability, matches a repository rule, gains performance, or makes the code more robust is at least
a nit. A finding whose only citation is a convention that has not landed on `main` keeps the rung
its cost earns and says in its sentence that it is a proposal, because flattening the whole
preference tier onto the lowest rung tells the author none of it matters. That finding is not the
proposal item, which the review never writes on its own initiative.

Every finding about specific code posts as an inline comment anchored to its lines, whatever its
rung, so each one arrives beside its evidence and is a thread the author can answer and the reviewer
can resolve. Two shapes keep that from burying a review:

- **A nit at three or more places** is stated once in the review body, with every place listed
  beneath it as a link, and one or two of those places also carry an inline comment, so the concept
  still has a thread. At two places or fewer, and for any `blocking` or `fix` finding, each place
  gets its own inline comment.
- **Related inline comments** carry the explanation on the first one, and each later one says what
  applies at its place and links back to it.

A review body is written whenever more than two inline comments post, and always beside an approve
or a request-changes. It has three parts, in order:

1. **Prose**: what no single line can carry (a theme spanning several files, an architectural
   concern, the reasoning behind the event), and never a restatement of an inline finding, because a
   point made twice is answered once and read twice
2. **Index**: every finding abbreviated into one row, holding the badge, a link to the line at the
   head commit and a few words to recognize it by, grouped by severity and then by topic; a row
   naming an inline finding is a table of contents rather than a second copy
3. **Considered table**: one compact row per lens or source the review applied, marked as applied or
   not, so a lens that found nothing is told apart from one never run

A direction-setting finding, one whose adoption would change the direction of most of the pull
request, opens the body above all three parts, and every finding still posts. Its lead section
carries three things:

- **The finding in full**: its evidence and the options it leaves the author
- **The moot findings**: the ids of the findings that no longer apply once the ask is adopted, each
  of whose inline comments says so in one line
- **The findings that hold either way**: the ids the author can fix whichever option they take

A re-review round answers in the threads that already exist. A new finding about code an earlier
comment already covers becomes a reply on that comment's thread rather than a second comment, and
each of the reviewing developer's own threads the new commits answered is resolved as the round
posts. Resolving is the reviewer's job; an author never resolves a human reviewer's thread.

On a draft pull request nothing is submitted, whatever action was named, apart from a `comment`
named on the developer's own draft: the comments wait in a pending review only the developer can
see, and the skill reports the event the review will carry once the pull request is marked ready for
review.

Where an action was named, the comments and the event post together. Where none was named in peer
mode, the review is presented in full and the close is a selectable ask rather than a paragraph: one
question for the event (approve, request changes, comment, post nothing), with the skill's own
recommendation listed first and marked, and up to three multi-select questions carrying the findings
one line each, so choosing what posts is clicking rather than writing. On the developer's own pull
request the event question offers only a comment and posting nothing. Nothing in that close asks
whether the developer wants to see the findings.

The prompt caps a question at 4 options and a call at 4 questions, so one close selects on twelve
findings at most, filled blocking-first; past that it asks about the blocking and fix findings alone
and says that the nits post inline too unless the developer leaves them out. The prompt has no
half-checked state for "include it, but let me fix it first": the finding is selected with a note
attached, or named in the question's Other choice, and that comment is redrafted and shown to the
developer before it posts.

## The Developer's Pending Notes

The developer's pending notes are the comments and the body of their own pending review that the
review pipeline did not write. In a self-review that addresses they are feedback that
`pr-self-reviewing` addresses. On another author's pull request they are the developer's freeform
review of it, and every review weaves them in by default, with no request and no question about
whether to. The rule is
[Pending Notes on Another Author's Pull Request](../../../../practices/workflow/code-review.md#pending-notes-on-another-authors-pull-request).

The review reads the pending review afresh at three points: when the review starts, after it is
composed, and immediately before `submit-review` runs. At the first read it saves every note to a
file under `.store/.data.local/` before anything is deleted, and classifies each note as an ask (a
definite statement that something should change), a question (a request to look into something) or a
remark (anything else). The lead `pr-reviewer` then takes the notes as extra focus areas: it reads
the code each one names, investigates each question, and holds each note to the bar its own findings
meet, so a note is never taken as established.

Every note ends in exactly one outcome, and the outcomes that change or drop the developer's words
are put to the developer with the evidence and a recommendation:

| Outcome  | The note                                          | What the review does                                      | Asked of the developer |
| -------- | ------------------------------------------------- | --------------------------------------------------------- | ---------------------- |
| carried  | Holds, and no finding covers it                   | Posts it as an item of its own, formalized with its badge | No                     |
| merged   | Holds, and a finding already covers it            | Adds what the note says to that finding's body            | No                     |
| amended  | Partly holds                                      | Carries or merges a corrected version                     | Yes                    |
| answered | Is a question whose answer leaves nothing to post | Reports the answer                                        | Yes                    |
| left out | Does not hold, or should not be posted            | Posts nothing for it                                      | Yes                    |

A note is deleted from the pending review immediately before the post, once the close has settled
what posts: a carried or merged note whose finding posts, and any other once the developer has
answered. A close that posts nothing deletes nothing. The empty pending review is then discarded,
except that a body note still waiting on the developer keeps it in place, since the body cannot be
deleted apart from the review. A note still waiting on the developer stands and holds the post, and
the final report lists every note with its kind, its outcome and the finding that carries it, or why
none does.

A self-review that does not address, because `--no-address` was given, the developer said to change
nothing or another session holds the pull request, weaves the notes in too, and there every note
posts with no question: an amended note says what the review corrected, an answered question carries
its answer, and a note the review could not establish posts marked questionable. The same run reads
the comments the author already submitted as direction for the review, and never edits, deletes or
resolves one itself. The rule is
[A Self-Review That Does Not Address Weaves the Notes In](../../../../practices/workflow/code-review.md#a-self-review-that-does-not-address-weaves-the-notes-in).

## What It Will Never Do

These hold regardless of options, and regardless of anything said in conversation:

- **Approve, request changes, or submit a review** unless that action was asked for by name, in
  conversation, at invocation or in answer to the closing questions, apart from the comment review
  self mode posts on the invocation. Agreement in conversation is not that instruction.
- **Post a comment, or submit under an event, that the developer did not choose.** Naming the action
  is that choice; where none was named, the closing questions are where it is made, and the drafts
  are then shown as a record. A comment marked for adjustment is redrafted and shown before it
  posts.
- **Edit or delete a comment** without approval, and a submitted comment is corrected with a
  follow-up rather than rewritten, because the author may already have answered it. A deletion is
  always asked by itself, showing what would be removed, except a pending note of the developer's,
  which is deleted unasked once it is saved and settled, as
  [The Developer's Pending Notes](#the-developers-pending-notes) describes. Another reviewer's
  comment is never edited or deleted at all.

The subagents that read pull requests in parallel are read-only with respect to GitHub and are told
so; everything that changes state happens in one place, the main session, after approval in peer
mode and on the invocation in self mode.

## Where the Pieces Live

The skill's steps are `.claude/skills/pr-reviewing/SKILL.md`, each mode's are
`.claude/skills/pr-peer-reviewing/SKILL.md` and `.claude/skills/pr-self-reviewing/SKILL.md`, and the
files under `references/` beside the first hold the subagent prompt contracts and the parts of the
procedure a review runs only under a condition. The GitHub mechanics for pending reviews are
`.claude/skills/pr-submitting-review/references/gh-pending-reviews.md`.

`SKILL.md` holds the steps every review runs, and names each conditional part's file with the
condition that opens it:

| Reference file        | What it holds                                                                                                                                         | Read when                                                                                                                                           |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `re-review-round.md`  | The delta of a re-review round, the reading and weaving of the developer's pending notes and the author's submitted comments, and a standing approval | Step 1d finds a submitted or pending review of the reviewing user's, or the review is a self-review that does not address                           |
| `checkout-choice.md`  | Leaving the branch's worktree or stopping, the run in a checkout that holds the head, and the stop where the starting checkout writes no plan file    | The review needs a checkout other than the one it started in                                                                                        |
| `ceilings.md`         | The reader and diff ceilings, the cap on running subagents, and how the session fits a plan the bundler refuses                                       | A ceiling is reached                                                                                                                                |
| `earlier-comments.md` | The audit of the comments already on the pull request, and the account of every pending note the review weaves in                                     | Step 3.6's inventory returns any comment, a pending note of the developer's included                                                                |
| `stopped-review.md`   | The causes that stop a review, the stop's steps and files, and the finish of a stopped review from its handoff                                        | A reader fails the coverage check a second time, a lead is bare, a reader fails to report twice, or the session picks up a stopped review's handoff |

The agents that review a pull request are read-only, and each declares the `review-agent-read-only`
hook:

| Agent definition                       | What it does                                                                                                        |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `.claude/agents/pr-reviewer.md`        | Reviews a pull request, against the whole corpus or the lead's part                                                 |
| `.claude/agents/pr-rule-reviewer.md`   | Reviews one pull request's diff against one slice of a split corpus, or as the test reviewer against the test rules |
| `.claude/agents/pr-lens-reviewer.md`   | Runs one lens over one diff                                                                                         |
| `.claude/agents/pr-finding-refuter.md` | Tries to break one correctness finding                                                                              |

The `ReviewCorpusBundle` model in
`tooling/monorepo/src/model/rules/selection/reviewing/corpus/bundle.mts` selects the corpus, the
`ReviewCorpusPlan` model in `tooling/monorepo/src/model/rules/selection/reviewing/corpus/plan.mts`
chunks it and splits it between readers, and `yarn rules:coverage` checks what each reader read.
Each reader's report ends with a `## Drafts` block of typed findings, in the format
`.claude/skills/pr-reviewing/references/drafts-block.md` sets, and
`yarn workspace @tooling/agents pr-reviewing:reader-drafts` writes the review's rules and lens sets
from those blocks, numbering and rating each draft in code. A review that ends with a reader owed
and nothing posted is stopped by `pr-reviewing:stop-review`, which writes a notice and a handoff,
and finished by `pr-reviewing:resume-review`, as [A Stopped Review](runtime.md#a-stopped-review)
describes. `tooling/agents/src/skills/pr-reviewing/validation/validate-pr-reviewing-skill/exec.mts`
fails CI when the skill or the rule loses something a review depends on. Every standard a review is
held to is [`workflow/code-review`](../../../../practices/workflow/code-review.md).

The standards are deliberately **not** inside the skill. They are a committed rule, so they bind a
review done by hand or by any other path, and a convention stated only inside a skill is invisible
to everything that does not invoke it. The skill holds the steps and names the section of the rule
each one applies, so a change to a standard is made once, in the rule, and every path picks it up.
