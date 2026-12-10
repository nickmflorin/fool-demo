<!-- Rule-sync: 4e33a5c7e195 -->

# Rule Granularity

This page argues why a rule governs one construct, one kind of code a write either carries or does
not, and why a rule that has grown to govern several is split before anything else is added to it.

## Why the Unit Is the Construct

The write gate decides, for each write, which write-only rules the agent must read before the write
lands. A rule with an entry in `TextDetectors` in
`tooling/monorepo/src/model/rules/selection/gates/detectors.mts` holds a write only where the part
of the file the write changes carries the construct the entry's pattern finds, and a rule with no
entry holds every write its `paths` select. A gate is a predicate over one construct, so a rule can
be gated precisely only where all of it is about that construct.

A rule that mixes constructs defeats the gate in either direction:

- **Gated on one of its constructs**, it never holds a write that carries only another, so the agent
  writes that code without reading the section that governs it.
- **Gated on all of them, or on none**, it holds every write that carries any of them, so the agent
  pays to read every section to write code that one section governs.

One rule per construct keeps each hold to the sections the write needs, and keeps a missed section
from going unread.

## Why the Line Is Drawn Before a Gate Exists

Most rules have no gate yet, and a rule without one holds on its `paths` alone, so granularity can
look as though it buys nothing until a gate is written. The split is drawn from the code anyway, for
two reasons:

- **Adding the gate is then a change to the gate table alone.** A rule already confined to one
  construct takes a gate entry without its text moving. A mixed rule has to be split first, which
  rewrites its stem, its page, its index entry and every reference to it, at the moment someone only
  meant to add a pattern.
- **The construct is the right reading unit without a gate.** A reader opening the rule, a reviewer
  applying it and an index listing it all meet one requirement under one name.

An act the text does not show, such as adding a dependency, is the one requirement no pattern can
find. Such a rule declares a `hold` entry with `severity: 'warn'` and a `when`, and holds no write,
and a rule carries such a `when` or a gate but never both, so a rule mixing an act with a construct
leaves its construct ungated for good.

## Why a Rule Is Split Before It Is Extended

The cheapest moment to keep a rule to one construct is when a section is added to it. A section on a
different construct, added to the nearest rule on the same subject, is the usual way a rule comes to
mix constructs, and every later addition finds the mix and follows it. Checking the new section's
construct before it lands, and splitting a rule that already mixes constructs before adding to it,
keeps the mix from growing.

```text
Disallowed: a section on the dialog's close icon is added to a rule that already mixes three
constructs.
  ui/components/dialogs.md   (focus trap, title element, close icon)

Correct: the rule is split by construct first, and the section lands in its own rule.
  ui/components/dialogs/dialog-focus-trap.md
  ui/components/dialogs/dialog-titles.md
  ui/components/dialogs/dialog-close-icon.md
```

## Why a Gate Never Misses a Write Its Rule Governs

The two ways a detector can be wrong cost different things. One that holds a write its rule does not
govern costs a read of the rule, once per context. One that misses a write its rule governs lets the
write land with the rule unread, and nothing afterwards says so: the agent never learns the rule
applied, the write gate reports nothing, and the defect reaches review or the branch. A detector is
therefore judged by its misses alone, and over-holding is the price it is allowed to pay.

A replay of recorded writes cannot settle that judgment. It answers how many contexts a detector
would stop holding, which is its cost, and a sample of the writes it drops is only as good as the
writes that happened to be recorded. A sample with no governed write in it shows that the recorded
writes did not exercise a gap, never that the gap is absent. A detector for a rule on hard-coded
timeouts, tuned until its sample was clean on `timeout: 30`, still releases
`setTimeout(retry, 30_000)`, a write the rule governs that the recorded writes never happened to
carry.

What does settle it is an argument from the construct: every write that carries the construct
carries the tokens or the syntax the detector finds, on every shape of write the gate judges, an
`Edit` of a few statements as well as a whole-file `Write`. A rule on promises has such an argument
where each of its requirements is about code that needs `async`, `await`, `Promise` or `.then(`, and
an edit that only adds a module-scope binding above a top-level `await` is closed by judging that
rule on the whole file. A construct that is semantic rather than syntactic, such as a type wider
than its value or a guard that narrows, has no such argument without the type checker, so its rule
stays held on its `paths`. Holding it costs reads; an approximate gate costs unread rules nobody
counts.

## Why a Split Subject Is a Folder, Named in Full

A subject that splits into several rules stays together as a folder, so a reader browsing the
library or the wiki still finds its rules in one place. Each stem still names its construct in full,
because the generated `RuleId` takes the stem's last segment as its key, and code names the rule by
that key alone. `dialogs/focus-trap` yields a key that says nothing about dialogs and collides with
any other focus-trap rule; `dialogs/dialog-focus-trap` says what it governs.

The wiki folder, where the folder's rules have pages of their own, carries an `index.md`, because
the wiki is navigated and the index describes the subject as a whole. The library folder carries
none, because a library file is loaded into a session on a path match, and an index there would be a
rule with no requirement.

```text
Correct: each stem names its construct, and the part is argued on its parent's page, which pins it.
  .rule-library/ui/components/dialogs/dialog-focus-trap.md
  docs/wiki/practices/ui/components/dialogs.md   (pins ui/components/dialogs/dialog-focus-trap)

Disallowed: a stem that leans on its folder for meaning, and an index in the library.
  .rule-library/ui/components/dialogs/focus-trap.md
  .rule-library/ui/components/dialogs/index.md
```

## Why Merging Is Narrow

Two rules on the same subject are not the same rule. A merge is right only where both govern the
same construct and state the same requirement, which makes one of them a second declaration of the
same fact. Merging rules that differ in construct rebuilds the mixed rule a split exists to undo.

The one merge a change forces is the leftover: a rule a change leaves with a single section, whose
construct a sibling already governs, is a second rule for that sibling's construct, so it folds into
the sibling and its own faces are deleted.

## Why a Split Carries Every Face

A rule exists as several files kept in step: the library file, the wiki page that argues it and pins
it by its `Rule-sync` digest, the generated mirror, the `.claude/rules/` link where it attaches on
read, the index entry, and, for a gated rule, the gate entry, its listing in `TextGatedRules` and
its spec cases. A `RuleIdKeys` entry in `tooling/monorepo/src/config/rules.mts` gives a rule a
distinct key where its stem's last segment would collide or read vaguely. A split or a merge that
moves the text and leaves any of these behind leaves a page arguing for a requirement its rule
dropped, a gate naming a stem that is gone, or a reference to a section that moved.
`yarn rules:check` catches a stale pin or mirror, and `docs:paths:check` and `docs:links:check`
catch a dead path or link, but a stem or a section named in plain prose passes every check, so the
change carries every face itself.

A construct with no gate yet gets one proposed to the developer, so the split records where a gate
is missing rather than leaving the rule held on its paths without anyone deciding that it should be.
The proposal is a detector with a no-miss argument, or the exact route one would need, never a
pattern a replay happened not to fault.

### Why a Part Is Argued on Its Parent's Page

Rule files are cut for loading, so the write gate can hold a write on the one construct it carries,
while a page is cut for reading, so a reader finds one argument per subject. Tying the two would
make every split write a page per part, and a reader would meet the parent's argument scattered
across several short pages. A part's `Parity` comment therefore names its parent's page by default,
and the section that argues the part carries the part's named pin:

```text
Correct: the part is argued in a section of its parent's page, which pins it by name.
  .rule-library/ui/components/dialogs/dialog-focus-trap.md        Parity names dialogs.md
  docs/wiki/practices/ui/components/dialogs.md
    ## Why Focus Stays in the Dialog
    <!-- Rule-sync: 0123456789ab ui/components/dialogs/dialog-focus-trap -->

Disallowed: the part gets a page that repeats a section of its parent's argument.
  docs/wiki/practices/ui/components/dialogs/dialog-focus-trap.md
```

A part earns a page of its own only where its argument is a subject the parent's page does not hold.
The section links each requirement to the rule that states it, since restating it would give the pin
one more sentence to reconcile by hand whenever the part changes, and the index lists pages, so a
part argued on its parent's page adds no entry.

## Applying the Convention

A rule that already mixes constructs is migration debt, per
[Change Scope](../workflow/change-scope.md): it is split in a change that adds to, moves or rewrites
one of its sections, and never in a sweep across the library, where the split would ride on work
that has no reason to touch it.
