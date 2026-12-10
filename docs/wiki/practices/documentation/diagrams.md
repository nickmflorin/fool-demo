<!-- Rule-sync: aa2045c4b14d -->

# Diagrams

<!-- illustrative-paths: docs/assets -->

This page argues for drawing a diagram wherever a reader would otherwise rebuild a shape from prose,
and for drawing it in plain text unless only mermaid stays legible.

## Content

A paragraph that walks through five services calling one another in order asks its reader to hold
the services, the calls and the order in their head at once, and to draw the picture the author
already had. A diagram hands that picture over. It shows at a glance what prose has to spell out one
relation at a time: which part talks to which, what comes first, what runs alongside what, what sits
inside what. Most documents in this repository describe exactly those shapes, and most of them
describe them in prose today.

### What Belongs Here

This page sets when a document draws a diagram, how strongly each kind of document is pushed to, and
the form a diagram takes.

### What Does Not

A folder layout is a tree, and its conventions belong to
[Code Examples](./code-examples.md#file-layouts-are-drawn-as-trees), which also sets the language
tag on every fenced block.

## Where to Draw

How hard a document is pushed to draw depends on who reads it and what reading it costs:

| Where                                                            | How strongly                                                                                      |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Plans, specs and ADRs under `docs/engineering-journal/`          | A design whose subject has one of the common shapes draws it, and prose alone is a review finding |
| Reference pages under `docs/wiki/reference/`, and all of `docs/` | Draw wherever a picture says it better, held to the bar every reference passage meets             |
| Practices pages under `docs/wiki/practices/`                     | Draw the shape a rule prescribes wherever the picture argues it more clearly                      |
| The rule library, `CLAUDE.md` and every `SKILL.md`               | Draw where the diagram states a requirement better than text, and keep it small                   |

### Plans and Specs

A design document is where a diagram pays most. Its reader is deciding whether the design is right,
and a phase order, a call sequence or a layout is far easier to judge as a picture than as a
paragraph: a missing arrow, a phase that blocks nothing, a region with no owner shows up on sight.
The diagram is also where a reviewer and the author agree on the shape before any code exists, so a
plan or spec that describes one of the common shapes in prose alone is the case a reviewer raises.

### Reference Pages and the Rest of `docs/`

A reference page describes a system that already exists, so its diagram can go stale like any other
passage. It is held to [Reference Value](./reference-value.md): draw the relationships that change
rarely, such as which service calls which or how a page's regions are arranged, and never an
inventory that is wrong the first time a file is added.

### Practices Pages

A practices page argues a rule, and a picture of the shape the rule prescribes is often the clearest
argument it can make. The page is read on demand rather than loaded into an agent's context, so it
is also where a large or explanatory diagram belongs.

### The Rule Library and `CLAUDE.md`

A library rule loads into an agent's context whenever it attaches, and `CLAUDE.md` loads on every
turn, so each line there costs tokens in every session that reaches it. A diagram still belongs
there when it states the requirement better than text would, because an agent misreading a
requirement costs more than the tokens a small picture adds. The restraint is size: a diagram in a
library rule stays small, and a large one moves to the wiki page.

## Common Situations

Some shapes come up again and again, and each reads better drawn than told. The table of them is a
set of prompts rather than a gate, so a shape it does not name still earns a diagram whenever a
reader would otherwise rebuild it from prose. It lists each recurring situation and what its diagram
shows:

| Situation              | What the diagram shows                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| Order of work          | Phases, issues or tasks: which blocks which, which run in parallel, and the critical path                       |
| Architecture           | The components of a system or a feature, their boundaries and layers, and how they connect                      |
| Codebase dependencies  | Which workspaces, packages, modules or files depend on which, and the direction a dependency may run            |
| Runtime interactions   | Which service or process calls which, in what order and over what route, queue or socket                        |
| Flows and decisions    | A process with steps, branches and loops: a request's lifecycle, a pipeline, a decision tree                    |
| UI layout              | A page's regions, how its parts sit beside, above and inside one another, their relative size, and what scrolls |
| Responsive layout      | How that arrangement changes at each breakpoint, one diagram per breakpoint                                     |
| Data and storage       | Where data is written and read, which part owns each store, and the shape of what is stored                     |
| States and transitions | An entity's states, the events that move it between them, and the states that end it                            |
| Before and after       | A structural change: what moves, splits or merges, drawn as the shape before and after                          |

An order of work is the shape plans most often leave in prose. It belongs to a design document
alone, since a page under the wiki carries no plan, as [Zone Separation](./zone-separation.md)
holds. Drawn, it shows at once what can run in parallel and what waits:

```text
 1 schema ──▶ 2 api routes ──┐
      │                      ├──▶ 5 release
      └────▶ 3 seed data ────┤
                             │
 4 docs ─────────────────────┘

 2 and 3 run in parallel once 1 lands, 4 can start at any time, and 5 waits on 2, 3 and 4.
```

A layout is drawn once per breakpoint, so the reader sees what moves where as the width changes:

```text
From 1024px: the filters sit beside the table at a fixed width.
+------------------------------------------------------+
| App header                                           |
+----------------+-------------------------------------+
| FilterSidebar  | OrdersTable                         |
| 280px, fixed   | scrolls on its own                  |
|                |                                     |
+----------------+-------------------------------------+

Below 1024px: the filters move into a drawer behind [Filters].
+---------------------------+
| App header                |
+---------------------------+
| [Filters]        [Export] |
+---------------------------+
| OrdersTable, scrolls      |
|                           |
+---------------------------+
```

A state machine names every transition, including the ones prose tends to drop, such as a retry:

```text
 queued ──start──▶ running ──finish──▶ succeeded
                      │
                      └──error──▶ failed ──retry──▶ queued
```

## Why Plain Text Over Mermaid

A plain-text diagram is the default because it is the same picture everywhere the file is read: in
the raw markdown, in a terminal, in a diff, in a code review's side-by-side view, and in an agent's
context, which reads the file as text. Mermaid is a description of a picture that something has to
render, so in every one of those places it reads as source, and an agent reading it has to lay the
graph out in its head, which is the work the diagram was meant to save. Plain text is also simpler
to keep true: editing a box is editing a line.

```text
Disallowed: four steps in mermaid, which reads as source until something renders it.
  flowchart LR
    bootstrap --> sample --> merge --> train

Correct: the same flow in plain text, legible in the raw file and a terminal.
  bootstrap ──▶ review sample ──▶ review merge ──▶ train
```

Mermaid earns its place where plain text stops being legible: a graph with many nodes and crossing
edges, where a hand layout either tangles or takes longer to maintain than it saves, and a diagram a
script generates, where nothing is laid out by hand at all. The tooling-layers graph is the second
kind.

## The Form

A diagram is read by someone who does not yet know the shape, so it carries everything needed to
read it:

- **A plain-text diagram keeps to one style: box-drawing characters or plain ASCII.** Box-drawing
  lines such as `┌─┐` and `──▶` read cleaner and match the file trees; plain ASCII such as `+--+`
  and `-->` is quicker to type and edit, which suits a wireframe that will change. Mixing the two in
  one diagram makes the reader ask whether the difference means something.
- **A plain-text diagram in a `text` block may run past 100 columns where a narrower drawing would
  be harder to read, within 160 columns where it can and never past 200.** Why a diagram is wider
  than everything else on the page is
  [The Width of a Plain-Text Diagram](#the-width-of-a-plain-text-diagram).
- **A generated mermaid fence is not laid out to a width.** Its source is a list of nodes and edges
  that the renderer lays out, so a line's length changes nothing in the picture, and breaking a long
  label across source lines would only make the generator's output harder to compare.
- **Names match the code.** A box labelled with the component, service, file or command as it is
  written can be searched for; a paraphrase cannot.
- **One idea to a diagram.** A diagram showing both the call order and the data stored mixes two
  shapes and makes each harder to see.
- **A sentence goes before it, and a legend where one is needed.** The sentence tells the reader
  what to look for, and a note names any symbol, marker or arrow direction they would otherwise have
  to guess. A generated diagram may link one shared legend in place of a note under every block: a
  generator draws every one of its diagrams from the same kinds, so a note repeated under each would
  say the same thing every time, and one legend kept by the generator cannot drift between copies.
- **Arrows point the way the call, the dependency or the flow runs**, so every arrow in the corpus
  reads the same way.

### The Width of a Plain-Text Diagram

A diagram is a grid, so its width is set by how many parties, lanes or columns it has to hold side
by side. Squeezed into 100 columns, a sequence with many parties breaks its labels across lines and
packs its lanes too close to tell apart, and a dependency map bends its arrows around text that has
nowhere else to go. The result is harder to draw, harder to edit and harder to read, which defeats
the reason the diagram was drawn. A plain-text diagram in a `text` block may therefore run past 100
columns wherever a narrower drawing would read worse.

The allowance has two bounds. A diagram stays within 160 columns where it can, and it never
passes 200. A diagram that still needs more is split, and the part that overflows goes in a diagram
of its own:

```text
Correct: a call sequence across seven services is drawn 150 columns wide, so every lane keeps its
label whole and its arrows straight.

Disallowed: the same sequence squeezed into 100 columns, its labels broken across two lines and its
lanes too close to tell apart.

Disallowed: a dependency map drawn 240 columns wide, past the 200-column ceiling, where a second
diagram would carry the part that overflows.
```

The allowance reaches the drawing alone. Prose wraps at 100 columns because Prettier's
`proseWrap: always` reflows it there, and a code block keeps its lines within 100 because it is held
to the code it shows. Neither has the grid that makes a diagram wide, so the 100-column limit still
binds them, the sentence before a diagram and the legend under it included. Prettier never reflows a
`text` block and no checker measures one, so the two bounds are held by whoever draws the diagram
and by review.

## A Generated SVG

Plain text and mermaid both stop being legible at some size. A web of a few hundred nodes with
branches that cross cannot be laid out by hand in a text block, and mermaid's own layout tangles it
into one unreadable sheet. A generated SVG is the form for that case, and for the other case that
hand drawing cannot serve: several views of one body of data, where a hand-drawn set drifts apart
the first time one view is edited and the others are not.

A generated SVG is therefore used where a web is too large for plain text or mermaid, or where
several views are drawn from one data file. A diagram below that size keeps the form above, because
a generated one costs a data file, a generator and a check that a plain-text block never needs.

### Where the Output Lives

A diagram of how the repository or the product works is reference material, so it is generated into
the folder under `docs/wiki/reference/` that documents its subject. A diagram kept under
`docs/assets/` sits away from the page that explains it, and one kept in a plan is buried once the
plan is finished, because a plan is a dated record that no later change keeps true.

How a diagram file under `docs/wiki/` is shown in a page, and what fails when it is not, is
[Every Wiki Diagram Is Embedded](./zone-separation.md#every-wiki-diagram-is-embedded).

A reference diagram may draw a part that does not exist, as a placeholder marked as not built. The
whole shape of a flow is what tells a reader where a missing part slots in, and the marking keeps
the part from reading as current. The allowance covers the drawing alone, so the prose beside the
diagram describes what exists.

### How a Part That Does Not Exist Is Marked

The marking is a dashed outline, never opacity or colour alone. A faded or recolored box reads as a
styling choice to anyone who has not opened the legend, and a reader who cannot tell the colours
apart loses the distinction entirely, while a dashed edge survives both. A mermaid diagram also ends
the part's label with the text marker `(planned)`, because its source is read as text in a diff and
an agent's context, where no outline shows.

### Where the Data and the Generator Live

The data is a yaml or json file in the folder the SVG is generated into. Keeping it beside the
output lets a reader open the data from the picture, and keeps the generator's flow files free of
anything a person edits to change what the diagram says. A data file cannot express data that
references code, so a typed module inside the generator's own folder counts as the data in that
case. The architecture overview's components are such data, because each one references the sources
of the stack versions the overview formats. The module that renders never holds the data, whichever
form it takes.

The generator is a module under `tooling/docs/src/diagrams/`, with one folder per subject, such as
the system map under `architecture/`, and the command that runs it sits under
`tooling/docs/src/scripts/`. Each module holds its own data reading and its own flow only. The graph
model, the layout, the SVG emitter, the style tokens taken from the architecture overview, the
mermaid emitter with the style mapping that turns those tokens into mermaid, the legend and the
check live once in the shared layer at `tooling/docs/src/diagram-engine/`, so a new diagram is its
data and a small module rather than a new renderer, and every generated diagram reads as one family.

### A Check Holds the File Level

A generated file that nothing compares goes stale the first time its data changes. A root
`docs:<name>` script regenerates the SVG, and a `docs:<name>:check` script renders it in memory and
fails CI when the committed file differs, as `yarn docs:diagram:overview` and
`yarn docs:diagram:overview:check` do for the architecture overview. An edit to the SVG itself is
overwritten by the next run, so the change is made in the data or in the generator.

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

A generated SVG answers the whole web, but it sits on its own page, a click away from the prose that
explains any one part of it. A generated mermaid diagram answers the part: where a diagram small
enough to read in the page is drawn from a data file, the generator writes it into the section that
documents its subject, so the reader meets the picture beside the words. GitHub renders the fence,
and the generator keeps it true to the data, which a hand-drawn mermaid diagram of the same flow
would not be.

### Where the Region Sits and Who Claims It

The diagram is written into a generated region of the section that documents its subject, and a
marker pair on that page claims the subject. The page author writes the pair empty and the generator
fills it:

```markdown
<!-- generated: flow checkout -->

<!-- /generated -->
```

Nothing hand-written goes between the markers, because the next run replaces everything there. The
sentence that tells the reader what the diagram shows sits above the opening marker, where it
survives regeneration.

The claim lives on the page and never in the data. The data file stays in its folder and names no
page, so moving a section to another page moves only its marker, and the data says nothing that a
reorganized wiki could make false. The generator finds the claims by reading the pages, and derives
every link to a claimed section from the heading the marker sits under.

### Drawn From the Same Style Definitions

A generated mermaid diagram is drawn from the same style definitions as the generated SVGs: the
diagram engine's theme and the generator's own palettes, kinds and edge styles. One style mapping in
the engine turns those definitions into mermaid, so a step, a question or a planned part looks the
same in the page's diagram as in the SVG view of the same flow. A second style table written for
mermaid would be a second copy of every colour and shape, and the two forms would drift apart the
first time the theme changed and only one table followed it.

Mermaid cannot carry everything the SVG emitter draws, such as opacity, type sizes or a barred
rectangle. The mapping stands in for each with the nearest form mermaid has, and the engine's spec
over the mapping fails when a style definition has no mermaid form at all.

The system map that `yarn docs:diagram:architecture` writes and the tooling-layers graph that
`yarn docs:layers` writes are generated mermaid diagrams drawn without the mapping. Each comes into
line in a change that edits its generator, never in a sweep, as
[Change Scope](../workflow/change-scope.md) holds every convention to.

### The Size and Direction of a Flowchart

A generated mermaid diagram is sized to read in the page without long scrolling: its text is smaller
than mermaid's default, its spacing is tight, no node label is bold, and a flow is drawn left to
right. A diagram that fills several screens loses the reader the shape it was drawn to show, and a
bold weight on every label marks nothing out. The shared mapping and the generator set all four, so
no page tunes a diagram of its own.

### Links, and One Flow to a Flowchart

Every link sits in a markdown link line under the fence, never in a mermaid `click` directive. A
`click` works only where something renders the chart, an agent reading the source cannot follow it,
and `yarn docs:links:check` strips every fence before it checks a link and its anchor, so a `click`
target goes stale unnoticed. A link line is a link everywhere the page is read, and the check holds
it.

One flowchart draws one flow. A flowchart holding several flows lays them out together and tangles
them into the sheet a generated SVG exists to avoid, so a diagram of how several flows connect draws
each flow as one node and links each to the section that draws its steps.

### A Check Holds the Regions Level

A region goes stale the moment its data changes, exactly as a generated SVG does, so the same script
pair holds it: the generator's `docs:<name>` script regenerates every region, and its
`docs:<name>:check` script fails CI when a committed region differs from what the generator renders,
as `yarn docs:diagram:flows` and `yarn docs:diagram:flows:check` do. The check also reports the
claims that would leave a reader stranded:

- **A subject no page claims**: its diagram is drawn nowhere in the pages, and every link to it
  prints as plain text
- **A subject two pages claim**: a link to it has two targets, and the two copies are read as two
  different flows
- **A marker naming a subject the data does not declare**: the region has nothing to draw, which is
  what a rename in the data leaves behind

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

The rule applies to new and changed documents. A hand-drawn mermaid diagram already in a page
converts to plain text in a change that already edits it, never in a sweep, as
[Change Scope](../workflow/change-scope.md) holds every convention to. A generated diagram, such as
the tooling-layers graph `yarn docs:layers` writes, changes in its generator, because an edit to the
page is overwritten on the next run. No checker reads a hand-drawn diagram, so the rule is held by
whoever writes the document and by the Claude review, which raises a design whose shape is told in
prose. The `docs-drawing-diagrams` skill draws a diagram on these terms, or sweeps a whole document
for the passages that describe a shape in prose and puts them to the developer before drawing any.
