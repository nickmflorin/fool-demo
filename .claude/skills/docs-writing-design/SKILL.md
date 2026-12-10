---
name: docs-writing-design
description:
  Route a request for a design document under docs/engineering-journal/ (a plan, a spec, an
  architecture decision record or a spike, new or existing) to the skill that writes or maintains
  that kind, after the aging test of document-placement decides it belongs in the journal at all.
  Use when the developer says "write a design doc", "write this up", "where should this design go",
  "plan this out", "is this a plan or a spec", or invokes /docs-writing-design, and whenever a
  request names a design document without naming its skill. It writes no page itself. It holds the
  references every design-document skill reads and the scaffold script they run.
argument-hint: '[<what the document is about, or an existing path>]'
---

# Writing Design Documents

This skill decides which skill a design-document request belongs to, and hands it over. It writes no
page. The skills it routes to load its references by path and run its scaffold script:

```text
                       ┌──► docs-plan-status   where a plan stands, read-only
                       ├──► docs-syncing-plan            what a plan records as shipped
                       ├──► docs-revising-plan           what an existing plan intends
docs-writing-design ───┼──► docs-writing-adr             one decision with lasting authority
     (routes)          ├──► docs-writing-spike           a question only measuring can answer
                       ├──► docs-writing-spec            the shape of one change
                       └──► docs-writing-plan            work that lands in ordered steps
```

## 1. Apply the Aging Test

Read the aging test in `docs/wiki/practices/documentation/document-placement.md`. A page that would
be edited whenever the code changes is a wiki page, not a design document: say so, name the wiki
division it belongs in, and stop.

## 2. Route by the First Question Answered Yes

Ask these in order, and hand the request to the skill of the first that is answered yes:

| Order | Question                                                                                     | Skill                |
| ----- | -------------------------------------------------------------------------------------------- | -------------------- |
| 1     | Does it ask where an existing plan stands, what is left or next, or whether it is current?   | `docs-plan-status`   |
| 2     | Does it ask to tick, split or sync an existing plan, or to reorganize the issues it reports? | `docs-syncing-plan`  |
| 3     | Does it change what an existing plan intends for work not yet landed?                        | `docs-revising-plan` |
| 4     | Is it one decision already made, with authority beyond one change?                           | `docs-writing-adr`   |
| 5     | Is it a question that only measuring or trying can answer, or research?                      | `docs-writing-spike` |
| 6     | Is it the shape and trade-offs of one change, with no sequencing?                            | `docs-writing-spec`  |
| 7     | Is it work that will land in more than one step, in an order?                                | `docs-writing-plan`  |

A change to an existing spec, ADR or spike is a correction before anyone acted on it, or a new
document that supersedes it, so it goes to the skill that writes that kind. A research page inside a
plan goes to `docs-writing-spike`, which writes it under the plan's `research/`.

A plan can carry its own design, so a separate spec earns its place only where the design needs
review before the work is sequenced, or where another session will build it. Where both are written,
the plan and the spec link to each other.

## 3. Hand Over

Before handing over, search the zone for a document on the same subject, so that the receiving skill
revises, corrects or supersedes it rather than writing a second one. Hand the request to the skill
the table named, with the existing document's path where one was found, and say which skill took it
and why.

## The Shared References

Each reference lives in this skill's `references/` directory, and a skill reads one by path at the
step that needs it, never copying it. Each points at the rule that owns its subject:

| Reference                  | Holds                                                               | Read by                          |
| -------------------------- | ------------------------------------------------------------------- | -------------------------------- |
| `naming.md`                | The name of a zone entry and of a page inside a plan folder         | Every writing skill              |
| `code-blocks.md`           | What a block holds in each kind, with examples                      | Every writing and revising skill |
| `task-lists.md`            | What a `Done When` item says, with examples                         | Both plan skills, report, sync   |
| `issues-and-sequencing.md` | The one home of each issue, status and dependency, and the register | Both plan skills                 |
| `decisions.md`             | The form of a decision and the hand-off to an ADR                   | Both plan skills, spec, ADR      |
| `lifecycle.md`             | Which edit each kind permits, and which skill makes it              | Every skill in the family        |
| `plan-parts.md`            | The required core and the optional parts of a plan                  | Both plan skills                 |

## The Scaffold Script

One script creates every kind from the template of the skill that writes it, and prints each path it
created. It names the entry from the subject and the date, so no skill composes a name by hand, and
it never overwrites a file:

```bash
yarn workspace @tooling/agents docs-writing-design:scaffold <kind> <subject> --title "<title>" --issue <number>
```

The kind is `plan`, `spec`, `adr` or `spike`. `--issue` is left off where no issue exists, and the
page then reads `not filed`.

## What This Skill Refuses

This skill writes, revises, reports on and syncs nothing. Every page write is the skill the table
names, and a page the aging test sends to the wiki is outside this family.
