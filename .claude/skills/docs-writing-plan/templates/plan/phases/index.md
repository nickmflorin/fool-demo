# Phases

<!-- One or two sentences: how many phases there are and which pull requests carry them. -->

## Sections

1. [Phase 1: First Phase](./01-first-phase.md): <!-- what the phase delivers -->

## Content

Each phase page opens with what exists before the phase and closes with the list of results that
finishes it. The [phase table](#phase-table) is the one place each phase's status is recorded.

### What Belongs Here

A phase page states what exists before the phase, what the phase changes and why, the files it
touches and the results that finish it.

### What Does Not

The following subjects have pages of their own:

- **The goal, the baseline and the design of the whole plan**: [the plan's index](../index.md)

<!-- Add an entry for each optional part the phases defer to, such as the decisions page or the
     roadmap. -->

## Order

The diagram shows which phase blocks which. Each arrow points at the phase that waits, each node
names the phase's issue, or `not filed` where none exists yet, and the phases a column holds can be
built in parallel:

```text
1 first phase (not filed)
```

## Phase Table

The table lists each phase with its issue, what it delivers, what it waits on and its status, which
is `Not started`, `In progress` or `Done`:

| Phase                    | Issue     | What lands      | Depends on | Status      |
| ------------------------ | --------- | --------------- | ---------- | ----------- |
| [1](./01-first-phase.md) | not filed | <!-- Result --> | Nothing    | Not started |
