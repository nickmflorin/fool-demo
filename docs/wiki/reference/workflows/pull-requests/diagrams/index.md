# Pull Request Flow Diagrams

This folder holds the generated SVG views of the pull request flows in the flow web.

## Sections

1. [addressing-pr-feedback.svg](./addressing-pr-feedback.svg): addressing feedback, replying and
   reconciling
2. [fixing-ci.svg](./fixing-ci.svg): CI
3. [merging-pr.svg](./merging-pr.svg): landing, merging and following up
4. [opening-pr.svg](./opening-pr.svg): creating, marking ready, pushing and describing a pull
   request
5. [reviewing-pr.svg](./reviewing-pr.svg): reviewing
6. [running-pr-stacks.svg](./running-pr-stacks.svg): stacks, bulk runs and watching

## Content

`yarn docs:diagram:flows` writes every SVG in this folder from
[`flow.yaml`](../../flow-web/flow.yaml), and no file here is edited by hand. The generator is
described in
[the documentation scripts reference](../../../scripts/documentation.md#docsdiagramflows). The pages
in the folder above document these views, and [the flow web page](../../flow-web/index.md) embeds
them.

### What Belongs Here

This folder holds only generated flow SVGs of the pull request area, and each file is regenerated
from `flow.yaml` rather than drawn.

### What Does Not

Three kinds of file have a home elsewhere:

- **Views of issue and milestone flows**: [issues/diagrams](../../issues/diagrams/index.md)
- **Views that span every flow**: [workflows/diagrams](../../diagrams/index.md)
- **Hand-drawn diagrams**: these sit in text blocks on the page they explain, never in this folder
