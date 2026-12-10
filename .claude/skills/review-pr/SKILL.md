---
name: review-pr
description:
  A typed shortcut for pr-reviewing. Typing /review-pr 3308 runs pr-reviewing 3308, with every
  argument forwarded untouched. It is hidden from automatic selection, so it runs only when the
  developer types /review-pr; a request to review a pull request is pr-reviewing's, and this skill
  is never chosen for it.
argument-hint: '[<pr> ...] [flags]'
disable-model-invocation: true
---

# Review a Pull Request

A typed shortcut for the `pr-reviewing` skill. It adds nothing of its own: it runs `pr-reviewing`
with the arguments it was given, and the review, its modes and its flags are that skill's.

## 1. Run `pr-reviewing`

Invoke the `pr-reviewing` skill with `$ARGUMENTS` forwarded untouched, so `/review-pr 3308` runs
`pr-reviewing 3308`. Do not reorder, reword or drop an argument, and do not add one.
