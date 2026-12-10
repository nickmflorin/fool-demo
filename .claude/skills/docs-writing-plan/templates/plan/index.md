# {{title}}

<!-- One short paragraph: what the plan delivers, who it is for, the issue {{issue}} that tracks it,
     and a link to its spec where one exists. -->

## Sections

1. [Phases](./phases/index.md): the work in order, with each phase's issue and status

<!-- Add one entry for each optional part the plan carries, such as decisions.md or research/. -->

## Structure

Child modules at this level are `[plan-part]/`, one per part of the plan that holds more than one
page. A part that fits on one page is a page here, never a folder.

## Content

The plan is organized into the pages its sections list names.

### What Belongs Here

<!-- A sentence with this plan as its subject, saying what it decides and builds. -->

### What Does Not

The following neighboring subjects have homes of their own:

- <!-- **Subject**: the page or plan that covers it -->

## Baseline Without the Change

The table records what happens without the change, observed on the day the plan is written, and the
failure the plan predicts will continue until it lands:

| Observed without the change | Predicted failure   | Where it was observed |
| --------------------------- | ------------------- | --------------------- |
| <!-- What happens -->       | <!-- What fails --> | <!-- Source -->       |

## Goal

<!-- The outcome in one or two sentences, as something a reader can observe. -->

## Design

<!-- The shape of the change and the reason for it. Where the plan turns on one or two signatures,
     state them in one block each, per the code-blocks reference of docs-writing-design. -->

The diagram shows <!-- the parts and the direction of each arrow -->:

```text
caller ──► new part ──► existing part
```

## Related Plans

<!-- One line per relation, each a link and one of blocks, blocked by, amends or supersedes, or the
     sentence "No other plan relates to this one." -->

## Amendment Log

The plan has not been amended.
