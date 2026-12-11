# Workflow

This module holds the conventions that govern how a session works: which tools it reaches for, how
far it ranges, and how it handles knowledge and change.

## Sections

1. [After a Push](./after-push.md): After the session's own push to a pull request the developer
   opened, a failing CI run, review feedback and a conflict with the base are each handled by their
   `afterPush` policy, within fixed limits on pushes, in one order the session plans from what is
   open, and the work in progress never stops for them
2. [Agent Behavior](./agent-behavior.md): Verify rather than recall, answer definitively, make only
   the change asked for, take the cheapest route that stays correct, and track multi-step work
<!-- <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run -->
3. [Autopilot](./autopilot.md): Under autopilot a hook takes each question's recommended option,
   never one with no recommendation or one that deletes data, merges or writes to a branch no
   takeover names; a refused question parks its pull request, and every choice is recorded as chosen
   by autopilot
4. [Change Scope](./change-scope.md): Find the call sites before editing a shared module, mirror the
   most recent real example, and escalate past the named thresholds
5. [Checkout Selection](./checkout-selection.md): Which checkout the work belongs in, decided before
   the first edit, and why a branch is never switched out from under another checkout
6. [Code Review](./code-review.md): A finding needs reachable harm, an authority that caps its
   severity, and a refutation only where one is asked for; comments post to a pending review unless
   an action was named
7. [Debug Output](./debug-output.md): A line added to inspect a run is stripped before the commit,
   whatever the scope of the request
8. [Defects in the Diff](./defects-in-the-diff.md): A defect found in code the pull request adds or
   modifies is fixed in that pull request, never deferred and never put to the developer as a
   question about where it goes, and the reply names the fix; code the branch does not touch stays
   an adjacent finding
9. [Docs Follow the Change](./docs-follow-the-change.md): A change searches every documentation
   surface for each name it altered and corrects what it made false; a stale page left uncorrected
   is asked about, never mentioned in passing
10. [Duplicate Posts](./duplicate-posts.md): A duplicate of the session account's own post on a pull
    request is reconciled at once through the recorded route, with no question and whatever its
    cause, and a repair that fails goes to the developer with its facts
11. [Feedback Classification](./feedback-classification.md): A review item is a finding, a question
    or a note, rated from property answers it cites with evidence through a fixed grid and ordered
    adjustments; the open items decide the event, every item gets a reply, and nothing merges open
12. [Inefficiency Remarks](./inefficiency-remarks.md): A remark on the session's own wasted tokens,
    time or rework names a concrete fix in rules, hooks, skills, agents or tooling and asks whether
    to make it, in the same reply
13. [Integration Branch](./integration-branch.md): An integration branch is a remote branch under
    `integration/` that an open or draft pull request has as its head or base; a session finds it
    each time, takes as its default base only one whose pull request into `main` the developer
    opened, ignores a stale one, and stops where two or more of the developer's are active
14. [Issue Details Follow Decisions](./issue-details-follow-decisions.md): An issue is never the
    authority on a design, so its implementation details, a criterion naming a design choice
    included, yield to a decision made in the session, and the issue is amended so the pull request
    still closes it
15. [Open Work Is Recorded](./open-work-is-recorded.md): A task that ends with open work records
    each item where it is tracked before its final reply
16. [Pending Decisions](./pending-decisions.md): A session that tells the developer decisions are
    waiting writes the count the status line shows in the same turn, and keeps it current
17. [PR Descriptions](./pr-descriptions.md): A PR, issue or review body is never hard-wrapped: one
    line per paragraph, wrapped by the renderer; and a push that makes an open pull request's body
    false updates it
18. [PR Session Claims](./pr-session-claims.md): Only one session works on a pull request at a time;
    a session owns it from its first change, and the session the developer asked does the work
19. [Questions to the Developer](./questions-to-the-developer.md): A question goes to the developer
    only where its answer is theirs, never a verdict a rule gave or a point the request settled; an
    adjacent finding and repository friction are asked at the end of the turn with a fixed answer
    set
20. [Rule Precedence](./rule-precedence.md): Committed rules outrank local ones, which outrank
    existing code; a conflict between them is reported, never resolved silently
21. [Secrets](./secrets.md): No credential and no `.env` file ever enters the repository; a
    committed secret is rotated, never deleted in a follow-up commit
22. [Self-Improving Skills](./self-improving-skills.md): A correction after a workflow skill runs
    triggers an offer to save the lesson in the skill, a local rule or skill, or memory
23. [Settings Scope](./settings-scope.md): A change to Claude Code's permissions, environment
    variables, hooks or enabled skills and plugins lands in the repository's
    `.claude/settings.local.json`, never the user-level settings unless the developer names the
    global scope
24. [Skill Names](./skill-names.md): A skill is named namespace, then the -ing verb, then its
    object; a vendored skill and one named before the convention keep their names
25. [Subagent Dispatch](./subagent-dispatch.md): One deliverable per subagent, on files no other
    agent holds, with only the rules governing them, writing from its first decided file; a small
    step stays in the dispatching session, a later step continues the agent that holds the rules,
    and the report is short
26. [Tool Selection](./tool-selection.md): Read/Edit/Write and `rg` rather than shell equivalents,
    and yarn rather than npm or npx
27. [Trial Merge](./trial-merge.md): Conflicts with the pull request's base are detected by a merge
    in the object store that never touches the checkout, before a PR opens or a rebase starts, and a
    conflict is resolved without dropping the branch's own change
28. [Troubleshooting Entries](./troubleshooting-entries.md): A local failure whose fix no commit can
    carry earns a catalogue entry, written as the symptom presented rather than as it was understood
29. [Unanswered Questions](./unanswered-questions.md): A question that closes with no answer from
    the developer is held as undecided; a locally defined fallback is named as chosen by timeout,
    and a timeout never chooses a destructive or outward action
30. [Verification Commands](./verification-commands.md): The compiler, the linter and the test
    suites never run on your own initiative
31. [Work Attribution](./work-attribution.md): Every PR links an issue and every issue carries a
    milestone; commit types state what the change did, not how large it felt
32. [Stay in Your Own Checkout](./worktree-isolation.md): Work only in the checkout the session
    started in; never read, edit, or point configuration at a sibling

## Content

These rules apply to every session regardless of which files it touches, which is why they read as
dispositions rather than as conventions about code.

### What Belongs Here

This module sets how a session conducts itself: the tools it uses, the boundaries it keeps, how it
establishes knowledge, how it communicates and how it tracks its tasks.

### What Does Not

Three neighboring subjects have modules of their own:

| Not this                            | It goes here instead                        |
| ----------------------------------- | ------------------------------------------- |
| The shape of the code being written | [code-quality/](../code-quality/index.md)   |
| How documentation is structured     | [documentation/](../documentation/index.md) |
| What a command does                 | [Reference](../../reference/index.md)       |
