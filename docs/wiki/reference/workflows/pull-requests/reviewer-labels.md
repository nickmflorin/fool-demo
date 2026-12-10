# Reviewer Labels

A pull request shows who is reading it on the pull request itself. The workflow at
`.github/workflows/pr-reviewer-labels.yml` adds one `actively reviewing: <login>` label per person
who engages with a pull request, so the list view names them without anyone opening it. A pull
request carries as many chips as it has reviewers. A submitted review is handled in
`.github/workflows/pr-review-labels.yml`, which shares one runner with its review-state sync and
runs the same `.github/actions/sync-reviewer-labels` action.

```text
feat(journey): the day ledger a subscriber reads their journey as
review: needed   actively reviewing: jo-park   actively reviewing: sam
```

## What Adds a Chip

Three signals add a chip, listed in ascending order of how much they depend on reading English:

| Signal                           | Reads the text?                   |
| -------------------------------- | --------------------------------- |
| A submitted review, of any state | No: the event alone is enough     |
| An inline comment on the diff    | No: the event alone is enough     |
| A comment on the conversation    | Yes: the phrase sets below decide |

The pull request author never labels themselves, and any account the event payload types as a `Bot`
is skipped. The type decides it rather than the login, because the two disagree: a Copilot review
arrives in the payload as `Copilot` and reaches the REST API as
`copilot-pull-request-reviewer[bot]`, so a test for the `[bot]` suffix skips the same account in one
surface and labels it in the other. Every chip comes off when the pull request closes or merges, and
nothing puts one back on: GitHub still accepts comments on a closed pull request, so a comment
arriving after the sweep is read for nothing.

## Two Commands Settle It Directly

`/reviewing` claims the pull request and `/remove-me` gives it up. Both outrank every phrase, both
work anywhere a comment can be written (the conversation, an inline comment on the diff, or a review
body), and both are honored mid-sentence, so `sure, /reviewing` and `ok /remove-me, handing to sam`
each do what they say.

```text
Correct: the command is honored wherever it sits, and through its trailing punctuation.
  /reviewing
  sure, /reviewing
  /remove-me.
  ok /remove-me, handing to sam

Disallowed: the leading slash is what makes it a command, and a hyphen does not end one.
  please remove-me
  /remove-meeting is at noon
```

The commands exist because reading English with regular expressions is best-effort. A chip the
workflow got wrong costs one comment to correct, in either direction.

## A Pending Review Is Invisible

GitHub emits no event while a review is still pending, and the inline comments written inside one
stay silent until the review is submitted. Nothing observes a reviewer who opens the files, drafts
six comments and leaves them unsent.

The gap is narrower than it sounds. A single inline comment posted on its own (the "Add single
comment" button rather than "Start a review") fires immediately, which is what labels a reviewer
partway through rather than at the end.

## Phrases That Add You

Matching is case-insensitive throughout, so `REVIEWING THIS NOW` behaves as `reviewing this now`
does. These read a conversation comment only: an inline comment and a submitted review are acts of
reviewing whatever their prose says.

**Reviewing, stated directly** — reviewing; reviewing this; reviewing now; I'm reviewing this; this
is in review; under review; review in progress; starting review; starting my review; started
reviewing; doing a review; doing another pass; doing one more read; second pass; final pass; first
read; quick look

**Looking** — looking; looking at this; looking now; looking into this; having a look; have a look
now; had a look at this; take a look; taking a look; taking a quick look; taking another look; took
a look earlier; I'll take a look; let me take a look; taking a pass; taking a crack at this; giving
this a once-over; give it a once over; giving this a read; gave it a look; eyes on this; putting
eyes on this; got eyes on it; glancing over this; glancing at the diff; peeking at this

**Checking and reading** — checking this out; checking it over; checking now; checked this out;
reading through; reading this; reading over it; going through this; going over this; went through
this; walking through the diff; running through it; scanning through now; combing through this

**Committing to review** — I'll review; I'll review this today; I can review this; I could review
this; I will look at it; I'll look at this; I'll check this; I'll take this; I'll grab this; I'll
handle this; I'll cover this; I should review this; happy to review; glad to review; able to take
this; willing to help; let me look; let me check; let me dig in; let me see; will review; will look
at this; will be reviewing shortly; gonna look at this; gonna review; going to review; going to be
reviewing; going to dig in

**Claiming it** — taking this; taking this one; taking it; taken this; grabbing this; grabbed this;
claiming this; claimed it; picking this up; picking it back up; owning this; handling this;
assigning myself; assigning this to me; self-assigning; self assigning; I've got this; I got this

**Getting stuck in** — digging in; digging into this; diving in; diving into this; jumping on this;
jumping in; hopping on this; hopping in on this; poking at this; poking around; getting to this
today; getting into this; circling back on this; circling back to this; back on this; working on
this; working through this; queued this up; queuing this up

**Evaluating** — auditing this; inspecting the migration; examining this; assessing the approach;
vetting this; testing this; verifying this

**Standing alone as the whole comment** — on it; I'm on it; got this; got it; mine; this is mine;
me; I'll do this

That last group matches only as an entire comment, and only when that comment is a single line. A
multi-line comment is never read against it, however short its last line: inside a longer sentence
these are almost always incidental, as in "depends on it being merged first", and a review that
signs off with "got it" on its own line is acknowledging what came before rather than claiming the
review.

## Phrases That Remove You

**Asking directly** — remove me; removing me; removing myself; unassign me; unassigning myself;
unassigning this; take me off; taking myself off; pull me off; reassign this; reassigning this

**Handing it on** — dropping this; dropping it; dropping off; dropping out; handing this off;
handing off to sam; handing this over; handing it back; passing this off; passing this on; passing
it over; passing on this; yielding to sam; yielding this to sam

**Backing out** — stepping back; stepping away; stepping aside; stepping out; backing off this;
sitting this one out; sitting this out; I'm out on this; I'm out of this; no longer reviewing; no
longer looking

**Declining** — can't review this; cannot review this; can't look at this; won't be able to review;
won't get to this; unable to review; not the right person for this; not the right reviewer; not my
area; not my wheelhouse; not my expertise; someone else should take this; somebody else can review

Declining releases rather than doing nothing, because "can't review this" both declines and gives
up. Releasing a chip nobody holds is a no-op, so the phrase is safe from someone who never claimed
the pull request.

Naming a third party releases only where the phrasing says the speaker holds the review. "handing
off to sam" and "yielding to sam" do; "reassigning to sam" is as often a lead moving the work
between two other people, and it takes nobody's chip off.

## Phrases That Do Nothing

A negated claim withholds the label without taking one away. The commenter is declining to start,
which is not the same as giving up a review they had already claimed.

**Negated claims** — not looking at this today; not reviewing this; I'm not going to review this;
not currently looking at this; haven't had a chance; haven't gotten to this; haven't started; no
time to review this week; no bandwidth; no capacity this week; out of office until monday; out of
town this week; never reviewed this; never looked at this area; didn't look at the migration;
doesn't look right

**Ordinary discussion** — LGTM; looks good to me; ship it; +1; nice catch; thanks!; done; good call;
agreed; can you rebase onto main?; what does this flag do?; is there a test for this?; this needs a
changelog entry; depends on it being merged first; overlooking the naming for now

**The author's own vocabulary** — ready for review; needs review; please review when you get a
chance; requesting review from sam; waiting on review

The third group is deliberate. None of those claim the review, so a teammate echoing the author's
phrasing is not labelled for it.

The window between a negation and its verb stops at a comma or a sentence break, which keeps a claim
that merely opens with a negation: `not sure, reviewing now` and `not a blocker. taking a look` both
add a chip.

## Where the Matching Is Wrong

Three cases are known to misfire, and knowing them is cheaper than trusting the matcher blindly:

- `has this been reviewed?` and `reviewed by sam already` add a chip. The word `reviewed` counts as
  engagement regardless of who is said to have done it.
- `take this with a grain of salt` adds a chip, because `take this` is one of the claim forms.
- A phrase nobody anticipated does nothing at all.

`/remove-me` corrects the first two and `/reviewing` corrects the third.

## How the Order Resolves

Six sets are consulted in one fixed order, and the first to match decides:

1. `/remove-me`
2. `/reviewing`
3. Withdrawal phrases
4. Negated claims
5. Claim phrases
6. Claim phrases that must stand alone as the whole comment, on a single line

Withdrawal sits above negation because "can't review this" belongs to both and the stronger reading
is the right one. Negation sits above the claim because "not looking at this today" contains
"looking", and a claim set consulted first would match it.

## The Label Itself

A GitHub label carries one color field, and GitHub derives the border and the text from it. The
near-white `f6f8fa` therefore renders as gray text on a white chip with a faint gray border; no
separate border or text color is available to set.

A label name is capped at 50 characters and a GitHub login runs to 39, which overflows the
20-character `actively reviewing: ` prefix. A login longer than 30 characters falls back to the
shorter `reviewing: ` prefix, which fits any login exactly, rather than truncating the name.

```text
Correct: 20 characters of prefix plus a login within 30.
  actively reviewing: jo-park

Correct: the 11-character prefix, which any 39-character login still fits inside 50.
  reviewing: a-login-long-enough-to-overflow-a-label

Disallowed: the long prefix kept and the name cut at 50 characters, so the chip names nobody.
  actively reviewing: a-login-long-enough-to-overflo
```

The label is created on first use and left alone afterwards, so a color edited by hand in the
repository's label settings survives.

## The Reviewer Label Is Not the Review-State Label

`.github/workflows/pr-review-labels.yml` is a different workflow answering a different question. It
carries one `review: …` label describing where the pull request stands (approved, changes requested,
needed), derived from the full review history. This one carries one chip per person and describes
who is on it. A pull request commonly shows both.

## Operating Notes

The workflow's operation divides into the events it runs on, which copy of it runs, and the script
that reads a comment.

### The Events and the Token

The workflow runs on the built-in `GITHUB_TOKEN` with `pull-requests: write` and `issues: write`;
labels belong to the issues scope, which is why the second is needed to create one. It runs on three
events:

```yaml
on:
  issue_comment:
    types: [created]
  pull_request_review_comment:
    types: [created]
  pull_request_target:
    types: [closed]
```

### Which Copy of the Workflow Runs

`issue_comment` and `pull_request_review_comment` are documented to run the workflow file from the
default branch. The workflow does not rely on that, because this repository's run history
contradicts it: a `pull_request_review_comment` run echoed a `run:` block carrying a line pushed to
the pull request's branch 35 seconds earlier, and its checkout step reported the pull request's
merge ref rather than the default branch.

```text
git checkout --progress --force refs/remotes/pull/<number>/merge
HEAD is now at <sha> Merge <branch head> into <default branch head>
```

Two consequences follow, and both are the opposite of what the documentation implies. An edit to
this workflow takes effect on the branch that makes it, so a branch does test it. And the workflow
body executing beside a `pull-requests: write` token is the branch's copy rather than a reviewed one
on `main`.

The checkout is pinned to `github.event.repository.default_branch` for that reason, which is what
makes the verdict script the reviewed copy however the body arrived. The body itself cannot be
pinned. On a same-repository branch that costs nothing, since pushing a branch here already carries
the ability to add a workflow outright.

A fork pull request cannot be excused that way, so the job's `if` skips every pull request whose
head repository is not this one. An `issue_comment` event carries no head repository to test, so the
skip does not reach it. The closing sweep runs on `pull_request_target` and is not skipped for a
fork, because a fork's `pull_request` token is read-only and could never remove its chips. That job
runs no code from the pull request, only label removals from the base branch's copy of the workflow.

### The Script That Reads a Comment

Reading a comment is the script in
`tooling/github/src/pull-requests/scripts/reviewer-label-verdict/`, whose `main.mts` owns the phrase
sets and the order above. Its `exec.mts` prints the verdict (`claim`, `release` or `ignore`) and the
reason that produced it on one line of stdout. The `.github/actions/sync-reviewer-labels` action,
which both workflows run, makes the `gh` calls the verdict implies.

The workflow checks out the action and the script's two files alone, and the two import nothing but
each other and `node:*`, because the action runs the script by path from that sparse checkout with
no install. Comment bodies reach the script through the environment rather than through `${{ }}`
interpolation, because a comment body is attacker-controlled text, and interpolating it into the
`run` block would execute it as shell.

The split is what makes the sets testable:
`tooling/github/tests/pull-requests/scripts/reviewer-label-verdict/main.test.mts` reads every phrase
group on this page and drives each phrase through the same function the workflow runs, so a phrase
documented here and a pattern that no longer matches it is a failing test rather than a page nobody
re-read. How each set is matched is in the JSDoc of the sets and of `isStandaloneClaim` in
`main.mts`.
