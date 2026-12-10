---
name: list-handoffs
description:
  List the handoffs that currently exist in the gitignored store, newest first, each with its slug,
  the work its title names, its branch, its worktree and the date it was created. Use when the
  developer says "list the handoffs", "what handoffs are there", "show me the handoffs", "is there a
  handoff for this", or invokes /list-handoffs. It only reads, so every handoff stays where it is,
  and it reads the store alone. Writing a handoff is the handoff skill, copying its pickup message
  is the copy-handoff skill, and taking one is the pickup-handoff skill.
---

# List the Handoffs

A handoff is a file in `.store/.data.local/handoffs/`, which git ignores and every checkout on the
machine shares. This skill reports what that directory holds and changes nothing in it. It never
claims, reads aloud the body of, copies or deletes a handoff, and it never searches anywhere but the
store: an empty store means no handoff exists.

## 1. List the Store

List the directory, the most recently created first. A handoff is written once, so its modification
time is its creation time:

```bash
ls -1t .store/.data.local/handoffs/
```

In a worktree session, name the store by the main checkout's absolute path, the first entry
`git worktree list` prints, because the harness prompts for a relative `.store` path that resolves
through the symlink.

## 2. Read Each Handoff's Front Matter

For each file, read its front matter and its title line with `Read`, from the top of the file down
to the line that opens `# Handoff:`, so the body stays unread however many fields the front matter
holds. The front matter holds `created`, `repository`, `branch`, `worktree` and `pull-request`, and
the title follows the front matter's closing `---`.

## 3. Report

Write one numbered list, newest first, one line per handoff: the slug (the file name without `.md`),
the work its title names, the branch, the worktree and the creation date. A file whose name ends in
`.claimed.md` was taken by a session that is picking it up: list it last, mark it taken, and give
its slug without the `.claimed` suffix.

```text
Correct: one line per handoff, newest first, and a taken one last.
  1. 2026-11-16-eslint-filter-equality-rule: the ESLint rule that flags an equality check inside a
     filter · feat/3718-ledger-rebasing-pipeline · .claude/worktrees/ledger-rebasing-pipeline · 2026-11-16
  2. 2026-11-10-session-rails-resume (taken): resuming the session rails · feat/rails · none · 2026-11-10
```

Where the directory holds no file, say that no handoff exists and stop. Run on its own, end with one
line naming the way to take one: `/pickup-handoff <slug>`.
