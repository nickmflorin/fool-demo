# Reconcile a Change With the Corpus

`ai-adding-rule`, `ai-adding-skill` and `ai-modifying-rule-skill` each reconcile their change with
everything already in force before anything is written outside the scratchpad. A change is a new
rule or skill, an edit to one, a rename or a deletion. Reconciling it means finding every rule and
skill the change repeats, contradicts, overlaps or leaves stale, and resolving each in the same
change, in one direction only: a committed change may change local content, and a local change never
changes committed content. This page is the one procedure the three follow.

## 1. Search Every Area a Conflict Can Live In

Committed and local items are always searched together, whichever the change's target is: a
committed change can make a local item redundant or wrong, and a local change can collide with a
committed one. The areas:

| Area                  | Where                                                                |
| --------------------- | -------------------------------------------------------------------- |
| Committed rules       | `.rule-library/`, every file without the `.local.` marker            |
| Local rules           | `.rule-library/**/*.local.md`, `CLAUDE.local.md`, `.claude/local/`   |
| Committed skills      | `.claude/skills/<name>/SKILL.md` and the files beside it             |
| Local skills          | `.claude/skills/<name>.local/`                                       |
| The argued rule pages | `docs/wiki/practices/`, which can state a requirement a rule dropped |

The local corpus is ignored by git, so `rg` needs `--no-ignore` to see it. From a worktree, run
`node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local` first so the
worktree's copies of the local rules are current, and search `CLAUDE.local.md` and `.claude/local/`
at the main checkout's path.

Search by subject, not by file: the change's key terms, its synonyms, the paths and globs it
governs, the commands and tools it names, and (for a skill) the phrases its description triggers on.
For a rename or a deletion, also search for the item's own path, stem and name, since every hit is a
dependent:

```bash
rg --no-ignore -l -i '<term>|<synonym>|<command>' .rule-library .claude/skills docs/wiki/practices CLAUDE.local.md .claude/local
rg --no-ignore -n -i -A8 '^description:' .claude/skills --glob 'SKILL.md'
rg --no-ignore -n '<old stem or name>' .claude docs CLAUDE.local.md
```

Read every hit in full: not its matching line, and not a sample of the hits. Whether two statements
repeat or contradict each other turns on what each one says around the line that matched, and the
files this step finds are the files step 3 may have to edit.

## 2. Classify Each Item the Change Touches

Name each relation an item has to the change:

- **Repeats**: it already requires what the change requires, or already does what the new skill
  does.
- **Contradicts**: it requires what the change forbids, forbids what the change requires, or a
  skill's procedure does what a rule forbids.
- **Overlaps**: a skill whose description triggers on the same request as the change's, so a session
  could invoke either.
- **Superseded**: the change makes it redundant, as with a local rule that narrowed a committed rule
  the change now states, or a skill whose workflow the change absorbs.
- **Depends**: it cites, links, quotes or relies on what the change renames, rewrites or removes.
- **Mixes constructs**: a rule the change adds to, or would leave, governing more than one
  construct, per `.rule-library/ai/rule-granularity.md`.
- **Leftover**: a rule the change leaves with one section, whose construct a sibling rule governs.
- **Clear**: none of the above. Most hits are clear; say so for each rather than dropping it.

## 3. Resolve by Precedence

The resolution follows `.claude/rules/workflow/rule-precedence.md`: committed outranks local, and
within a tier neither outranks the other.

**A local change never changes committed content.** Local content exists on this machine alone, and
committed content binds every contributor, so where a local change meets a committed item, the local
side always gives way: the change is narrowed, rewritten or dropped, and the committed rule, skill
or page is left exactly as it is. No action the reconciliation of a local change assigns ever lands
on a tracked file. The reverse holds: a committed change may update or delete local items, because
the local corpus has to keep agreeing with what every contributor is bound by.

| Relation    | The change is local, the item committed                                          | The change is committed, the item local        | Same tier                                                                            |
| ----------- | -------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| Repeats     | Drop the change, or narrow it to what it adds beyond the committed item          | Delete the local item: it has been ported      | Extend the existing item instead, or fold it into the change and delete it           |
| Contradicts | The committed item wins: rewrite the change to agree with it, or drop it         | Update or delete the local item to agree       | The developer picks the statement that survives; the other is updated or deleted     |
| Overlaps    | Narrow the change's description until it no longer triggers on the same requests | Narrow the local skill's description           | Narrow whichever description is broader; two that cannot be told apart are one skill |
| Superseded  | Cannot arise: a local change cannot make a committed item redundant              | Delete the local item                          | Delete the superseded item, or fold what survives of it into the change              |
| Depends     | Cannot arise: committed text never names local content                           | Update it, or delete it where its purpose went | Update it to the change                                                              |

The two granularity relations resolve the same way in every tier, within what the change may touch:

| Relation           | Action                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mixes constructs   | Split the rule by construct before the change lands, into a folder of rules each stemmed for its construct in full, and propose a gate for each rule |
| Leftover           | Fold its section into the sibling governing its construct, and delete the rule's faces                                                               |
| Repeats, for rules | Merge only where both govern the same construct and state the same requirement; otherwise narrow each to its own construct                           |

A split or a merge carries every face the granularity rule lists: the library files, the wiki pages
and their pins, the mirrors, the index entries, the gate entries with their `TextGatedRules`
listings and spec cases (or a gate proposed where none exists yet), the `RuleIdKeys` entries in
`tooling/monorepo/src/config/rules.mts`, and every reference.

Where the developer believes the local requirement is the better one, changing the committed rule is
a separate committed change they start deliberately, through `ai-modifying-rule-skill` on a branch
of its own and reviewed like any other. It is never proposed as part of reconciling a local change,
and the local change lands, if at all, in a form that agrees with the committed rule as it stands.

## 4. Present the Reconciliation, Then Apply It Whole

Before writing anything, present the plan: the change itself, then every item that is not clear,
with its path, its relation, the lines from both that show it, and the action the table assigns.
Wait for the developer's answer. They may override any action, including a refusal; where they do,
the report says what the landed change still repeats or contradicts.

Once approved, apply every action as one change, each through the route its target takes:

- **Committed items**: edited, moved or deleted in this checkout, every face of each carried with
  it, as `ai-modifying-rule-skill` carries a rule's or a skill's faces, and only ever as the result
  of a committed change. Reconciling a local change leaves every tracked file untouched, and
  `git status` shows nothing from it.
- **Local items**: edited or deleted in the main checkout, through the worktree route in step 4 of
  `ai-modifying-rule-skill` where the session is in a worktree. Committed text never names them,
  including the commit message of the committed half.

Each skill's own check then runs once, after the last edit, over everything the reconciliation
touched.
