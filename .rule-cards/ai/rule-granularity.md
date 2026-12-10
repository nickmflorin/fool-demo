<!-- Generated from .rule-library/ai/rule-granularity.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4e33a5c7e195 -->

# Rule Granularity

A rule governs one construct: one kind of code a write either carries or does not, such as a slot
prop, a hook call, a class list or an import.

## One Construct per Rule
- **Every section of a rule governs the same construct**, so one write gate in `tooling/monorepo/src/model/rules/selection/gates/` could hold the rule on exactly the writes it governs.
- **The construct is decided from the code the rule applies to**, whether or not a gate exists for it yet.
- **A rule with no gate is split on the same line a gated one would be.**
- **A requirement about an act the text does not show**, such as adding a dependency, is its own rule, never a section of a rule about a construct a pattern can find, since a rule cannot carry both a `warn` hold entry's `when` and a gate.

## Split Before Extending
- **Before a section is added to a rule**, check that it governs the rule's existing construct.
- **A rule that already mixes constructs is split first**, in the same change, and the new section lands in the part that governs its construct.
- **Each rule a split produces gets a gate** where a detector can find every write that carries its construct, per the section "A Gate Never Misses a Write Its Rule Governs", and the split names each rule whose construct no detector can find that way.

## A Gate Never Misses a Write Its Rule Governs
- **A detector added or changed is acceptable only if it never misses a write its rule governs.**
- **A replay of recorded writes prices a detector and never proves it.**
- **A detector is not added without a no-miss argument from the construct**: every write that carries the construct carries what the detector finds, on every write shape the gate judges.
- **Where no such argument exists, the rule stays held on its `paths`** until an exact route does, and the route is named rather than approximated.

## A Subject That Splits Becomes a Folder
- **A subject split into several rules becomes a folder of rules**, each stem naming its construct in full so that it reads alone in a gate denial or an index.
- **The folder's wiki directory, where its rules have pages of their own, carries an `index.md`** listing those pages, and the library folder carries none.

## Merge Only the Same Construct
- **Two rules merge only where they govern the same construct and state the same requirement.**
- **Rules that share a subject and differ in construct stay apart.**
- **A rule a change leaves with one section, whose construct a sibling rule governs**, is folded into that sibling, and its faces are deleted.

## A Split or a Merge Carries Every Face
- **A split or a merge carries the library file and the page that argues it**, the page argued and pinned by its `<!-- Rule-sync: … -->` digest.
- **A part of a split is argued in a section of its parent's page by default**: its `Parity` comment names the parent's page, and that section carries the part's named pin, `<!-- Rule-sync: <digest> <stem> -->`.
- **A part gets a page of its own only where its argument is a subject the parent's page does not hold.**
- **A section a split adds links each requirement to the rule that states it rather than restating it.**
- **A split or a merge carries the generated mirror and the `.claude/rules/` link**, written by `yarn rules:build`.
- **A split or a merge carries the wiki index entry of each page it adds**, in the directory's `index.md` or in the new folder's `index.md`, and a part argued on its parent's page adds none.
- **A split or a merge carries the gate**: one entry per gated rule in `TextDetectors` in `tooling/monorepo/src/model/rules/selection/gates/detectors.mts`, the rule listed in `TextGatedRules` in `tooling/monorepo/src/config/rules.mts`, and its cases in the gate specs under `tooling/monorepo/tests/model/rules/selection/gates/`.
- **Where no gate exists for a construct yet, the gate is proposed to the developer rather than left unmentioned.**
- **A split or a merge carries the rule id**: a `RuleIdKeys` entry in `tooling/monorepo/src/config/rules.mts` where the stem's last segment reads vaguely or another rule already takes it.
- **A split or a merge carries every reference** to a moved or removed stem, path or section, in rules, skills, pages and code.
- **A local rule, whose filename carries the `.local.` marker, has only its library file, mirror and link to carry.**

## Applying the Convention
- **An existing rule that mixes constructs is split when a change adds to, moves or rewrites one of its sections, never in a sweep.**

Full rule: .rule-library/ai/rule-granularity.md
