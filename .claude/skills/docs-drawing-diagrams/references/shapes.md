# How Each Shape Is Drawn

Each section names a situation the diagrams rule lists, what its diagram has to show, and a template
to draw from. The templates use invented names; a real diagram uses the names the code or the
document uses.

## Order of Work

Show which phase, issue or task blocks which, what runs in parallel, and what waits. Number the
items in the order they can start, join parallel lanes where they converge, and say in a note what
the picture means for scheduling.

```text
 1 schema ──▶ 2 api routes ──┐
      │                      ├──▶ 5 release
      └────▶ 3 seed data ────┤
                             │
 4 docs ─────────────────────┘

 2 and 3 run in parallel once 1 lands, 4 can start at any time, and 5 waits on 2, 3 and 4.
```

## Architecture

Show the components as boxes, each named as the code names it, with what it is in a second line
where the name does not say. Label every connection with what crosses it.

```text
 ┌──────────────────────┐   HTTPS, GraphQL   ┌──────────────────────┐
 │ web app              │ ─────────────────▶ │ api                  │
 │ React Router, SSR    │                    │ NestJS               │
 └──────────────────────┘                    └──────────┬───────────┘
                                                        │ SQL
                                                        ▼
                                             ┌──────────────────────┐
                                             │ Postgres             │
                                             └──────────────────────┘
```

## Codebase Dependencies

Show which workspace, package or module depends on which, with each arrow pointing from the
dependent to what it depends on. Lay the layers out top to bottom, so every arrow runs downward and
an upward arrow is a dependency the layering forbids. A folder layout with no dependencies is a
tree, under the code-examples rule, instead.

```text
 apps:       kitchen    console
                 │           │
                 └─────┬─────┘
                       ▼
 ui:               @ui/base
                       │
                       ▼
 packages:        @larder/lib

 Every arrow runs downward: an app may depend on ui and packages, ui on packages, never back up.
```

## Runtime Interactions

Draw a sequence: one column per party, named across the top, and one row per call in the order the
calls happen, numbered, with the route or message at the end of the row. A reply is a reverse arrow
on the row below its call.

```text
   browser        api          worker
      │            │             │
      │───────────▶│             │  1. POST /exports
      │◀───────────│             │     202, the export id
      │            │────────────▶│  2. enqueue the export job
      │───────────▶│             │  3. GET /exports/<id>, polled
      │◀───────────│             │     200 once the job is done
```

## Flows and Decisions

Draw the steps in the order they run, with a decision as a labelled fork and each branch's label on
its arrow. A loop returns to the step it repeats.

```text
 request ──▶ authenticate ──▶ valid session? ──yes──▶ load the page
                                    │
                                    no
                                    ▼
                              redirect to sign-in ──▶ sign in ──▶ request
```

## UI Layout

Draw the page or the component as nested boxes: what sits beside, above and inside what, each region
named as its component, with a size or a sizing rule where one decides the layout and a note for
what scrolls. Mark controls as `[label]`. Plain ASCII suits a wireframe, since a layout is edited
often.

```text
+--------------------------------------------------------------+
| AppHeader                                                    |
+------------------+-------------------------------------------+
| NavRail          | OrderDetail                               |
| 240px, fixed     | +---------------------------------------+ |
|                  | | OrderSummary          [Refund] [...]  | |
|                  | +---------------------------------------+ |
|                  | | LineItems, scrolls on its own         | |
|                  | |                                       | |
|                  | +---------------------------------------+ |
+------------------+-------------------------------------------+
 <---- 240px ----> <------------------- 1fr ------------------->
```

## Responsive Layout

Draw one layout per breakpoint, each headed by the width it applies from, and say in a note what
moved, collapsed or hid between them, so a reader compares two pictures rather than two paragraphs.

```text
From 1024px: the rail sits beside the detail.
+------------------+-------------------------------------------+
| NavRail          | OrderDetail                               |
+------------------+-------------------------------------------+

Below 1024px: the rail collapses into a menu behind [=] in the header.
+-------------------------------+
| [=] AppHeader                 |
+-------------------------------+
| OrderDetail                   |
+-------------------------------+
```

## Data and Storage

Show each store and what it holds, with who writes and who reads each part. A store laid out as
folders or keys is drawn as a tree with a `#` note per entry; stores that pass data between
processes are drawn as boxes with labelled arrows, as for an architecture.

```text
exports bucket
├── requests/<id>.json          # written by the api, read by the worker
└── files/<id>.csv              # written by the worker, read by the api on download
```

## States and Transitions

Name every state once and label every arrow with the event that moves it, including the arrows prose
drops, such as a retry or a cancellation. Say which states end the machine.

```text
 queued ──start──▶ running ──finish──▶ succeeded
    ▲                 │
    │                 ├──error──▶ failed ──retry──┐
    │                 │                           │
    │                 └──cancel──▶ cancelled      │
    └─────────────────────────────────────────────┘

 succeeded and cancelled end the machine; failed returns to queued on a retry.
```

## Before and After

Draw the shape before the change and after it, the same kind of diagram twice, and mark what moved.
For files, an annotated tree with `+` for added, `-` for removed and `~` for changed serves.

```text
Before: one module serves both runtimes.
lib/session/
└── index.ts                    # browser and server code together

After: each runtime has its own module.
lib/session/
├── index.ts          ~         # browser code only
└── session.server.ts +         # the server half, kept out of the client bundle
```
