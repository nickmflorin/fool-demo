---
description:
  'Every rule governs one construct, decided from the code it applies to, so one write gate could
  target it alone; a section governing another construct goes to its own rule, a rule mixing
  constructs is split before it is extended, and a gate never misses a write its rule governs'
paths:
  - '.rule-library/**/*.md'
  - 'docs/wiki/practices/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ai.context']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ai/rule-granularity.md -->

# Rule Granularity

A rule governs one construct: one kind of code a write either carries or does not, such as a slot
prop, a hook call, a class list or an import.

## One Construct per Rule

- **Every section of a rule governs the same construct**, so one write gate in
  `tooling/monorepo/src/model/rules/selection/gates/` could hold the rule on exactly the writes it
  governs.
- **The construct is decided from the code the rule applies to**, whether or not a gate exists for
  it yet.
- **A rule with no gate is split on the same line a gated one would be.**
- **A requirement about an act the text does not show**, such as adding a dependency, is its own
  rule, never a section of a rule about a construct a pattern can find, since a rule cannot carry
  both a `warn` hold entry's `when` and a gate.

## Split Before Extending

- **Before a section is added to a rule**, check that it governs the rule's existing construct.
  Where it does not, it goes in the rule that governs its construct, or in a new one.
- **A rule that already mixes constructs is split first**, in the same change, and the new section
  lands in the part that governs its construct.
- **Each rule a split produces gets a gate** where a detector can find every write that carries its
  construct, per the section "A Gate Never Misses a Write Its Rule Governs", and the split names
  each rule whose construct no detector can find that way.

```text
Disallowed: a section on the dialog's close icon is added to a rule that already mixes three
constructs.
  ui/components/dialogs.md   (focus trap, title element, close icon)

Correct: the rule is split by construct first, and the section lands in its own rule.
  ui/components/dialogs/dialog-focus-trap.md
  ui/components/dialogs/dialog-titles.md
  ui/components/dialogs/dialog-close-icon.md
```

## A Gate Never Misses a Write Its Rule Governs

- **A detector added or changed is acceptable only if it never misses a write its rule governs.** It
  may hold writes the rule does not govern.
- **A replay of recorded writes prices a detector and never proves it.** A dropped sample with no
  governed write in it is a measure of cost, not evidence that nothing is missed.
- **A detector is not added without a no-miss argument from the construct**: every write that
  carries the construct carries what the detector finds, on every write shape the gate judges.
- **Where no such argument exists, the rule stays held on its `paths`** until an exact route does,
  and the route is named rather than approximated.

```text
Disallowed: a detector for a rule on timeouts, tuned until a replay's dropped sample was clean.
  /\btimeout\s*[:=]\s*\d/   (misses `setTimeout(retry, 30_000)`)

Correct: every requirement of a rule on promises needs one of the tokens, so no governed write
lacks them.
  /\basync\b|\bawait\b|\bPromise\b|\.then\s*\(/, on the whole file
```

## A Subject That Splits Becomes a Folder

- **A subject split into several rules becomes a folder of rules**, each stem naming its construct
  in full so that it reads alone in a gate denial or an index.
- **The folder's wiki directory, where its rules have pages of their own, carries an `index.md`**
  listing those pages, and the library folder carries none.

```text
Correct: each stem names its construct, and the part is argued on its parent's page, which pins it.
  .rule-library/ui/components/dialogs/dialog-focus-trap.md
  docs/wiki/practices/ui/components/dialogs.md   (pins ui/components/dialogs/dialog-focus-trap)

Disallowed: a stem that leans on its folder for meaning, and an index in the library.
  .rule-library/ui/components/dialogs/focus-trap.md
  .rule-library/ui/components/dialogs/index.md
```

## Merge Only the Same Construct

- **Two rules merge only where they govern the same construct and state the same requirement.**
- **Rules that share a subject and differ in construct stay apart.**
- **A rule a change leaves with one section, whose construct a sibling rule governs**, is folded
  into that sibling, and its faces are deleted.

## A Split or a Merge Carries Every Face

Each rule a split creates or a merge removes carries every face it has, in the same change:

- **A split or a merge carries the library file and the page that argues it**, the page argued and
  pinned by its `<!-- Rule-sync: … -->` digest.
- **A part of a split is argued in a section of its parent's page by default**: its `Parity` comment
  names the parent's page, and that section carries the part's named pin,
  `<!-- Rule-sync: <digest> <stem> -->`.
- **A part gets a page of its own only where its argument is a subject the parent's page does not
  hold.**
- **A section a split adds links each requirement to the rule that states it rather than restating
  it.**
- **A split or a merge carries the generated mirror and the `.claude/rules/` link**, written by
  `yarn rules:build`.
- **A split or a merge carries the wiki index entry of each page it adds**, in the directory's
  `index.md` or in the new folder's `index.md`, and a part argued on its parent's page adds none.
- **A split or a merge carries the gate**: one entry per gated rule in `TextDetectors` in
  `tooling/monorepo/src/model/rules/selection/gates/detectors.mts`, the rule listed in
  `TextGatedRules` in `tooling/monorepo/src/config/rules.mts`, and its cases in the gate specs under
  `tooling/monorepo/tests/model/rules/selection/gates/`.
- **Where no gate exists for a construct yet, the gate is proposed to the developer rather than left
  unmentioned.**
- **A split or a merge carries the rule id**: a `RuleIdKeys` entry in
  `tooling/monorepo/src/config/rules.mts` where the stem's last segment reads vaguely or another
  rule already takes it.
- **A split or a merge carries every reference** to a moved or removed stem, path or section, in
  rules, skills, pages and code.
- **A local rule, whose filename carries the `.local.` marker, has only its library file, mirror and
  link to carry.**

## Applying the Convention

- **An existing rule that mixes constructs is split when a change adds to, moves or rewrites one of
  its sections, never in a sweep.**
