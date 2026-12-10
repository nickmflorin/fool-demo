<!-- Generated from .rule-library/documentation/diagrams.md by `yarn rules:build` — edit the library file, never this one. Rule body: aa2045c4b14d -->

# Diagrams

Draw a diagram wherever a reader would otherwise rebuild a shape from prose: three or more things
and how they relate, an order with branches or parallel lanes, or an arrangement in space. The
diagram sits beside the prose that explains it, and a requirement is still stated in words.

## Where to Draw
- **A plan, spec or ADR under `docs/engineering-journal/` whose subject has one of the shapes below draws it, and a phase order, a call sequence, an architecture or a layout described in prose alone is a review finding.**
- **Draw in a reference page under `docs/wiki/reference/`, and in all of `docs/`, wherever a picture says it better, drawing the relationships that change rarely and never an inventory.**
- **Draw in a practices page under `docs/wiki/practices/` the shape a rule prescribes wherever the picture argues it more clearly, and put a large diagram on the wiki page rather than in the library rule.**
- **Draw in the rule library, `CLAUDE.md` and every `SKILL.md` where the diagram states a requirement better than text would, keep it small, and put a large one on the wiki page.**

## Common Situations
- **Draw a diagram for a shape the table does not name, because it names common shapes rather than every shape.**
- **An order of work is drawn in a design document alone, never on a page under `docs/wiki/`**, which carries no plan, per `docs/wiki/practices/documentation/zone-separation.md`.

## The Form
- **A plain-text diagram in a `text` block is the default.**
- **Mermaid is used only where plain text would not stay legible**: a graph with many nodes and crossing edges, or a diagram a script generates.
- **A plain-text diagram keeps to one style**: box-drawing characters or plain ASCII.
- **A plain-text diagram in a `text` block may run past 100 columns where a narrower drawing would be harder to read, within 160 where it can and never past 200.**
- **The 100-column limit still binds prose, code and every other fenced block.**
- **The source lines of a generated mermaid fence are not laid out to a width**: each runs as long as its label makes it.
- **Names match the code**: components, services, files, commands and routes as they are written.
- **Draw one idea to a diagram.**
- **A sentence before the block says what it shows**, and a legend or a note below it names any symbol, marker or arrow direction a reader would otherwise guess.
- **A generated diagram's legend may be one shared legend that each diagram links**, in place of a note under every block.
- **An arrow points the way the call, the dependency or the flow runs.**

## A Generated SVG
- **A generated SVG is used only where a web is too large for a plain-text or mermaid diagram, or where several views are drawn from one data file.**
- **A diagram of how the repository or the product works is generated into the folder under `docs/wiki/reference/` that documents its subject**, never into `docs/assets/` or a plan.
- **A diagram file under `docs/wiki/` is held to the section "Every Wiki Diagram Is Embedded" in `docs/wiki/practices/documentation/zone-separation.md`.**
- **A generated diagram under `docs/wiki/reference/` may draw a part that does not exist, only as a placeholder marked as not built**, and the prose beside it describes what exists.
- **A part that is not built is drawn with a dashed outline, never by opacity or colour alone**, and a mermaid diagram also ends its label with the text marker `(planned)`.
- **Its data sits beside the SVG, in a yaml or json file in the folder the SVG is generated into.**
- **A typed module inside the generator's own folder counts as that data where the data references code a data file cannot express**, as the architecture overview's components reference the sources of the stack versions it formats.
- **Its generator is a module under `tooling/docs/src/diagrams/`, grouped by subject** (one folder per subject, such as `architecture/`), built on the shared layer in `tooling/docs/src/diagram-engine/`: the graph model, the layout, the SVG emitter with the architecture overview's style tokens, the mermaid emitter with its style mapping, the legend and the check.
- **A root `docs:<name>` script regenerates it, and a `docs:<name>:check` script fails CI when the committed file differs from what the generator renders**, as `yarn docs:diagram:overview` and `yarn docs:diagram:overview:check` do.

## A Generated Mermaid Diagram
- **A generated mermaid diagram is used where a diagram small enough to read in the page is drawn from a data file.**
- **It is written into a generated region of the section that documents its subject, and a marker pair on that page claims the subject**: `<!-- generated: <region name> -->` opens the region and `<!-- /generated -->` closes it.
- **Nothing hand-written goes between the markers.**
- **Its data stays in the data file's folder, and the data names no page.**
- **It is drawn from the same style definitions as the generated SVGs**, the diagram engine's theme and the generator's own palettes, kinds and edge styles, through the engine's one mermaid style mapping, and never from a style table of its own.
- **The system map that `yarn docs:diagram:architecture` writes and the tooling-layers graph that `yarn docs:layers` writes are drawn without that mapping.**
- **It is sized to read in the page without long scrolling**: smaller text than mermaid's default, tight spacing, no bold node labels, and a flow drawn left to right, all set by the shared mapping and the generator.
- **Every link sits in a markdown link line under the fence, never in a mermaid `click` directive.**
- **One flowchart draws one flow.**
- **The generator's `docs:<name>` script regenerates every region, and its `docs:<name>:check` script fails CI when a committed region differs from what the generator renders**, as `yarn docs:diagram:flows` and `yarn docs:diagram:flows:check` do.
- **The check reports a subject no page claims, a subject two pages claim, and a marker naming a subject the data does not declare.**

## Applying the Convention
- **A hand-drawn mermaid diagram already in a page converts to plain text only in a change that already edits that diagram, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **A generated diagram, such as the tooling-layers graph `yarn docs:layers` writes, is changed in its generator, never in the page.**

Full rule: .rule-library/documentation/diagrams.md
