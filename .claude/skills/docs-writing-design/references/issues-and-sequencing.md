# Issues and Sequencing in a Plan

A plan states which issue tracks each phase, which phase waits on which, and how it relates to other
plans, each in one place. Writing the same mapping on several pages is what lets the pages disagree,
so this page fixes the one home of each fact.

## Where Each Fact Lives

Each fact about a phase has one home, and every other page links to it:

| Fact                           | Home                                                                                 |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| A phase's status               | The phase table in `phases/index.md`, and nowhere else                               |
| A phase's issue                | The phase table, the sequencing diagram's node and the phase page's opening sentence |
| What a phase waits on          | The phase page's `## Depends On` section, and the phase table's column               |
| Every issue, past a short list | `roadmap.md`, the plan's one issue register                                          |
| What blocks what across plans  | The `## Related Plans` section of the plan's `index.md`                              |

The phase page's opening sentence, `This phase lands as issue #<number>.` or
`This phase lands as issue not filed.`, stays because the `docs-syncing-plan` scripts read it. No
`Issues` section on the index, no issue list in prose and no issue number in a phase table cell's
narrative repeats the mapping.

## The Issue Register

A plan whose issues outnumber what its phase table shows plainly gains `roadmap.md`, from the
`docs-writing-plan` skill's `templates/parts/roadmap.md`. It is a table with one row per issue:

| Column     | Holds                                               |
| ---------- | --------------------------------------------------- |
| Issue      | The number, or `not filed`                          |
| Title      | The issue's own title, never longer                 |
| Phase page | A link to the phase page that describes the work    |
| Depends on | The issues, phases and decision numbers it waits on |

The register records the mapping and never copies an issue's body or its state, which stay on
GitHub. A session files an issue only on the developer's word, from a template under
`.github/ISSUE_TEMPLATE/` and with a milestone, and then writes the number into the register.

## The Sequencing Diagram

`phases/index.md` draws one plain-text diagram of the phase order, per
`.rule-library/documentation/diagrams.md`. Each node names its phase and its issue, or `not filed`,
and each arrow points at the phase that waits:

```text
Correct: every node carries its issue, and the phases a wave holds can be built in parallel.
  1 request model (#<number>) ──┬──► 2 part writer (#<number>) ──► 4 pruning (not filed)
                                └──► 3 xlsx format (not filed)

Disallowed: the nodes name phases only, so the issue mapping lives in a table above and drifts.
  1 ──► 2 ──► 4
  └───► 3
```

## Relations Between Plans

A plan that blocks, waits on, amends or supersedes another plan says so in `## Related Plans` on its
`index.md`, one line per relation, each a link and a verb: `blocks`, `blocked by`, `amends` or
`supersedes`. A relation stated only in a phase's prose is a relation no reader of the other plan
finds.

## The Agreement Check

The plan tooling checks, for every plan that is not on the list of older names in
`tooling/monorepo/src/config/`, that the phase table, the roadmap and the sequencing diagram name
the same phases and the same issues. A writer still keeps the three in step by hand, and the check
reports where they drifted.
