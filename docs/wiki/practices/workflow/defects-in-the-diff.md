<!-- Rule-sync: 1caa9ce6f002 -->

# Defects in the Diff

A bug or a problem found in code the pull request adds or modifies is fixed in that pull request,
when it is noticed or when the batch of work it was found in is done, and the reply names the fix.

## Content

A session working on a pull request keeps finding defects in its own work: a spec exposes a bug in
the module it covers, or a closing review of a batch turns up a broken edge case. This page argues
why such a defect is fixed where it sits rather than deferred or put to the developer as a question
about where it goes.

### What Belongs Here

This page decides what a session does with a defect it finds in code the pull request adds or
modifies, and where the line between that code and the rest of the repository falls.

### What Does Not

Three neighboring subjects have pages of their own:

- **A defect in code the branch does not touch**: the adjacent-finding question in
  [Questions to the Developer](./questions-to-the-developer.md)
- **Which changes a session makes unasked**: [Agent Behavior](./agent-behavior.md)
- **A second defect noticed while fixing a review thread**: the "Make the Approved Changes" step of
  the `pr-addressing` skill, `.claude/skills/pr-addressing/SKILL.md`

## Fixing a Defect in the Diff

A defect in the diff is fixed in the pull request, at a point that keeps the work coherent, and the
reply says so.

### Why the Fix Stays in the Pull Request

The pull request is the change the developer asked for, and a defect in the code it adds or modifies
is a defect in that requested work. Fixing it is finishing the work, not extending it, so there is
no decision about scope left for the developer to make.

Deferring the fix ships the defect. A pull request merged with a known bug in its own lines carries
that bug to the base branch, and the follow-up that would remove it depends on someone remembering a
note in a closed session. Filing it for later costs more than the fix: an issue has to be written,
triaged and picked up again by someone who no longer holds the context that found it.

Asking where the fix goes costs a turn and returns the only answer the question admits. The
developer is asked to repeat a verdict the work already gave, which is the kind of question
[Questions to the Developer](./questions-to-the-developer.md) rules out.

```text
Disallowed: a bug in a scheduler the pull request adds, put to the developer as a question about
where the fix goes.
  AskUserQuestion: "The reminder scheduler skips a reminder due at midnight. Where does the fix go?"

Correct: the bug is in the diff, so it is fixed and the reply says so.
  "While writing the specs I found the reminder scheduler skipped a reminder due at midnight. Fixed
   in 4f2c1ab."
```

### When the Fix Lands

The fix lands at the moment the defect is noticed, or when the batch of work it was found in is
done. The second form keeps a batch coherent: a session dispatching agents, or in the middle of a
multi-file edit, finishes the batch and then fixes what its closing review found, rather than
breaking off mid-edit.

### Why the Reply Names the Fix

The developer still learns of every fix, after the fact rather than before it. A fix the reply does
not name is a change in the developer's pull request that nobody told them about, and a reviewer
meets it in the diff with no explanation.

## The Boundary of the Diff

The pull request's diff is the line, because it is the one boundary both the session and the
developer can check without judgment. The first row that fits a defect takes precedence:

| The defect                                                   | What governs it                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| Noticed while an addressing pass fixes a thread, in any code | The `pr-addressing` skill, which reports a second defect noticed while fixing the first rather than fixing it |
| In code the branch adds or modifies                          | This page: the defect is fixed in the pull request, and the reply names the fix                               |
| In code the branch does not touch                            | The adjacent-finding question, asked at the end of the turn                                                   |

The adjacent-finding question in [Questions to the Developer](./questions-to-the-developer.md) opens
on problems the request did not name, and a defect in the diff was not named either. It is still not
an adjacent finding, because it sits inside the work the request did name, so that question does not
reach it.

A defect the session itself notices one directory over, in code the branch never touched, is not
part of the requested work. Fixing it would widen the pull request past what the developer asked
for, so it stays an adjacent finding and keeps the answers that question offers.

A reviewer's comment on the same code is a different thing, because the comment itself requests the
change. It is review feedback, and the addressing pass answers it as a Fix on the same terms as any
finding: it is declined only on a ground
[A Decline Rests on One of Three Grounds](./code-review.md#a-decline-rests-on-one-of-three-grounds)
admits, and put to the developer only where it is a big decision. Treating it as an adjacent finding
would ask the developer where a change goes that a reviewer has already asked for in this pull
request.

### Why an Addressing Pass Keeps Its Own Rule

An addressing pass answers a reviewer, and each push in it is read against the threads it answers. A
second fix folded into a thread's commit leaves the reviewer unable to tell which change answers
their comment, so the `pr-addressing` skill reports such a defect instead of fixing it. Inside the
pass the skill wins, and this page covers every other point in the pull request's life, the closing
review of a batch of work included.

A design-level finding a review raised against code the pull request adds or modifies is a defect in
the diff like any other, so a self-review's design findings are fixed in the pull request rather
than parked as questions. The skill puts one to the developer only where it is a big decision, as
[What Makes a Decision Big](./questions-to-the-developer.md#what-makes-a-decision-big) defines one.

## Relation to the Unsolicited-Changes Rule

[Agent Behavior](./agent-behavior.md) bans unsolicited changes: a fix adjacent to the requested one
needs its own approval. This page narrows that ban and never contradicts it. The ban reaches a fix
beside the requested one, and a defect in the code the pull request adds or modifies is part of the
requested work rather than beside it.

## Alternatives Rejected

Two other defaults were weighed and rejected:

- **Put every defect to the developer**: each question costs a turn and returns the one answer a
  defect in the requested work admits, so the developer spends attention confirming the obvious.
- **Defer every defect to a follow-up**: the pull request merges with a known defect, and the
  follow-up depends on a record outliving the session that found it.
