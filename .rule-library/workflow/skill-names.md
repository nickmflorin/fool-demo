---
description:
  'A skill is named <namespace>-<verb>ing-<object>; a vendored skill keeps its upstream name, a
  closed list of skills is exempt, and one named before the convention keeps its name until a change
  renames it'
paths:
  - '.claude/skills/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.naming', 'ai.skills']
  - type: 'hold'
    'on': 'create'
---

<!-- Parity: keep in sync with docs/wiki/practices/workflow/skill-names.md -->

# Skill Names

Name a committed skill `<namespace>-<verb>ing-<object>` in hyphen-case:

- **Namespace**: the area the skill works in, such as `ai` for the agent corpus (its rules, skills,
  agents and hooks), `docs` for documentation, `pr` for a pull request and `local` for this
  checkout. The `local` namespace names what a committed skill works on, and is not the `.local`
  marker that keeps a file out of git.
- **Verb**: the `-ing` form of what the skill does.
- **Object**: what the skill acts on, left off where the namespace and the verb already name the
  work. Its number follows what one run acts on: singular for one item, and plural for a set.
- A name whose object's number predates that requirement changes only when other work edits the
  skill.

```text
Correct: the namespace leads, the -ing verb follows, and the object closes where one is needed.
  docs-writing-release-notes
  ai-adding-rule
  pr-reviewing

Disallowed: no namespace leads, and the verb is a noun or an imperative rather than an -ing form.
  release-notes-writer
  write-release-notes
```

- A skill takes the existing namespace for its area, and a new namespace only for an area no
  existing one names.
- A skill whose directory carries the gitignored `.local` marker belongs to one machine, and its
  name is outside this rule.
- A vendored skill, one whose `metadata.json` records an `upstream`, keeps its upstream name.
- A skill named before this rule keeps its name until a change that already edits it renames it,
  through the `ai-modifying-rule-skill` skill. Its name is migration debt, never precedent, and a
  new skill never copies its form.
- A hidden forwarding alias may carry an imperative name. It sets `disable-model-invocation: true`
  and runs another skill with the same arguments, and `review-pr`, which runs `pr-reviewing`, is the
  only one. A further alias is added only by amending this rule.
- Nothing checks a name: the `ai-adding-skill` skill applies this rule when a skill is created, and
  review applies it to a new skill's diff.

## Exceptions

- **The skills in the table below are exempt from the pattern.**
- **The list is closed, and adding a skill to it is the developer's decision.**

| Skill                | Why it keeps its name                                             |
| -------------------- | ----------------------------------------------------------------- |
| `ask-me`             | A developer types it by hand, often several times in one session  |
| `docs-plan-status`   | A developer types it by hand, often several times in one session  |
| `handoff`            | A developer types it by hand, often several times in one session  |
| `pickup-handoff`     | A developer types it by hand, often several times in one session  |
| `copy-handoff`       | A developer types it by hand, often several times in one session  |
| `list-handoffs`      | A developer types it by hand, often several times in one session  |
| `integration-branch` | The practice was already run under the name when it was committed |
| `integration-batch`  | The practice was already run under the name when it was committed |
