---
name: local-editing-files
description:
  Changes the main checkout's local files from a session in a worktree, by leaving the worktree,
  making the edit in the main checkout, and returning. Use when the developer says "change my
  CLAUDE.local.md", "edit the local settings", "update that local file", or when the work needs a
  file changed that git ignores and whose name carries the .local. marker or that sits under a
  local/ or .local/ directory, such as CLAUDE.local.md, settings.local.json or .claude/local/, while
  the session is in a worktree. A local rule or skill goes through ai-modifying-rule-skill,
  ai-adding-rule or ai-adding-skill instead.
---

# Local Files From a Worktree

Claude Code refuses an `Edit` or `Write` to the main checkout from a session isolated in a worktree,
and no setting, permission rule or hook exempts a path from that guard. The local files exist only
in the main checkout, so the session goes to them: it leaves the worktree, edits them there, and
comes back. Invoking this skill is the developer's request to exit and re-enter the worktree. It
never edits a tracked file, and it never edits a local rule or a local skill.

A file counts as local when git ignores and does not track it, and its name or the name of a
directory above it holds `.local.` or ends in `.local`, or it sits under a directory named `local`.
Nothing else in the main checkout is touched by this skill.

## 1. Record Where the Session Is

Record the worktree's path, which is where the session returns:

```bash
git rev-parse --show-toplevel
```

Find the main checkout's path as the first entry `git worktree list` prints:

```bash
git worktree list
```

Read the local files to change now, by their absolute paths in the main checkout. Reads are allowed
from a worktree, and every edit below needs its file read first.

## 2. Leave the Worktree

Call `ExitWorktree` with `action: "keep"`. Never `"remove"`, which deletes the worktree and its
branch, where the rest of the session's work lives.

Where `ExitWorktree` reports that no worktree session is active, the session was launched inside the
worktree rather than entered with `EnterWorktree`, and it cannot reach the main checkout. Stop and
hand the developer the exact path in the main checkout and the text to place there.

## 3. Edit Only Local Files

The session is now in the main checkout, which may carry another session's uncommitted work. Make
the `Edit` and `Write` calls to local files and nothing else:

- no branch switch, and no `git` command that writes
- no formatter or checker run across the checkout
- no edit to a tracked file
- no edit to a local rule or a local skill, which go through `ai-modifying-rule-skill`,
  `ai-adding-rule` or `ai-adding-skill`, because those carry the mirrors, links and
  `CLAUDE.local.md` pointer a rule or a skill needs

Batch the edits: one exit and one return per request, however many local files it touches.

## 4. Return to the Worktree

Call `EnterWorktree` with `path` set to the worktree recorded in step 1, then confirm the session is
back on the branch it left:

```bash
git branch --show-current
```

A change to a committed file never rides along. It is made in the worktree after returning.

## 5. Report the Changed Files

List which local files changed, with their paths, in one short list.

## Limits of This Skill

- This runs in the main session only. A subagent cannot use `ExitWorktree` or `EnterWorktree`, so a
  local-file change a subagent needs comes back to the main session to make.
- A background job can carry an isolation guard of its own that refuses the edit even after
  `ExitWorktree`. Where the refusal appears anyway, stop and hand the developer the path and the
  text to place, as step 2 does.
