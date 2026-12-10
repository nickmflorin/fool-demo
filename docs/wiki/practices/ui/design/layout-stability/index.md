# Layout Stability

Nothing that arrives, changes or turns out empty moves what is already on screen: regions that load
or swap sit in containers that hold their space, a refetch keeps the content it reloads, sizes are
declared before anything measures them, and an element with nothing to show is never drawn.

## Sections

1. [Stable Region Containers](./stable-region-containers.md): A region whose content is unknown at
   first paint, or swaps between states, sits inside a container that keeps the layout steady
   whatever fills it, and a boundary suspends only on what its own subtree renders from; whether a
   region needs a container is a design judgment
2. [Refetch Continuity](./refetch-continuity.md): Content already on screen stays there while it
   refetches and shows that it is reloading; dropping back to a skeleton on revalidation is
   disallowed
3. [Content-Sized Regions](./content-sized-regions.md): A list or table page does not grow with its
   rows, and two regions that size to their content never share one axis
4. [Declared Media Dimensions](./declared-media-dimensions.md): Every image, video and embed
   declares its dimensions before it loads, and fonts used above the fold are preloaded
5. [Empty Element Wrappers](./empty-element-wrappers.md): An element with nothing to show is never
   rendered: a wrapper renders only where its content does, unless it shows content of its own, so
   no empty box takes a gap, a padding or a place in the layout
6. [Collection Seed Data](./collection-seed-data.md): Seed and fixture data for anything that
   renders a collection covers 0, 1, 5, 50 and 500 records

## Content

The cost of an unstable layout is paid by the reader. Content that appears late, changes size or
leaves an empty box behind pushes everything beside it, and the push lands at the moment attention
has settled on something. Every page in this module reduces to one instruction: decide the space
before the thing that fills it arrives, and draw nothing where nothing will arrive.

The pages divide on the construct each governs: the container around a region that loads or swaps,
the content kept on screen while it refetches, the sizing of regions on an axis, the dimensions of
media and type, the element drawn around content that may render nothing, and the data that exposes
all of it. Each is written to stand alone.

### What Belongs Here

This module holds the design patterns that keep a layout from shifting: reserving space, keeping
content through a refetch, sizing regions, declaring dimensions, and leaving out what has nothing to
show.

### What Does Not

Three neighboring subjects have pages of their own:

| Not this                                                 | It goes here instead                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------- |
| How a route renders its containers with its loader data  | [Route Containers](../../../code-quality/react-router/route-containers.md)      |
| Whether a condition is written as a ternary or with `&&` | [Conditional Rendering](../../../code-quality/react/conditional-rendering.md)   |
| Which check decides whether a node renders               | [Renderable Node Checks](../../../code-quality/react/renderable-node-checks.md) |
