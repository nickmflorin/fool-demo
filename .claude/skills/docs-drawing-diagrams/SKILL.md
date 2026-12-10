---
name: docs-drawing-diagrams
description:
  Draw a diagram for a markdown document, or sweep a document for the passages that describe a shape
  in prose and draw them, on the terms of the documentation diagrams rule. Use when the developer
  says "draw a diagram", "diagram this", "add a diagram", "visualize this", "draw the layout", "draw
  the call sequence", "show the phase order", "where should this doc have diagrams", or invokes
  /docs-drawing-diagrams. It draws a plain-text diagram in a `text` block by default and mermaid
  only where plain text would not stay legible. It never changes what a document says, and it never
  edits a generated diagram, whose source is its generator.
argument-hint: '[<file or section>] [sweep]'
---

# Draw Diagrams

This skill draws the diagrams `docs/wiki/practices/documentation/diagrams.md` calls for: it names
the shape a passage describes, draws it in the form that rule sets, and places it beside the prose
it illustrates. In a sweep it finds the passages of a document that describe a shape in prose, and
draws the ones the developer picks. It never rewrites what a passage says, and it never edits a
diagram a script generates.

Read `.rule-library/documentation/diagrams.md` in full before the first diagram, and
`references/shapes.md` beside this file for how each shape is drawn.

## 1. Settle the Mode and the Target

| Mode  | Asked as                                          | Does                                                   |
| ----- | ------------------------------------------------- | ------------------------------------------------------ |
| Draw  | "diagram this", a section or a subject named      | Draws one diagram for the passage named                |
| Sweep | "where should this doc have diagrams", or `sweep` | Lists every candidate passage, then draws those chosen |

Read the whole document before drawing, since a diagram has to agree with every passage that
describes the same shape.

## 2. In a Sweep, List the Candidates First

A candidate is a passage a reader would otherwise rebuild a shape from: three or more things and how
they relate, an order with branches or parallel lanes, or an arrangement in space. For each, list:

- **Where it is**: the heading and the opening words of the passage
- **The shape**: one of the situations in `references/shapes.md`, or a short name for one it does
  not list
- **What the diagram would show**: one line

Put the list to the developer, one item to a row with a recommendation to draw or leave each, and
draw only the ones they choose. A passage already drawn is a candidate only where its diagram is
hand-drawn mermaid that plain text would carry, or where it no longer matches the prose. A generated
mermaid region is never a candidate.

## 3. Name the Shape

Match the passage to its situation in `references/shapes.md`, which gives each one's drawing
conventions. A passage holding two shapes, such as a call order and the data each call writes, gets
two diagrams, one idea to each.

## 4. Read What the Diagram Will Name

Every label is the name the code or the document uses: the component, the service, the file, the
command, the route, the phase. Read the code or the document for each one rather than paraphrasing
it. A design document names what does not exist yet, and its own names are the source for those.

## 5. Pick the Form

- **Plain text in a `text` block**, unless one of the two cases below holds.
- **Mermaid**, fenced as `mermaid`, where a hand layout would tangle: many nodes with crossing
  edges.
- **A generated diagram is left to its generator.** Report the change it needs instead of editing
  the page.

In plain text, use box-drawing characters or plain ASCII, one style to a diagram, matching any
diagram already on the page.

## 6. Draw It

Draw from the shape's template in `references/shapes.md`, then:

- **Lay it out as wide as it reads best**: past 100 columns where a narrower drawing would be harder
  to read, within 160 where it can, and never past 200. The text around it stays within 100.
- **Keep every column aligned.** Use no tab, no emoji and no wide character, so each character is
  one column, and read the block back to confirm every line and arrow meets the box it points to.
- **Write a sentence before the block** saying what it shows, and a legend or note below it for any
  symbol, marker or arrow direction a reader would guess.
- **Point each arrow the way the call, the dependency or the flow runs.**

## 7. Place It

- **Beside the prose it illustrates**, directly after the sentence that introduces it. The prose
  stays: a requirement is still stated in words.
- **In a library rule**, keep the diagram small, and put a large one on the rule's wiki page. A
  diagram added to a rule changes its body, so carry the change to both faces through the
  `ai-modifying-rule-skill` skill.
- **An existing hand-drawn mermaid diagram in a passage this change edits** is converted to plain
  text when it can be drawn legibly, per the rule's _Applying the Convention_. A generated mermaid
  region is never converted.

## 8. Check Once

Invoking this skill is the request for these checks, run once after the last diagram:

```bash
yarn exec prettier-write <changed pages>
yarn exec cspell lint --no-progress <changed pages>
yarn docs:links:check
```

Run `yarn rules:build` and `yarn rules:check` as well where a library rule changed. Report each
diagram drawn, the passage it sits beside, and in a sweep the candidates the developer chose to
leave.
