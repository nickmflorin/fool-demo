---
name: docs-writing-plan
description: >-
  Write a new committed plan under docs/engineering-journal/plans/ from the repository's templates,
  with the design-writer agent writing the pages from the decisions the session settles: the goal,
  the baseline, the phases and their order, the issues, the design calls and the optional parts
  (decisions, open items, roadmap, research, architecture, components). Use when the developer says
  "write a plan", "scaffold a plan", "plan this work", "break this into phases", "open a draft PR
  with a plan for issue 7", or invokes /docs-writing-plan. Asked for that draft, it opens it holding
  the plan alone. A plan given only in the conversation is issue-planning. The design stays with the
  session. It never changes an existing plan, which is docs-revising-plan, never reports progress,
  which is docs-plan-status, never ticks an item, which is docs-syncing-plan, and never writes a
  spec, an ADR or a spike.
argument-hint: '<subject> [--issue <number>]'
---

# Writing a Plan

This skill produces a new plan from the templates in its `templates/` directory. The session keeps
every design decision, and a `design-writer` agent carries the page writes and the rule reads they
draw. The diagram shows the order of the steps and who runs each:

```text
settle the decisions ──► scaffold ──► brief the writer ──► read the pages ──► report
       session           script         agent                session         session
```

The references this skill reads sit in `.claude/skills/docs-writing-design/references/`.

## 1. Settle the Checkout

Choose the checkout per `.rule-library/workflow/checkout-selection.md`, since nothing is written on
`main`.

## 2. Settle the Decisions

Settle with the developer what the templates ask for, and write no page until it is settled:

- **The goal and the baseline**: what happens today without the change, observed rather than assumed
- **The phases**: what each delivers, which blocks which, and the files each touches
- **The issues**: the whole work's and each phase's, as a number or `not filed`, per
  `issues-and-sequencing.md`
- **The design calls**: each one decided, or open with its options and one recommendation, per
  `decisions.md`
- **The optional parts**: which of the parts `plan-parts.md` lists the plan needs, and none it does
  not
- **Related plans**: any plan this one blocks, waits on, amends or supersedes

## 3. Scaffold the Plan

The scaffold creates the folder from `templates/plan/`, named as `naming.md` sets:

```bash
yarn workspace @tooling/agents docs-writing-design:scaffold plan <subject> --title "<title>" --issue <number>
```

Then complete the folder by hand:

1. **Copy each optional part** the plan needs from `templates/parts/` into the plan folder, keeping
   its file name.
2. **Copy `templates/plan/phases/01-first-phase.md` once per further phase**, to a page named as
   `naming.md` sets for `phases/`, such as `phases/02-part-writer.md`.
3. **Hand each research page to `docs-writing-spike`**, which writes it under the plan's `research/`
   on the spike template.
4. **Add the plan to `plans/index.md`.**

A plan of one or two phases may be one page instead of a folder, and a plan for one small issue is.
The scaffold does not create that form: write it at the name `naming.md` sets, with the sections of
`templates/plan/index.md` and one section per phase carrying its own `Done When` list.

## 4. Brief the Writer

Launch one `design-writer` agent for the pages, or one per disjoint set where the plan has more than
five pages. The brief names:

- **The pages**: the pages the agent owns, by path, and any page it creates
- **The decisions**: the settled ones, the open ones with their recommendation, and the facts each
  page rests on
- **The baseline**: each observation and where it was observed
- **The issues**: each number, and which phases have none
- **The packages**: the files each agent that builds the plan will own, and which agent, per
  `.rule-library/workflow/subagent-dispatch.md`
- **The references**: `code-blocks.md`, `task-lists.md`, `issues-and-sequencing.md` and
  `decisions.md`, by path, for the agent to read before its first write

The brief names no rule, per `.rule-library/workflow/subagent-dispatch.md`.

## 5. Read the Pages

Read each page against the brief, and send a defect back to the same agent:

- **Decisions**: every decision reads as settled or open exactly as it was settled, carries no
  checkbox, and nothing is invented
- **Issues and order**: the phase table, the sequencing diagram and, where one exists, the roadmap
  name the same phases and issues, and a phase's status appears only in the phase table
- **Items**: each `Done When` item meets `task-lists.md`, and each phase has 3 to 12 of them
- **Blocks**: each block meets `code-blocks.md`
- **Content**: no placeholder comment, person's name, verification phase or pull request step
  remains, per `docs/wiki/practices/documentation/design-documents/plan-content.md`

## 6. Report

Name each page written, the open decisions with their recommendations, and each phase with no issue.
Offer to file those issues, and file none without the developer's word.

## 7. Put the Plan on a Draft Pull Request, Where Asked

Where the developer asked for a draft pull request with the plan:

1. **Open it with the plan alone**: commit the plan as a `docs` commit, push the branch, and open a
   draft from `.github/pull_request_template.md` with `Closes #<issue> (<what it is>)`, per
   `.rule-library/workflow/pr-descriptions.md`. End the turn on its link.
2. **Iterate on it**: a change the developer asks for goes through `docs-revising-plan`, which
   pushes it to the same branch.
3. **Build it there once the developer says the plan is settled and to start**, never before: follow
   steps 2 to 5 of "Carry the Plan Out" in `.claude/skills/issue-planning/SKILL.md` on this branch.
   The commits tick the `Done When` items they complete, and the push is followed by a title and a
   body that describe the code.

## What This Skill Refuses

Each neighboring request belongs to another skill:

| Request                                                                  | Skill                |
| ------------------------------------------------------------------------ | -------------------- |
| A change to what an existing plan intends                                | `docs-revising-plan` |
| What a plan has left, or where it stands                                 | `docs-plan-status`   |
| Ticking an item or rewriting a status                                    | `docs-syncing-plan`  |
| The design of one change with no sequencing, where no plan was asked for | `docs-writing-spec`  |
| A plan of one issue given in the conversation                            | `issue-planning`     |
| One decision with authority beyond the plan                              | `docs-writing-adr`   |
| A research page or a spike                                               | `docs-writing-spike` |
