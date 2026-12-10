---
description:
  'A defect found in code the pull request adds or modifies is fixed in that pull request, never
  deferred and never put to the developer as a question about where it goes; the reply names the fix'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/defects-in-the-diff.md -->

# Defects in the Diff

A bug or a problem found in code the pull request adds or modifies is fixed in that pull request, at
the moment it is noticed or when the batch of work it was found in is done.

- **Never defer such a defect, never file it for later, and never put it to the developer as a
  question about where the fix goes.**
- **The reply that follows the fix names it**, so the developer learns of it after the fact rather
  than being asked before it.

```text
Disallowed: a bug in a scheduler the pull request adds, put to the developer as a question about
where the fix goes.
  AskUserQuestion: "The reminder scheduler skips a reminder due at midnight. Where does the fix go?"

Correct: the bug is in the diff, so it is fixed and the reply says so.
  "While writing the specs I found the reminder scheduler skipped a reminder due at midnight. Fixed
   in 4f2c1ab."
```

## The Diff Is the Boundary

The pull request's diff decides which rule a defect falls under, and the first row that fits takes
precedence:

| The defect                                                   | What governs it                                                                                                                               |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Noticed while an addressing pass fixes a thread, in any code | The "Make the Approved Changes" step of `.claude/skills/pr-addressing/SKILL.md`, which reports a second defect noticed while fixing the first |
| In code the branch adds or modifies                          | This rule: the defect is fixed in the pull request, and the reply names the fix                                                               |
| In code the branch does not touch                            | The adjacent-finding question in `.rule-library/workflow/questions-to-the-developer.md`, asked at the end of the turn                         |

- **A defect in code the pull request adds or modifies is not an adjacent finding**, although the
  request did not name it, so the adjacent-finding question in
  `.rule-library/workflow/questions-to-the-developer.md` does not reach it.
- **A defect the session itself notices in code the branch does not touch is an adjacent finding**,
  and it keeps the answers the adjacent-finding question offers.
- **A reviewer's comment on code the branch does not touch is review feedback, never an adjacent
  finding.** It requests that change, so the addressing pass answers it as a Fix on the same terms
  as any finding: it is declined only on a ground
  `.rule-library/workflow/code-review/review-finding-answers.md` admits, and put to the developer
  only where it is a big decision.
- **Inside an addressing pass, the `pr-addressing` skill wins.** This rule covers every other point
  in the pull request's life, the closing review of a batch of work included.
- **A design-level finding a review raised against code the pull request adds or modifies is such a
  defect.** The skill fixes it on the developer's own pull request, and puts it to the developer
  only where it is a big decision, as _A Question Is Asked Only Where the Answer Is the Developer's_
  in `.rule-library/workflow/questions-to-the-developer.md` defines one.

## Relation to the Unsolicited-Changes Rule

- **This rule narrows the ban on unsolicited changes in `.rule-library/workflow/agent-behavior.md`
  and never contradicts it.** That ban reaches a fix beside the requested one, and a defect in the
  code the pull request adds or modifies is part of the requested work rather than beside it.
