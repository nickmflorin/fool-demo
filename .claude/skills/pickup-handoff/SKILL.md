---
name: pickup-handoff
description:
  Pick up a handoff another session wrote to the gitignored store, read it, check that the branch
  and worktree it names still match, delete it, and continue the work from its Next list. Use when
  the developer says "pick up the handoff", "continue from the handoff", "resume the handoff",
  pastes a message that names a handoff, or invokes /pickup-handoff. A handoff is taken by one
  session only, so it never reads a handoff another session has claimed. Writing a handoff is the
  handoff skill, copying its pickup message is the copy-handoff skill, and listing the handoffs is
  the list-handoffs skill.
argument-hint: '[<slug>]'
---

# Pick Up a Handoff

A handoff is a file in `.store/.data.local/handoffs/`, written by `handoff` and shared by every
checkout on the machine. This skill takes one for the current session, reads it, deletes it and
starts the work. The deletion is the pickup's last step, never its first, so a handoff that cannot
be used is not lost.

## 1. Choose the Handoff

The slug is optional. Use the slug the developer or the pasted message names where there is one, and
go on to step 2. Without one, run the `list-handoffs` skill and write its list in the reply. A file
whose name ends in `.claimed.md` was taken by another session: never take it unless the developer
names it, because its session may still be reading it.

Then ask which handoff to take, as one prompt. The prompt tool takes at most four options, so offer
the three newest unclaimed handoffs, each labeled with its number and slug, and leave the rest to
the developer, who types a number or a slug under Other. Where only one handoff is unclaimed, name
it in the question and offer to take it. Where none is, say so and stop.

## 2. Claim It

Claiming is a move, and a move succeeds for one session only, which is how two sessions are kept
from picking up the same handoff:

```bash
mv .store/.data.local/handoffs/<slug>.md .store/.data.local/handoffs/<slug>.claimed.md
```

Where the move fails because the file is gone, another session claimed it first. Say so and stop.

## 3. Read It and Check the Checkout

Read the claimed file in full, then every file listed under its Read First heading. Compare the
branch and worktree the handoff names with this session's own:

```bash
git branch --show-current
git rev-parse --show-toplevel
```

Where they differ, say how and ask whether to continue in this checkout. Where the developer says
no, release the claim and stop:

```bash
mv .store/.data.local/handoffs/<slug>.claimed.md .store/.data.local/handoffs/<slug>.md
```

## 4. Delete It and Continue

Once the file is read and the checkout is confirmed, delete it, since a handoff exists to be read
once:

```bash
rm .store/.data.local/handoffs/<slug>.claimed.md
```

Anything the work still needs from the handoff is carried into the session's own plan, the pull
request or a new handoff before the session ends. Begin with the first item of the Next list, and
treat each Open Decisions entry as a question for the developer, never as settled.
