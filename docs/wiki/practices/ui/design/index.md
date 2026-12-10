# Design

The design patterns and UX decisions that hold across the shared interface, whichever component
draws them.

## Sections

1. [Failed Regions](./failed-regions.md): A failure replaces only the regions it stops; a region
   that can render does, and a failure that empties several regions is shown once above them, never
   beside a blank
2. [Layout Stability](./layout-stability/index.md): Nothing that arrives, changes or turns out empty
   moves what is already on screen; regions that load or swap sit in containers that hold their
   space, sizes are declared before anything measures them, and an element with nothing to show is
   never drawn
3. [URL-Resolvable State](./url-state.md): State the first render depends on is resolvable before
   that render, from the URL or a cookie, never component memory; tabs are routes, a refetch dims
   rather than flashes, and web storage holds only what the first render ignores

## Structure

The pages at this level are organized by design pattern, one page per pattern or UX decision that no
single component owns. Child modules at this level are `[design-pattern]/`, one per pattern whose
decisions fill several pages, and a pattern that one page can hold is a page here, not a module. A
rule about how one component is used is a page in [components/](../components/index.md), never a
page here.

## Content

The pages in this module are UI and UX design patterns and interface architecture: decisions about
what the reader sees and how the interface behaves, rather than conventions for how code is written.
A pattern here is often carried out in component code, and still belongs here, because what it
decides is the design.

### What Belongs Here

This module holds the design patterns and UX decisions that hold across the interface, such as what
a page shows when part of it fails or when an element with nothing to show is drawn at all, and the
architectural decisions about the interface that no one component owns.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                              | It goes here instead                                                    |
| ----------------------------------------------------- | ----------------------------------------------------------------------- |
| How one component is filed, named, shared or composed | [components/](../components/index.md)                                   |
| How a route builds and exports its error boundary     | [Error Boundaries](../../code-quality/react-router/error-boundaries.md) |
