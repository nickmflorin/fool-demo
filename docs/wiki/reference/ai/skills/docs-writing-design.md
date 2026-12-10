# docs-writing-design

The `docs-writing-design` skill is the entry point of the design-document skills. It routes a
request for a plan, a spec, an Architecture Decision Record (ADR) or a spike under
`docs/engineering-journal/` to the skill that writes or maintains that kind, and it holds the
references and the scaffold script those skills share. It writes no page itself.

## Sections

1. [The Design-Document Skills](#the-design-document-skills): which skill owns which kind of edit
2. [Shared References and Templates](#shared-references-and-templates): where the references and
   each kind's templates sit
3. [The Parts of a Plan the Sync Reads](#the-parts-of-a-plan-the-sync-reads): the page parts the
   plan report and the sync depend on
4. [The Writer Agent](#the-writer-agent): what the `design-writer` agent receives and returns

The steps of each skill are in its own instructions under `.claude/skills/`, and this page carries
what those instructions do not.

## The Design-Document Skills

The family divides by the kind of document and by the kind of edit, so that each skill loads only
the procedure its request needs. Plans are the one kind with a skill for changing them, because a
plan is amended as its work proceeds and the other kinds are corrected or superseded:

| Skill                 | Owns                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------- |
| `docs-writing-design` | Routing a request, the shared references and the scaffold script                      |
| `docs-writing-plan`   | A new plan, its required core and the optional parts it needs                         |
| `docs-revising-plan`  | An amendment to what an existing plan intends for unlanded work                       |
| `docs-plan-status`    | A read-only report of where a plan stands, judged against the code and GitHub         |
| `docs-syncing-plan`   | What a plan records as done, and the reorganization of the issues that track the plan |
| `docs-writing-spec`   | A new spec, and its correction or supersession                                        |
| `docs-writing-adr`    | A new ADR, and its correction or supersession                                         |
| `docs-writing-spike`  | A new spike or a plan's research page, and its correction or supersession             |

The entry skill asks, in order, whether the page belongs in the journal at all, then whether the
request asks where an existing plan stands, syncs one, amends one, records a decision, records an
investigation, designs one change or sequences work, and hands the request to the first skill that
fits.

## Shared References and Templates

The references sit in `.claude/skills/docs-writing-design/references/`, and every skill in the
family reads them by path rather than copying them. Each points at the rule that owns its subject:
naming, code blocks, task lists, issues and sequencing, decisions, the lifecycle of each kind, and
the parts of a plan.

Each kind's templates sit with the skill that writes it, because a template changes whenever the
shape of a document changes and a journal entry does not:

| Kind  | Templates                                                                            |
| ----- | ------------------------------------------------------------------------------------ |
| Plan  | `docs-writing-plan/templates/plan/`, and each optional part under `templates/parts/` |
| Spec  | `docs-writing-spec/templates/spec.md`                                                |
| ADR   | `docs-writing-adr/templates/adr.md`                                                  |
| Spike | `docs-writing-spike/templates/spike.md`, also the template of a plan's research page |

The `docs-writing-design:scaffold` script of `@tooling/agents` copies the template a kind names in
`tooling/monorepo/src/config/plans.mts` and names the entry from its subject and the date. A plan's
optional parts are copied by hand, so the scaffold creates only the required core. A write that
creates a design document is told where the templates sit by the `design-document-rules` hook.

## The Parts of a Plan the Sync Reads

A plan folder carries parts that the `docs-syncing-plan` script reads for both
[docs-plan-status](./docs-plan-status.md) and [docs-syncing-plan](./docs-syncing-plan.md), and a
template keeps each of them:

| Part                                   | What reads it                                             |
| -------------------------------------- | --------------------------------------------------------- |
| A checkbox item under `## Done When`   | The item to judge, tick or leave open                     |
| The `lands as issue` sentence          | The issue a phase is covered by                           |
| The `## Depends On` section's links    | The order in which the next work is recommended           |
| The `## Today` section                 | The statement judged against the code once work has begun |
| The phase table with a `Status` column | The status cells that are compared with each page's items |

The scripts read a phase's number and status only from `phases/index.md` and the pages under
`phases/`, which is why a plan has no one-page `phases.md` form.

## The Writer Agent

The `design-writer` agent holds the write rules of a design document so that the session does not.
It serves every skill in the family that writes a page. It receives the pages it owns, the settled
and open decisions, the facts each page rests on, the issue numbers and the references to read, and
it reports every fact the brief did not give instead of inventing one.
