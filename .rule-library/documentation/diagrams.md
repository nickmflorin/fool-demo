---
description:
  'Draw a diagram wherever a reader would otherwise rebuild a shape from prose, in a plain-text
  block unless only mermaid stays legible'
paths:
  - '**/*.md'
select:
  acts: ['plan', 'design-document']
  exclude: ['<generated-file>']
  design-units: ['prose', 'code-block']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.examples']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/diagrams.md -->

# Diagrams

<!-- illustrative-paths: docs/assets -->

Draw a diagram wherever a reader would otherwise rebuild a shape from prose: three or more things
and how they relate, an order with branches or parallel lanes, or an arrangement in space. The
diagram sits beside the prose that explains it, and a requirement is still stated in words.

## Where to Draw

| Where                                                            | How strongly                                                                                                                                                                           |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plans, specs and ADRs under `docs/engineering-journal/`          | A design whose subject has one of the shapes below draws it. A phase order, a call sequence, an architecture or a layout described in prose alone is a review finding.                 |
| Reference pages under `docs/wiki/reference/`, and all of `docs/` | Draw wherever a picture says it better. Draw the relationships that change rarely, never an inventory, as `docs/wiki/practices/documentation/reference-value.md` holds any passage to. |
| Practices pages under `docs/wiki/practices/`                     | Draw the shape a rule prescribes wherever the picture argues it more clearly. A large diagram goes on the wiki page rather than in the library rule.                                   |
| The rule library, `CLAUDE.md` and every `SKILL.md`               | Draw where the diagram states a requirement better than text would. Every line loads into an agent's context, so keep it small, and put a large one on the wiki page.                  |

- **A plan, spec or ADR under `docs/engineering-journal/` whose subject has one of the shapes below
  draws it, and a phase order, a call sequence, an architecture or a layout described in prose alone
  is a review finding.**
- **Draw in a reference page under `docs/wiki/reference/`, and in all of `docs/`, wherever a picture
  says it better, drawing the relationships that change rarely and never an inventory.**
- **Draw in a practices page under `docs/wiki/practices/` the shape a rule prescribes wherever the
  picture argues it more clearly, and put a large diagram on the wiki page rather than in the
  library rule.**
- **Draw in the rule library, `CLAUDE.md` and every `SKILL.md` where the diagram states a
  requirement better than text would, keep it small, and put a large one on the wiki page.**

## Common Situations

The table names common shapes rather than every shape, so a shape it does not name still earns a
diagram:

- **Draw a diagram for a shape the table does not name, because it names common shapes rather than
  every shape.**

| Situation              | What the diagram shows                                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Order of work          | Phases, issues or tasks: which blocks which, which run in parallel, and the critical path.                                             |
| Architecture           | The components of a system or a feature, their boundaries and layers, and how they connect.                                            |
| Codebase dependencies  | Which workspaces, packages, modules or files depend on which, and the direction a dependency may run.                                  |
| Runtime interactions   | Which service or process calls which, in what order and over what: an HTTP route, a queue, a socket.                                   |
| Flows and decisions    | A process with steps, branches and loops: a request's lifecycle, a pipeline, a decision tree.                                          |
| UI layout              | A page's or a component's regions, how its parts sit beside, above and inside one another and at what relative size, and what scrolls. |
| Responsive layout      | How that arrangement changes at each breakpoint, one diagram per breakpoint.                                                           |
| Data and storage       | Where data is written and read, which part owns each store, and the shape of what is stored.                                           |
| States and transitions | An entity's states, the events that move it between them, and the states that end it.                                                  |
| Before and after       | A structural change: what moves, splits or merges, drawn as the shape before and the shape after.                                      |

- **An order of work is drawn in a design document alone, never on a page under `docs/wiki/`**,
  which carries no plan, per `docs/wiki/practices/documentation/zone-separation.md`.

A folder layout is a tree, held by "File Layouts Are Drawn as Trees" in
`docs/wiki/practices/documentation/code-examples.md`.

## The Form

- **A plain-text diagram in a `text` block is the default.** It reads the same in the raw file, a
  terminal, a diff and an agent's context.
- **Mermaid is used only where plain text would not stay legible**: a graph with many nodes and
  crossing edges, or a diagram a script generates. It is fenced as `mermaid`.
- **A plain-text diagram keeps to one style**: box-drawing characters or plain ASCII.
- **A plain-text diagram in a `text` block may run past 100 columns where a narrower drawing would
  be harder to read, within 160 where it can and never past 200.**
- **The 100-column limit still binds prose, code and every other fenced block.**
- **The source lines of a generated mermaid fence are not laid out to a width**: each runs as long
  as its label makes it.
- **Names match the code**: components, services, files, commands and routes as they are written.
- **Draw one idea to a diagram.** A second shape gets a second diagram.
- **A sentence before the block says what it shows**, and a legend or a note below it names any
  symbol, marker or arrow direction a reader would otherwise guess.
- **A generated diagram's legend may be one shared legend that each diagram links**, in place of a
  note under every block.
- **An arrow points the way the call, the dependency or the flow runs.**

```text
Disallowed: the order is told in prose, so the reader draws the sequence for themselves.
  The CLI lists the runs in the bucket, asks Ollama for the model digest and the screener for its
  models, then embeds and screens each example, and writes the dataset back to the bucket.

Correct: the same order, drawn, so the parties and the sequence read at a glance.
    CLI          bucket       Ollama       screener
     │             │            │             │
     │────────────▶│            │             │  1. list runs/ and read each run
     │─────────────────────────▶│             │  2. GET /api/tags, for the model digest
     │───────────────────────────────────────▶│  3. GET /v1/models
     │─────────────────────────▶│             │  4. POST /api/embed, for each example
     │───────────────────────────────────────▶│  5. POST /v1/chat/completions, for each example
     │────────────▶│            │             │  6. write datasets/<hash>/
```

```text
Disallowed: four steps in mermaid, which reads as source until something renders it.
  flowchart LR
    bootstrap --> sample --> merge --> train

Correct: the same flow in plain text, legible in the raw file and a terminal.
  bootstrap ──▶ review sample ──▶ review merge ──▶ train
```

## A Generated SVG

- **A generated SVG is used only where a web is too large for a plain-text or mermaid diagram, or
  where several views are drawn from one data file.** Anything smaller keeps the form above.
- **A diagram of how the repository or the product works is generated into the folder under
  `docs/wiki/reference/` that documents its subject**, never into `docs/assets/` or a plan.
- **A diagram file under `docs/wiki/` is held to the section "Every Wiki Diagram Is Embedded" in
  `docs/wiki/practices/documentation/zone-separation.md`.**
- **A generated diagram under `docs/wiki/reference/` may draw a part that does not exist, only as a
  placeholder marked as not built**, and the prose beside it describes what exists.
- **A part that is not built is drawn with a dashed outline, never by opacity or colour alone**, and
  a mermaid diagram also ends its label with the text marker `(planned)`.
- **Its data sits beside the SVG, in a yaml or json file in the folder the SVG is generated into.**
- **A typed module inside the generator's own folder counts as that data where the data references
  code a data file cannot express**, as the architecture overview's components reference the sources
  of the stack versions it formats. The data never sits inside the generator's flow files, the
  module that renders.
- **Its generator is a module under `tooling/docs/src/diagrams/`, grouped by subject** (one folder
  per subject, such as `architecture/`), built on the shared layer in
  `tooling/docs/src/diagram-engine/`: the graph model, the layout, the SVG emitter with the
  architecture overview's style tokens, the mermaid emitter with its style mapping, the legend and
  the check. The command that runs it sits under `tooling/docs/src/scripts/`.
- **A root `docs:<name>` script regenerates it, and a `docs:<name>:check` script fails CI when the
  committed file differs from what the generator renders**, as `yarn docs:diagram:overview` and
  `yarn docs:diagram:overview:check` do.

```text
Correct: the data is a yaml file, one generator draws every view, and a check holds them level.
  orders/flow.yaml            the data
  orders/flow-*.svg           the generated views
  yarn docs:orders            regenerates the views
  yarn docs:orders:check      fails when a committed view differs from the yaml

Disallowed: the same views drawn by hand, so each one drifts from the data the others read.
  orders/flow-overview.svg    edited in a vector editor, with no data file and no check
```

## A Generated Mermaid Diagram

- **A generated mermaid diagram is used where a diagram small enough to read in the page is drawn
  from a data file.**
- **It is written into a generated region of the section that documents its subject, and a marker
  pair on that page claims the subject**: `<!-- generated: <region name> -->` opens the region and
  `<!-- /generated -->` closes it.
- **Nothing hand-written goes between the markers.** The sentence that says what the diagram shows
  sits above the opening marker.
- **Its data stays in the data file's folder, and the data names no page.** The marker on the page
  is the claim.
- **It is drawn from the same style definitions as the generated SVGs**, the diagram engine's theme
  and the generator's own palettes, kinds and edge styles, through the engine's one mermaid style
  mapping, and never from a style table of its own.
- **The system map that `yarn docs:diagram:architecture` writes and the tooling-layers graph that
  `yarn docs:layers` writes are drawn without that mapping.** Each comes into line in a change that
  edits its generator, never in a sweep.
- **It is sized to read in the page without long scrolling**: smaller text than mermaid's default,
  tight spacing, no bold node labels, and a flow drawn left to right, all set by the shared mapping
  and the generator.
- **Every link sits in a markdown link line under the fence, never in a mermaid `click` directive.**
- **One flowchart draws one flow.** A diagram of how several flows connect draws each flow as one
  node.
- **The generator's `docs:<name>` script regenerates every region, and its `docs:<name>:check`
  script fails CI when a committed region differs from what the generator renders**, as
  `yarn docs:diagram:flows` and `yarn docs:diagram:flows:check` do.
- **The check reports a subject no page claims, a subject two pages claim, and a marker naming a
  subject the data does not declare.**

```text
Correct: the page claims the flow with an empty marker pair, the generator fills it, and the links
sit under the fence.
  The checkout flow runs from the cart to a paid order:
  <!-- generated: flow checkout -->
  (the mermaid fence the generator writes)
  - **Continues in**: [Shipping](./shipping.md#shipping)
  <!-- /generated -->

Disallowed: the diagram is written by hand into the page, styles itself and links through click,
so it drifts from the data and from the SVG views drawn from it.
  flowchart TB
    cart["Cart"] --> pay["Pay"]
    classDef step fill:#eeeeee
    click pay "./shipping.md"
```

## Applying the Convention

- **A hand-drawn mermaid diagram already in a page converts to plain text only in a change that
  already edits that diagram, never in a sweep**, per
  `docs/wiki/practices/workflow/change-scope.md`.
- **A generated diagram, such as the tooling-layers graph `yarn docs:layers` writes, is changed in
  its generator, never in the page.**
- No checker reads a hand-drawn diagram, so authorship and the Claude review hold this rule.
- The `docs-drawing-diagrams` skill is the procedure for drawing a diagram, or for sweeping a
  document for the passages that describe a shape in prose.
