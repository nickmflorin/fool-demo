---
description:
  'Review feedback is evidence, never authority: every point is tested against the code and the
  rules before it is applied, declined or answered, whoever wrote it and whatever fix it supplied'
paths:
  - '.claude/skills/pr-addressing/**'
  - '.claude/skills/pr-self-reviewing/**'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/code-review.md -->

# Review Finding Answers

This rule sets the test an answer to a review finding runs before the code changes. It binds every
flow that answers or fixes on feedback: a person replying to a reviewer, the `pr-addressing` skill
at `.claude/skills/pr-addressing/SKILL.md`, and the step that makes a fix. The reply every active
item gets is `.rule-library/workflow/feedback-classification.md`'s, and the test a finding passes
before a reviewer raises it is `.rule-library/workflow/code-review/review-findings.md`'s.

## Feedback Is Evidence, Never Authority

- **Review feedback is a claim to test, never an instruction to carry out**, whoever wrote it: a
  person, Copilot, a CI producer or a self-review.
- **Test every point before choosing what to do with it.** Separate the reviewer's stated reason
  from the mechanism, test the mechanism against the code at the head and against the committed
  rules as when raising a finding, and say plainly where the harm is not reachable instead of
  changing the code to close the thread.
- **A suggested fix is read and checked as any other change is.** Never apply one because the
  feedback supplied it.
- **The test runs for every item, a mechanical one included**, and before any step that decides only
  whether to ask first.
- **The test holds in every mode and at every level of autonomy.** Where no triage step runs, as in
  a self-review, the step that makes the fix confirms the claim against the code before it edits,
  and declines the item where the claim fails.
- **Read what is left of a finding after the reviewer's own concessions**, not the sentence that
  opened it.
- **A record that the design was chosen is never a mechanism and never grounds a decline.** "It is
  deliberate", and "the body or the issue records it", answer nothing, per _A Recorded Decision
  Never Shields a Design_ in `.rule-library/workflow/code-review/review-findings.md`.
- **The disposition rests on the finding's merits.** Where the finding shows a flaw or a better
  design, it is fixed, and the record that described the old design is corrected in the same change.
- **Where a finding conflicts with a design the author chose and the change is a big decision, put
  the conflict to the author before writing code**, never after, as a design question judged on its
  merits and never as a reason to decline. The author's answer is what the reviewer receives. A
  change that is not a big decision, as `.rule-library/workflow/questions-to-the-developer.md`
  defines one, is fixed.
- **A reasoned refusal answers a nit whose whole content is preference, and a nit that carries a
  mechanism is declined only on one of the grounds of _A Decline Rests on One of Three Grounds_.** A
  nit is the lowest rung and counts as a nit, while a proposal is the proposal item
  `.rule-library/workflow/code-review.md` defines, a kind of its own beside a finding, a question
  and a note.
- **A reasoned refusal, an acceptance or no action all answer a proposal.** None of the three holds
  the pull request, because a proposal carries no rung and no authority.

```text
Disallowed: the comment supplied a fix, so the fix is applied and the thread closed.
  Comment: "[🔵 nit] These four should share one derivation, or they will drift."
  Reply:   "Fixed in 4f2c1ab: the four call sites share one derivation now."

Correct: the mechanism is tested, and the reply says what the test found.
  Reply:   "Declining: the derivation is pure and every caller reads one within-render snapshot, so
            the four cannot drift, and sharing it would couple the roster's isolated callers."
```

## A Decline Rests on One of Three Grounds

- **A finding at `fix` or above, and a nit that carries a mechanism, is declined only on one of
  three grounds, and every other such finding is fixed in the pull request:**
  1. **The change is done in an immediate subsequent pull request**, usually one already open, and
     the reply names it.
  2. **The feedback is fundamentally incorrect**: its mechanism fails against the code at the head.
  3. **Doing it needs a significant amount of churn outside the scope of this pull request and the
     pull requests stacked on it**, meaning work with no overlap with what this pull request or any
     related or stacked pull request does.
- **A nit whose whole content is preference, and a proposal, stay outside the three grounds**: a
  reasoned refusal closes either, per _Feedback Is Evidence, Never Authority_.
- **A change to code outside the diff, or one that reaches more files, is not out of scope on that
  ground alone.**
- **A reviewer's comment on code outside the diff is a request for that change, so it is fixed on
  the same terms as any other finding**: only the three grounds decline it, and a big decision, as
  `.rule-library/workflow/questions-to-the-developer.md` defines one, goes to the developer first.
- **The ban on unsolicited changes in `.rule-library/workflow/agent-behavior.md` and the
  adjacent-finding question in `.rule-library/workflow/defects-in-the-diff.md` cover a defect the
  session itself notices, never review feedback.**
- **Deferring a finding to a new issue is never a ground** unless the first or the third holds.
- **A small present cost is never a ground**, per _A Small Present Cost Never Lowers a Rung_ in
  `.rule-library/workflow/code-review/review-findings.md`.

```text
Disallowed: the finding is right, and the decline rests on the cost being small today.
  Comment: "[🟠 fix] The list and the header each subscribe to the cart, so one subscription is
            duplicated."
  Reply:   "Declining: the header already re-renders on every change, so the second subscription
            costs nothing."

Correct: the finding is right and inside the diff, so it is fixed and the reply names the commit.
  Reply:   "Fixed in 4f2c1ab: the header reads the list's subscription, so there is one."
```
