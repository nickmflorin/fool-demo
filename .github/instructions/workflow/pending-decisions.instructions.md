---
applyTo: '**/*'
description:
  'A session that tells the developer decisions are waiting on them writes the count the status line
  shows in the same turn, and keeps it current as items are answered or held'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/workflow/pending-decisions.md by `yarn rules:build` — edit the library file, never this one -->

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

```text
Correct: the reply lists four decisions, and the count is written in the same turn.
  "There are 4 things I need your decision on: ..." (then the printf call, 1 blocking and 3 waiting)

Disallowed: the reply lists the decisions and leaves the count to the skill, so the status line
shows nothing until the developer opens it.
  "There are 4 things I need your decision on: ..." (no write)
```
