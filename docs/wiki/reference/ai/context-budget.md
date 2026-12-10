# Context Budget

This page describes what this repository's own rule corpus costs a session, and how that cost is
measured. The mechanism the measurement models (which files reach a session, and when) is
[Claude Code Loading Mechanics](./claude-code-mechanics.md); this page describes what the report
built on top of it counts, and why those are the numbers worth counting.

Running the report is
[workspaces/tooling/agents/context-budget.md](../workspaces/tooling/agents/context-budget.md), and
configuring it and reading the ledger it writes is
[workspaces/tooling/agents/context-budget-files.md](../workspaces/tooling/agents/context-budget-files.md).

```bash
yarn context-budget:report
```

## The Measurements

A rule is measured only where `.claude/rules/` links it, since Claude Code loads nothing else; a
library rule with no link costs a session nothing until a hook hands it over. Two of the four
measurements are tiers (disjoint sets of those rule files, classified by how a rule attaches), and
the other two are derived from them and from a third tier, the scoped rules, which the report
measures and prints but a policy cannot bound. `per-file-type` is the one that models a turn:

| Measurement     | Covers                                                                    |
| --------------- | ------------------------------------------------------------------------- |
| `always-on`     | `CLAUDE.md` plus every linked rule declaring no `paths`, loaded at launch |
| `universal`     | Linked rules declaring the `**/*` glob, attached on any file touch        |
| `per-file-type` | `always-on` + `universal` + the rules one file type attaches, at its max  |
| `total`         | `always-on` + `universal` + every scoped rule summed                      |

Three more measurements cover the plan tier, the rules naming the `plan` operation, which a session
pays once when it starts a design document and a file read never pays. They sort by the acts in
`select.acts` rather than by globs:

| Measurement               | Covers                                                                      |
| ------------------------- | --------------------------------------------------------------------------- |
| `plan-tier`               | The tokens of every rule naming `plan`                                      |
| `plan-start`              | The per-turn floor plus the plan-tier rules the floor does not already hold |
| `plan-start-with-signals` | `plan-start` plus the most the write gate adds for one file type            |

There is no limit column, because **only `plan-tier` is bounded**: bounding any other is optional
and the shipped policy, `context-budget.config.yaml`, bounds nothing else, which
[workspaces/tooling/agents/context-budget-files.md](../workspaces/tooling/agents/context-budget-files.md)
argues. `plan-tier` is the exception because `yarn rules:check` fails it, where the report only
prints the others passing a limit. The names are hyphenated because they are the keys of that policy
file, and the report prints the key beside a figure that passes its limit, so the name in the
terminal is the name to go and edit.

`always-on` is the only tier a reviewing or answering turn pays at all, which is why the behavior
rules live there. It holds `CLAUDE.md` and the behavior rules, and its growth is the one worth
watching: promoting a rule into it costs a file-touching turn nothing, since `per-file-type` already
counted the rule, and costs every turn that touches no file the rule's whole weight.

## Why `per-file-type` Is the Metric and `total` Is Not

A scoped rule attaches only when its globs match the file being edited, so `total` sums rules no
single turn ever loads together. A turn on one file type never pays for a rule scoped to another,
and that number counts every such rule.

Treating the sum as a cost makes a corpus growing sideways read as turns getting heavier, which buys
a limit raise nothing needed. `per-file-type` measures what the heaviest realistic turn actually
costs, and it is the figure a limit on a turn's cost is set from.

`total` is kept as a growth backstop rather than deleted. It is the one measurement that still
counts a scoped rule no representative path reaches, which the per-type maximum is measured without.

## How the Cost Spreads Across File Types

The same corpus costs turns differently depending on the file a turn touches, because a scoped rule
attaches only where its globs match that file: a type many scoped rules target pays all of them, and
a type none targets pays the `always-on` and `universal` tiers alone. `per-file-type` reports the
most expensive type, and `total` is a figure no turn pays.

The `always-on` and `universal` tiers narrow the spread as they grow, because every path pays both:
a rule added to either raises every type's cost by its whole weight, while a scoped rule raises only
the types its globs reach. The current figures, per tier and per file type, are what
`yarn context-budget:report` prints; this page records no snapshot of them, since a figure taken
from one commit is false by the next rule change.

## How the File Types Are Derived

The types are derived from the corpus's own globs rather than listed in the script, so a rule
declaring a glob for a type nothing targets today is measured the day it lands. Glob matching is
`picomatch`'s rather than the script's own: `**` spanning zero segments, a leading dot and brace
alternation are each subtle enough that a hand-rolled matcher would under-report without ever
failing, which is the failure this measurement exists to remove. How a glob becomes a representative
path is `representativePaths()` in `tooling/agents/src/context-budget/measure.mts`.

One input comes from the checkout rather than from the globs. A directory glob naming no file
pattern, such as `apps/pantry-console/app/**`, is measured at each extension the corpus declares
that git tracks beneath it, read from one listing of the checkout, so a figure recorded from a
checkout can move when a directory gains its first tracked file of a new kind. A tree git cannot
list, such as the rule-only archives CI's comparison extracts, measures that directory on its own
rules alone, and both sides of a comparison are measured the same way.
