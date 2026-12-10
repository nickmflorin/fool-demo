# The `ai-adding-skill` Skill

`ai-adding-skill` adds a skill, committed or local. It settles the target and the name, drafts
`SKILL.md` in the shape the committed skills share, reconciles the draft with what is in force, adds
`metadata.json` only where the skill is vendored, places the skill, and validates it. Once a skill
exists, it is changed or retired through [ai-modifying-rule-skill](./ai-modifying-rule-skill.md).

## The Two Targets

A skill is added to one of two targets, which differ in the directory it sits in and the sessions it
binds:

| Target    | Directory                      | Binds                         |
| --------- | ------------------------------ | ----------------------------- |
| Committed | `.claude/skills/<name>/`       | Every contributor's sessions  |
| Local     | `.claude/skills/<name>.local/` | This machine's sessions alone |

The `*.local` pattern in `.gitignore` keeps a local skill's directory out of every commit. Its
frontmatter `name` drops the marker, so `.claude/skills/<name>.local/` declares `name: <name>` and
is invoked as `/<name>`: Claude Code takes the command from the frontmatter `name` and invokes a
skill by its directory name as well.

## What a Skill Carries

A skill is a directory, and each file or folder in it is carried only by the skills that need it:

| File            | Carried by                   | Holds                                                          |
| --------------- | ---------------------------- | -------------------------------------------------------------- |
| `SKILL.md`      | Every skill                  | `name`, a trigger-bearing `description`, and the procedure     |
| `metadata.json` | A vendored skill alone       | The upstream repository, path, pinned commit and verified date |
| `references/`   | A skill with detail to defer | What a step needs and the procedure does not                   |
| `scripts/`      | A skill that runs code       | Thin entry points over a module in `@tooling/agents`           |

A skill written in this repository carries no `metadata.json`: the packaging check fails one that
records no upstream, so the file exists only to pin a vendored skill to its source.

## Reconciliation

A skill can duplicate another's workflow, carry a description that triggers on the same request as
another's, so a session could invoke either, or set out a procedure a rule forbids. The draft is
reconciled with every committed and local skill and rule before it is placed: a repeated workflow is
refused or folded into the skill already doing it, colliding triggers are narrowed, and what the
draft supersedes is deleted in the same change. A local draft never changes committed content:
wherever it meets a committed skill or rule, the draft is what changes.
[ai-modifying-rule-skill](./ai-modifying-rule-skill.md#reconciliation) describes the procedure,
which all three skills that manage the corpus share.

## Validation

`yarn workspace @tooling/agents skills:packaging:check` holds every tracked skill but a generated
card-bundle skill to its packaging: a `SKILL.md` whose `name` matches its directory, a `description`
at or under 1,024 characters, a complete upstream pin in any `metadata.json`, and no publishing
command left ungated. It lists committed skills through git, so a new committed skill is staged
before the check sees it. A local skill, which git ignores, is read from the working tree and held
to the same invariants, with its `.local` marker dropped before its `name` is compared; what the
check finds there is printed beneath the verdict and never fails the run.

## Adding a Local Skill From a Worktree

A local skill is written in the main checkout, which holds the one copy; a worktree that
`tooling/github/src/worktrees/scripts/setup-worktree/exec.mts` seeded links to it. The skill follows
the route [ai-modifying-rule-skill](./ai-modifying-rule-skill.md#the-worktree-route) describes.

## Where the Pieces Live

The procedure is `.claude/skills/ai-adding-skill/`, and the packaging check is
`tooling/agents/src/skills/validation/validate-skill-packaging/exec.mts`. The [Skills](./index.md)
catalogue is where a committed skill is listed.
