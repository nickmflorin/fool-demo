---
description:
  'A session that tells the developer decisions are waiting on them writes the count the status line
  shows in the same turn, and keeps it current as items are answered or held'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.session']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/pending-decisions.md -->

# Pending Decisions

A session that tells the developer decisions are waiting on them writes the count the status line
shows, in the same turn, and keeps it current. The rule applies whether or not the `ask-me` skill
(`.claude/skills/ask-me/SKILL.md`) has been invoked. That skill runs the flow that asks the items,
and it follows this rule for the count.

## When to Write the Count

- When a reply ends with the count and the one-line list of decisions for the developer, write the
  count in that turn.
- When the developer answers or holds an item, write the count again.
- When no decision remains, write zeros.
- A held item still counts as waiting.
- A session that never lists decisions writes nothing.

## What the Count Holds

- **Blocking**: an item the session cannot continue or finish without.
- **Waiting**: an item that can wait.

<!-- only: claude -->

## The File

- The path is `.store/.data.local/statusline/decisions/<session id>.json`, where the session id is
  the value of the environment variable `CLAUDE_CODE_SESSION_ID`.
- The content is `{ "blocking": n, "waiting": m }`.
- The next write overwrites a file left from an earlier count.

## How to Write It

- Name the store by its absolute path in the main checkout, the first entry `git worktree list`
  prints, never by the relative `.store`. In a worktree `.store/.data.local` is a symlink into the
  main checkout, and the harness prompts for any path that resolves through it.
- Run `mkdir -p <main checkout>/.store/.data.local/statusline/decisions` in one call.
- Then, in a call of its own, run one `printf` redirected to the file.
- Never use `Write`: a worktree session reaches the store through a symlink the harness refuses it
  for.
- Never put the JSON in a heredoc, and never chain the two commands: a worktree session's shell
  refuses both as too complex to verify.
- Where `CLAUDE_CODE_SESSION_ID` is empty, skip the write and say so in the reply, because a file
  named for an empty id is read by no session.

```bash
# Correct: the main checkout's absolute path, with one call for the directory and one for the count.
mkdir -p <main checkout>/.store/.data.local/statusline/decisions
printf '%s\n' '{ "blocking": 1, "waiting": 3 }' > <main checkout>/.store/.data.local/statusline/decisions/"$CLAUDE_CODE_SESSION_ID".json

# Disallowed: the relative path resolves through a worktree's symlink, which prompts.
mkdir -p .store/.data.local/statusline/decisions

# Disallowed: the two commands are chained and the JSON sits in a heredoc, which a worktree
# session's shell refuses.
mkdir -p <main checkout>/.store/.data.local/statusline/decisions && cat > <main checkout>/.store/.data.local/statusline/decisions/"$CLAUDE_CODE_SESSION_ID".json <<'EOF'
{ "blocking": 1, "waiting": 3 }
EOF
```

<!-- /only -->

```text
Correct: the reply lists four decisions, and the count is written in the same turn.
  "There are 4 things I need your decision on: ..." (then the printf call, 1 blocking and 3 waiting)

Disallowed: the reply lists the decisions and leaves the count to the skill, so the status line
shows nothing until the developer opens it.
  "There are 4 things I need your decision on: ..." (no write)
```
