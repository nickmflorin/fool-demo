# Issue Flow Diagrams

This folder holds the generated SVG views of the issue, milestone and issue-linking flows in the
flow web.

## Sections

1. [filing-issue.svg](./filing-issue.svg): issue filing
2. [grooming-issues.svg](./grooming-issues.svg): grooming, sizing, splitting and reorganizing
3. [linking-pr-issues.svg](./linking-pr-issues.svg): linking a pull request to its issues
4. [organizing-milestones.svg](./organizing-milestones.svg): creating, adopting, splitting and
   consolidating milestones
5. [choosing-milestone.svg](./choosing-milestone.svg): choosing the milestone

## Content

`yarn docs:diagram:flows` writes every SVG in this folder from
[`flow.yaml`](../../flow-web/flow.yaml), and no file here is edited by hand. The generator is
described in
[the documentation scripts reference](../../../scripts/documentation.md#docsdiagramflows). The pages
in the folder above document these views, and [the flow web page](../../flow-web/index.md) embeds
them.

### What Belongs Here

This folder holds only generated flow SVGs of the issue and milestone area, and each file is
regenerated from `flow.yaml` rather than drawn.

### What Does Not

Three kinds of file have a home elsewhere:

- **Views of pull request flows**: [pull-requests/diagrams](../../pull-requests/diagrams/index.md)
- **Views that span every flow**: [workflows/diagrams](../../diagrams/index.md)
- **Hand-drawn diagrams**: these sit in text blocks on the page they explain, never in this folder
