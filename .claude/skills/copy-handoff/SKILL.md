---
name: copy-handoff
description:
  Copy the message that tells another Claude session to pick up a handoff to the clipboard, built
  from the handoff in the gitignored store. Use when the developer says "copy the handoff", "give me
  the handoff message", "put the pickup message on my clipboard", or invokes /copy-handoff. The
  handoff skill runs it as its last step. It only reads, so the handoff stays in the store until a
  session picks it up. Writing a handoff is the handoff skill, and picking one up is the
  pickup-handoff skill.
argument-hint: '[<slug>]'
---

# Copy a Handoff's Pickup Message

A handoff in `.store/.data.local/handoffs/` is deleted when a session picks it up, so the developer
carries the handoff to another session as a short message that names it. This skill builds that
message and puts it on the clipboard. It never copies the handoff file itself.

## 1. Choose the Handoff

Use the slug the developer or the calling skill names. Without one, list the directory and ask which
handoff to copy, as one prompt with each handoff as an option:

```bash
ls -1 .store/.data.local/handoffs/
```

A file ending in `.claimed.md` has been taken by a session that is picking it up, and it is copied
only when the developer names it.

## 2. Build the Message

Read the handoff's front matter for its repository, branch, worktree and pull request, and resolve
its absolute path, because the checkout the next session starts in may differ from this one:

```bash
realpath .store/.data.local/handoffs/<slug>.md
```

Build one message that a new session can act on with nothing else:

```text
Pick up the handoff <slug> with /pickup-handoff.
Repository: <path> · Branch: <branch> · Worktree: <path or none> · PR: <title and number, or none>
Handoff file: <absolute path>
<anything the handoff does not carry that the next session needs>
```

## 3. Copy It

Copy the message to the clipboard with `pbcopy` on macOS, or with `wl-copy` or
`xclip -selection clipboard` elsewhere. Write the message with `Write` to a file in the session's
scratchpad directory, then copy that file with one simple command in a call of its own, so nothing
in the text is expanded and a worktree session's shell has no heredoc to refuse:

```bash
pbcopy < <scratchpad file>
```

## 4. Report

Reply with the handoff's path, the message in a code block and a line saying the message is on the
clipboard. The handoff stays in the store.
