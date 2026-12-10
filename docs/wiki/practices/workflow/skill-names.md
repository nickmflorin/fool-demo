<!-- Rule-sync: 8a0ed5b233a7 -->

# Skill Names

A skill's name leads with the area it works in, then the activity, then what the activity acts on.

## Content

A skill is invoked by its name, found by its name in the skill listing, and completed by its name
after a `/`. Each of those reads the name from the left, so the first segment decides which skills a
developer sees together. A name that opens on its area puts every skill for that area side by side,
and the `-ing` verb after it says what the skill is doing while it runs.

### What Belongs Here

This page sets the pattern a committed skill's name takes, which skills keep a name outside it, and
why nothing checks it. A skill whose directory carries the gitignored `.local` marker lives on one
machine, so no reviewer sees its name and nobody else invokes it, and the page does not reach it.

### What Does Not

Two neighboring subjects belong to skills of their own, both described in
[the skills reference](../../reference/ai/skills/index.md):

- **How a skill is added, and the other checks its name passes**: the `ai-adding-skill` skill
- **How an existing skill is renamed**: the `ai-modifying-rule-skill` skill

## The Pattern Is Namespace, Verb, Object

A skill is named `<namespace>-<verb>ing-<object>` in hyphen-case. The namespace is the area: `ai`
for the agent corpus of rules, skills, agents and hooks, `docs` for documentation, `pr` for a pull
request, and `local` for this checkout. The `local` namespace names what a committed skill works on,
and has nothing to do with the `.local` marker that keeps a file out of git. The verb is the
activity in its `-ing` form, and the object is what the activity acts on.

The object's number follows what one run acts on: singular where a run acts on one item, and plural
where it acts on a set. `docs-syncing-plan` syncs one plan each time it runs, so its object is
singular, while a skill that sweeps every page of a folder in one run takes a plural object. The
number tells a developer reading the listing how much one invocation touches, which a name chosen
for the area as a whole does not. A name whose number predates this requirement changes only when
other work edits the skill, as a name that predates the pattern does.

```text
Correct: the namespace leads, the -ing verb follows, and the object closes where one is needed.
  docs-writing-release-notes
  ai-adding-rule
  pr-reviewing

Disallowed: no namespace leads, and the verb is a noun or an imperative rather than an -ing form.
  release-notes-writer
  write-release-notes
```

The namespace comes first because the listing and the `/` completion both sort by it: typing `ai-`
shows every skill that works on the agent corpus, and nothing else. A name that leads with its
subject (`rules-adding`) groups the rule skills apart from the skill skills, although both change
the same corpus; a name that leads with its verb (`adding-a-rule`) groups every adding skill
together whatever it adds, which is the least useful grouping of all.

The `-ing` form names the activity the session is in while the skill runs, which reads the same in a
listing, in a transcript and in a sentence: "while `pr-reviewing`" says what is happening, where
"while `pr-review`" names a noun. The object is left off where the namespace and the verb already
say it, as `pr-reviewing` reviews the pull request its namespace names.

A skill takes the namespace its area already has. A second namespace for the same area (`ai-` beside
`agents-`) would split one group across two prefixes and defeat the sort, so a new namespace is
taken only for an area no existing one covers.

## Two Kinds of Skill Keep Another Name

A vendored skill, one copied from an upstream repository whose `metadata.json` records the
`upstream` it came from, keeps the name upstream gave it. A re-sync is a diff against that upstream,
and a local rename turns every re-sync into a rename as well.

A skill named before this rule keeps its name until a change that already edits it renames it,
through the `ai-modifying-rule-skill` skill, which carries the rename to every reference. Its name
is migration debt rather than precedent: a new skill never copies it because a neighbor has it.
Keeping a pre-rule name until a change edits it is the same treatment
`docs/wiki/practices/workflow/change-scope.md` gives code written before a rule, converted when a
change edits it and never in a sweep of its own.

## Exceptions

A name outside the pattern costs the listing its grouping, so an exception needs a reason that
outweighs that cost. The page admits two reasons, and each exempt skill carries one of them:

| Skill                | Reason                |
| -------------------- | --------------------- |
| `ask-me`             | Common hand-typed use |
| `docs-plan-status`   | Common hand-typed use |
| `handoff`            | Common hand-typed use |
| `pickup-handoff`     | Common hand-typed use |
| `copy-handoff`       | Common hand-typed use |
| `list-handoffs`      | Common hand-typed use |
| `integration-branch` | A name already in use |
| `integration-batch`  | A name already in use |

Common hand-typed use means that a developer types the skill in the middle of a session, often
several times a day, and a name such as `session-asking-decisions` costs more keystrokes and more
recall than the grouping by namespace returns. A name already in use means that the practice was run
under the name before the skill was committed, so a rename at that point would change what is typed
and asked for with no change in what the skill does. The list is closed, and adding a skill to it is
the developer's decision. A skill that is merely convenient to type takes the pattern.

## One Hidden Alias Keeps an Imperative Name

A hidden forwarding alias may carry an imperative name, and `review-pr` is the only one. It is a
one-file skill that sets `disable-model-invocation: true`, so it appears only when a developer types
it, and its body runs `pr-reviewing` with the arguments it received, so `/review-pr 3308` runs
`pr-reviewing 3308`. No other skill has an alias: the modes of the review skill are picked by
arguments, and `pr-peer-reviewing` and `pr-self-reviewing` stay reachable under their own names.

The exception exists because the short call is a typing habit, and the menu already reaches the long
name when a developer types a fragment of it. The alias costs one more entry in the `/` menu and one
catalogue row, and renames nothing, so the namespace grouping the pattern exists for stays intact.
More aliases can follow later, but each one is a decision that amends this rule rather than a
precedent the first alias sets.

## Nothing Checks a Name

No validator or check reads a skill's name. The skills are few and each is added deliberately, so
the `ai-adding-skill` skill applies the pattern when a skill is created, and review applies it to a
new skill's diff. A check would also have to know which names predate the rule, and that list is the
kind that only shrinks and is never trusted to stay current.
