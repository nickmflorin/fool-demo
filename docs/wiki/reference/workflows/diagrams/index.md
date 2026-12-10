# Flow Web Diagrams

This folder holds the generated SVG views that span the whole pull request and issue flow web: the
overview of every flow and the shared services.

## Sections

1. [workflow-overview.svg](./workflow-overview.svg): the overview of every flow, with the requests
   that enter each
2. [shared-services.svg](./shared-services.svg): the shared services that the other flows call

## Content

`yarn docs:diagram:flows` writes every SVG in this folder from [`flow.yaml`](../flow-web/flow.yaml),
and no file here is edited by hand. The generator is described in
[the documentation scripts reference](../../scripts/documentation.md#docsdiagramflows). The pages in
the folder above document these views, and [the flow web page](../flow-web/index.md) embeds them.

### What Belongs Here

This folder holds only generated flow SVGs of the flow web that span more than one area, and each
file is regenerated from `flow.yaml` rather than drawn.

### What Does Not

Three kinds of file have a home elsewhere:

- **Views of pull request flows**: [pull-requests/diagrams](../pull-requests/diagrams/index.md)
- **Views of issue and milestone flows**: [issues/diagrams](../issues/diagrams/index.md)
- **Hand-drawn diagrams**: these sit in text blocks on the page they explain, never in this folder
