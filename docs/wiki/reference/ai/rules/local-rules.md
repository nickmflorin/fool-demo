# Local Rules

A local rule is one machine's rule: a file that carries the `.local.` marker in its name, ignored by
git, that outranks existing code and is outranked by every committed rule. It exists so a developer
can bind their own sessions without binding anyone else's. The marker sits in the file name in every
tree, so `code-quality/example.local.md` in the library has `example.local.instructions.md` as its
mirror, and one `.gitignore` pattern covers every such path.

## What Makes a Rule Local

The marker is the whole difference. A local rule shares the committed path shape, so the mirror
generator, the index and the write gate reach it through the walks they already make, and the
library and the index hold it beside the committed rules. Three things differ:

- **No wiki page**: a local rule has no page and so no `Rule-sync` pin
- **No committed copies**: its mirror and its index link are written on the machine that holds it
- **No failing findings**: a defect in it is reported and never fails a run

## How Local Rules Are Checked

The committed checks skip every file with the marker, in every tree, and the same run checks those
files as a set of their own. That set holds their frontmatter, operations, agent-only regions,
mirrors and index links, and every repository path their prose names outside fenced examples, since
a local rule that points at a path that no longer exists is wrong in the same way a committed one
is.

A local finding is printed beneath the verdict and never changes the exit code. A tracked file that
carries the marker is a committed error, because neither set of checks would otherwise reach it: the
fix is to drop the marker or to stop tracking the file.

## How Local Rules Are Generated

`yarn rules:build` writes the outputs for both corpora in one run, and neither pass touches the
other's outputs. For a local rule it writes the mirror at
`.github/instructions/<stem>.local.instructions.md`, rendered exactly as a committed one, and the
index link at `.claude/rules/<stem>.local.md` where the rule attaches on a read, and the
requirements card at `.rule-cards/<stem>.local.md` where the rule holds writes. It removes a
generated local mirror whose library file is gone, and a link whose rule is gone or no longer
attaches on a read. Every path it writes carries the marker, so `.gitignore` ignores each one.

## How a Worktree Gets Local Rules

A worktree is created from tracked files alone, and a local rule exists only in the checkout that
holds it, which in practice is the main checkout. The worktree seeding step brings the local corpus
across, and most of it is linked back to the main checkout's copy while the rules are copied:

```text
main checkout                                         worktree
CLAUDE.local.md, other local files under .claude/ ──▶ linked to the main checkout's copy
.rule-library/<stem>.local.md ───────────────▶ copied
.claude/rules/<stem>.local.md ──────────────────────▶ copied
.github/instructions/<stem>.local.instructions.md ──▶ copied
```

The copies exist for two reasons. Claude Code loads a rule only where its link resolves inside the
project, and a link into another checkout does not. And `yarn rules:build` run in the worktree
rewrites the mirrors, which would write through a link into the main checkout.

Because the copies can drift from the main checkout's rules,
`node tooling/github/src/worktrees/scripts/setup-worktree/exec.mts --sync-local`, run from the
worktree's root, brings them level: it refreshes the copies that differ, adds what is new, and
removes what the main checkout no longer holds. The seeding hook does the same at every session
start and every subagent launch in a seeded worktree. A copy edited in the worktree since it was
seeded, or written there and never seeded, is kept and reported rather than replaced, since the
worktree's copy is then the only one.
