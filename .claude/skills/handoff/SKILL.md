---
name: handoff
description:
  Write a handoff that lets another or a later Claude session continue this session's work, keep it
  in the gitignored store, and print a ready-to-paste message that names it. Use when the developer
  says "create a handoff", "hand this off", "write this up for the next session", "save the session
  state", or invokes /handoff. It never commits the handoff, and it never starts the work it
  describes. Picking a handoff up is the pickup-handoff skill, and copying its pickup message again
  is the copy-handoff skill.
argument-hint: '[<what to hand off>]'
---

# Create a Handoff

A handoff carries one session's state to a reader who has none of its context. It lives in the
store's data directory, `.store/.data.local/handoffs/`, which git ignores and every checkout on the
machine shares, so a session in any worktree can pick it up. The handoff is a file named by a slug,
and the pickup deletes it.

## 1. Settle What Is Handed Off

Where the conversation makes the work obvious, proceed. Where it does not, ask which work, branch,
pull request or issue the handoff covers, in one prompt with the candidates as options.

## 2. Gather the Facts

Read the facts from the checkout instead of recalling them:

```bash
git branch --show-current
git status --short
git log --oneline origin/main..HEAD
git rev-parse --show-toplevel
```

The pull request, where one exists, comes from the GitHub tools. Where the session is not in a git
repository, the handoff says so in place of these lines.

## 3. Choose the Slug and Write the File

The slug is the date and a short kebab-case topic, such as `2026-11-10-session-rails-resume`. List
`.store/.data.local/handoffs/` before writing, and take a different slug where that one exists.

Write `.store/.data.local/handoffs/<slug>.md` with this shape:

```markdown
---
created: YYYY-MM-DD
repository: <absolute path of the checkout>
branch: <branch>
worktree: <absolute path, or none>
pull-request: <title and number, or none>
---

# Handoff: <the work>

## Read First

<files and documents, by path, in the order to read them>

## Done

<what is finished, with commit hashes>

## Next

<the concrete next steps, in order>

## Open Decisions

<what the developer still has to settle, each with its recommendation>

## Gotchas

<what cost this session time, so the next one does not pay it again>
```

A handoff links the plan or the issue the work serves and never repeats it. It states a decision as
settled where the session settled it.

A worktree session reaches the store through a symlink into the main checkout, and the harness
refuses `Write` and `Edit` for a path that resolves there. In that case, write the file with `Write`
to a file in the session's scratchpad directory, which is always writable, and then move it with one
simple command in a call of its own, because a worktree session's shell refuses a heredoc as too
complex to verify. Name the store by its absolute path in the main checkout, the first entry
`git worktree list` prints, because the harness prompts for any relative `.store` path that resolves
through the symlink. Where the directory does not exist yet, create it first with
`mkdir -p <main checkout>/.store/.data.local/handoffs` in a call of its own.

```bash
cp <scratchpad file> <main checkout>/.store/.data.local/handoffs/<slug>.md
```

## 4. Copy the Pickup Message

Run the `copy-handoff` skill for the slug. It builds the message that names the handoff, copies it
to the clipboard and replies with the handoff's path and the message, and it is the one place that
message and the clipboard commands are written. Then stop, unless the developer asked for a session
to be started on the handoff.

## 5. Start a Background Session Where the Developer Asks

Where the developer asks for another session to take the handoff ("start a session on it", "kick
this off in the background"), run the `sessions-starting-background` skill with the pickup message
as the prompt. That skill is the one place the command that starts a session is written, and it
starts one without a handoff where the developer asks for a session on other work.
