# The Parts of a Plan

A folder plan is a fixed core and the optional parts its subject calls for. The core is scaffolded
with every plan, and an optional part is added only where the plan needs it, from its template in
the `docs-writing-plan` skill's `templates/parts/` directory.

## The Required Core

Every folder plan carries three parts, which the scaffold copies from `templates/plan/`:

```text
<subject>-<Mon><DD><YYYY>/
├── index.md              the goal, the baseline, the design, related plans and the amendment log
└── phases/
    ├── index.md          the sequencing diagram and the phase table, the one home of each status
    └── 01-<slug>.md      one page per phase, named as naming.md sets
```

A single-file plan carries the same sections on one page, with its phases as sections and one
`## Done When` list each. It suits a change of one or two phases, and it has no template.

## The Optional Parts

Each optional part has one name, because the plan tooling classifies a page by its name, as a
register, a record or a page of work:

| Part              | Add it when                                                                             | Template                                                        |
| ----------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `decisions.md`    | The plan has a design call that is open, or one worth recording                         | `parts/decisions.md`                                            |
| `open-items.md`   | The plan has more than a handful of things to research or settle that are not decisions | `parts/open-items.md`                                           |
| `roadmap.md`      | The plan has more issues than its phase table shows plainly                             | `parts/roadmap.md`                                              |
| `research/`       | The plan rests on a measurement or a study worth keeping                                | `parts/research/index.md`, and the spike template for each page |
| `architecture.md` | The design has flows, layers or contracts that span phases                              | `parts/architecture.md`                                         |
| `components.md`   | The plan adds many named units, such as components, skills or agents                    | `parts/components.md`                                           |
| `amendments.md`   | The amendment log outgrows a section of `index.md`                                      | `parts/amendments.md`                                           |

Three requirements bind the optional parts:

- **A research page uses the spike template**, `docs-writing-spike/templates/spike.md`, and carries
  the date suffix in its name; `research/` is the one folder name, and `findings/` is not used in a
  new plan
- **`architecture.md` becomes `architecture/`** with an `index.md` once one page cannot hold it,
  under the page-length bands of `.rule-library/documentation/document-placement.md`
- **A decision lives only in `decisions.md`**: `questions.md` is not used in a new plan, and no
  second page holds the open decisions

## What a Plan Does Not Carry

A plan states its file tree on its index or its phase pages, a tree per phase in that phase's
`## Files` section. No `files.md` rolls the trees up, and no `audits/` folder holds the inventories
a sweep produces. Diagrams are plain text in `text` blocks, per
`.rule-library/documentation/diagrams.md`, and a plan carries no generated SVG.

A one-page `phases.md` is not used either, even for a small plan: the sync's scripts read a phase's
number and status only from `phases/index.md` and the pages under `phases/`.
