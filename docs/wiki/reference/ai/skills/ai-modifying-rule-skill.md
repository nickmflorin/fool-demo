# The `ai-modifying-rule-skill` Skill

`ai-modifying-rule-skill` changes, renames or deletes a rule or a skill, committed or local, and
carries the change to every face the rule or skill has. It is the maintenance half of the three
skills that manage the corpus: [ai-adding-rule](./ai-adding-rule.md) and
[ai-adding-skill](./ai-adding-skill.md) create, and everything they create is kept through this one.

## Why a Change Needs a Skill

A committed rule has five faces, and a change that reaches only some of them leaves the rest saying
something false:

| Face                                          | What goes wrong when it is left behind                         |
| --------------------------------------------- | -------------------------------------------------------------- |
| `.rule-library/<path>.md`                     | Nothing; it is the source                                      |
| `docs/wiki/practices/<path>.md`               | The page argues for a requirement the rule no longer makes     |
| The entry in the directory's `index.md`       | The navigation describes the old rule, or links a deleted page |
| `.github/instructions/<path>.instructions.md` | Copilot reads the old rule                                     |
| `.claude/rules/<path>.md`                     | A link to a deleted file, or none where the rule now attaches  |

A local rule has three of them (the `.local.`-marked library file, its mirror and its link) and no
wiki page. A committed skill has its directory, its row in the [skills catalogue](./index.md) and,
where it has them, its reference page and its link in `.agents/skills/`; a local skill has its
`.local`-suffixed directory alone.

The `Rule-sync` marker is what catches a page left behind: it pins a digest of the library body, and
`yarn rules:check` fails once the body moves. The skill reads the page against the changed rule
before it sets the new digest, which is the deliberate reconciliation the marker exists to force.

## Reconciliation

A rule or skill that repeats one already in force is a second declaration of one fact, and one that
contradicts it leaves a session two live claims and nothing to break the tie. A change can also
leave other items stale: a local rule that narrowed what the change now states, a skill citing a
rule the change renamed. All three skills that manage the corpus therefore reconcile every change
with the corpus (`ai-adding-rule` a new rule, `ai-adding-skill` a new skill, and this one an edit, a
rename or a deletion) by one procedure,
`.claude/skills/ai-modifying-rule-skill/references/reconciliation.md`.

The change is drafted in the scratchpad, never in place, until the reconciliation is approved. The
session searches every area a conflict can live in (committed and local rules, committed and local
skills, and the argued pages under `docs/wiki/practices/`), reads every hit in full, and classifies
each item as **repeats**, **contradicts**, **overlaps** (a skill triggering on the same request),
**superseded**, **depends** (citing what moved or went), **mixes constructs** (a rule the change
would leave governing more than one construct), **leftover** (a rule left with one section whose
construct a sibling governs) or **clear**. It resolves each by precedence, presents the change and
every item not clear, and applies the whole set as one change once the developer approves.

The resolution runs one way only. A local change (adding, editing, renaming or deleting a local rule
or skill) never changes committed content: local content exists on one machine, and committed
content binds every contributor, so where the two meet the local side is narrowed, rewritten or
dropped, and reconciling a local change touches no tracked file. A committed change may update or
delete local items, because the local corpus has to keep agreeing with what everyone is bound by.
Changing a committed rule because a local one seems better is a separate committed change, started
deliberately and reviewed on its own, never a step in reconciling the local one.

Every change to a rule is also checked against
[`ai/rule-granularity`](../../../practices/ai/rule-granularity.md), which decides when a rule splits
or merges and which faces the change carries.

The search and the reading are the session's own, not a subagent's: the files it finds are the files
it may have to edit, so it holds them in its own context. A similarity score could rank candidates,
but whether two statements contradict is a relation between their meanings, which no score decides.

## The Worktree Route

The local corpus has one copy, in the main checkout. A worktree holds copies of the local rules,
refreshed from it, and links to the rest, and Claude Code refuses a worktree session's edit to the
main checkout. So a local edit made from a worktree leaves it: the session runs `ExitWorktree`,
edits in the main checkout and, for a rule, runs `yarn rules:build` there, runs `EnterWorktree`
back, and refreshes the worktree's copies with `setup-worktree/exec.mts --sync-local`. A session
launched inside a worktree has no session to exit, and there the skill stops and hands the developer
the path and the text to place.

## What It Checks

The skill runs its checks once, after the last edit: `yarn rules:check` for a rule, and
`yarn workspace @tooling/agents skills:packaging:check` for a skill. Each reads the committed and
the local files of its subject in one run, fails on a committed finding, and prints a local finding
beneath its verdict without failing.

## What It Will Never Do

The skill holds three limits whatever the change:

- **Editing the generated mirror by hand**: `yarn rules:build` writes it
- **Naming local content in committed text**: a local rule's path or text never enters a tracked
  file
- **Removing the worktree it left**: `ExitWorktree` keeps it

## Where the Pieces Live

The procedure, and the reconciliation the three skills share, are
`.claude/skills/ai-modifying-rule-skill/`. Its check `rules:check` is
`tooling/agents/src/rules/validation/check/exec.mts`, which runs the parity checks in
`tooling/agents/src/rules/parity/validate.mts` and the `Rule-sync` digest in
`tooling/monorepo/src/model/rules/rule-file.mts`; the `rules:build` it runs after an edit is
`tooling/agents/src/rules/scripts/build-instructions/exec.mts`; and its worktree route runs
`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local`. Why a worktree session
edits a local file from the main checkout is
[`workflow/checkout-selection`](../../../practices/workflow/checkout-selection.md).
