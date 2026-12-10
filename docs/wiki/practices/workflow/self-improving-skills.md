<!-- Rule-sync: abc673171ef4 -->

# Self-Improving Skills

This page argues why a session's corrections to a workflow skill are saved where a later session
reads them, and sets how the offer to save one is made.

## Content

A workflow skill (a commit flow, a pull request flow, a generator) encodes a procedure, and every
session that runs it is a test of that encoding. When the user edits the draft the skill produced,
overrides a choice it made, or watches a gate fail on something the instructions should have
prevented, the session has found a gap between what the skill says and what the user actually wants.
Left alone, that gap reproduces: the same correction gets made next week, by hand, again.

Saving the lesson where a later session will read it closes the loop. After the workflow completes,
a correction signal triggers an offer, never an automatic edit, to save the lesson in the skill file
itself, in a local rule or skill, or in a memory note, so the fix lives outside one conversation's
history.

### What Belongs Here

This page sets which corrections signal a lesson, how the offer to save one is put as a choice of
four destinations, and what guards a skill against being fitted to one session.

### What Does Not

Two neighboring subjects are covered elsewhere:

- **How a skill is authored in the first place**: the repository's `ai-adding-skill` skill, at
  `.claude/skills/ai-adding-skill/SKILL.md`
- **How personal memory works**: the harness, rather than the repository

## The Signals That Trigger the Offer

Three signals mark a session as having found a lesson the skill lacks:

- **The user corrected the output**: edited a draft, overrode a choice, or pushed back on a step
- **A gate failed in a way the skill did not anticipate**: a hook, linter, or check flagged
  something the skill's instructions should have prevented
- **The user explicitly says "remember this"**: the strongest signal, and the one that skips any
  doubt about whether the lesson is wanted

## The Offer and Its Four Destinations

The offer names the specific correction and gives four destinations, because the right home for a
lesson is a judgment the user is better placed to make:

```text
You corrected the [specific thing]. Where should this lesson go?

[y] skill: update the [skill-name] skill (.claude/skills/[skill-name]/SKILL.md) for everyone
    (diff shown before applying)
[l] local: save it as a local-only rule or skill on this machine, never committed
[m] memory: save it as a personal-memory note
[n] no: one-off, don't generalize
```

The four differ in who the lesson binds and how long it lasts. A lesson saved to the skill binds
every contributor, so it earns its place only where the skill's own instructions were wrong. A local
rule or skill binds this machine's sessions and no one else's, which suits a way of working the user
wants kept without asking the team to adopt it. A memory note binds nothing and records what the
user said, which suits a lesson that is situational or that will expire.

On `y`, the edit is proposed as a diff before applying, targeted at the section the lesson belongs
in, and kept tight: one table row or one sentence beats a paragraph, because a skill that grows a
paragraph per correction becomes unreadable in a quarter. After applying, the addition is named so
it can be rolled back if it generalizes poorly.

On `l`, a standing convention becomes a local rule and a procedure becomes a local skill, each
written through `ai-adding-rule` or `ai-adding-skill`, which place the file in the main checkout's
local corpus. No committed file changes and none names the local item. On `m`, the lesson saves to
persistent memory as feedback. On `n`, nothing changes.

## Over-Fitting Guard

A single correction is a weak signal, and the failure mode of this pattern is a skill fitted to one
session's taste. Before proposing an edit, check whether the skill already encodes the lesson. If it
does, the right response is "I already have a rule for this," not a duplicate.

Two destinations absorb a correction that should not reach the skill:

- **`[m]` for a situational correction**: a one-off owing to this branch, this deadline or this
  file, where memory keeps the context without committing anything to a rule the next session may
  not want
- **`[l]` for a structural correction that is this machine's own**: a convention worth enforcing in
  every session here, which the team has not adopted and the skill therefore does not carry. A
  practice worth repeating for everyone goes to `[y]` or a committed rule instead, because
  [Questions to the Developer](./questions-to-the-developer.md) holds that such a practice never
  lives only in a note on one machine.
