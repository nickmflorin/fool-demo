---
description:
  'After a workflow skill runs, a correction, an unanticipated gate failure, or "remember this"
  triggers an offer to save the lesson in the skill, a local rule or skill, or memory'
select:
  acts: ['read']
enforcement:
  - type: 'review'
    reviewers: []
    classifications: ['process.skills']
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/self-improving-skills.md -->

# Self-Improving Skills

After a workflow skill (a commit flow, a PR flow, a generator) completes, check for a signal that
the session produced a lesson worth saving, in the skill or in one of the other destinations below.

## Signals

- **The user corrected the output**: edited a draft, overrode a choice or pushed back on a step.
- **A gate failed in a way the skill did not anticipate**: a hook, linter or check flagged something
  the skill's instructions should have prevented.
- **The user says "remember this"**: a strong save signal.

## The Ask

- **When a signal fires, offer four destinations and let the user pick.**

The offer reads:

```text
You corrected the [specific thing]. Where should this lesson go?

[y] skill: update the [skill-name] skill (.claude/skills/[skill-name]/SKILL.md) for everyone
    (diff shown before applying)
[l] local: save it as a local-only rule or skill on this machine, never committed
[m] memory: save it as a personal-memory note
[n] no: one-off, don't generalize
```

- **On `y`**: identify the section the lesson belongs in, propose a concrete edit with the diff
  shown before applying, and keep the addition to one table row or one sentence. After applying, say
  what was added so it can be rolled back.
- **On `l`**: write a local rule for a standing convention or a local skill for a procedure, through
  `ai-adding-rule` or `ai-adding-skill`, which place it in the main checkout's local corpus. Nothing
  committed changes, and no committed file names the local item.
- **On `m`**: save to persistent memory as `feedback`.
- **On `n`**: change nothing.

## Over-Fitting Guard

- **Before proposing an edit, check whether the skill already encodes the lesson.** If it does, say
  "I already have a rule for this" rather than duplicating it.
- **Prefer `[m]` when the correction looks situational rather than structural, such as a one-off
  owing to this branch or this deadline.**
- **Prefer `[l]` when the correction is structural but belongs to this machine's way of working and
  should not bind other contributors.**
- **A practice worth repeating for everyone goes to `[y]` or a committed rule, never only to
  `[l]`.** The page `docs/wiki/practices/workflow/questions-to-the-developer.md` sets this.
