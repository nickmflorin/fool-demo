# Engineering Journal

Dated, point-in-time engineering artifacts. An entry captures what was true, decided, or intended at
a particular moment, and is finished the moment it is written.

## Sections

1. [adr/](./adr/README.md): Architecture Decision Records, in standard ADR shape with a status line
2. [plans/](./plans/index.md): Implementation plans, the execution half of a design, linked to the
   spec they carry out
3. [specs/](./specs/index.md): Design specs, the design half, linked to the plan that carries them
   out
4. [spikes/](./spikes/index.md): Dated exploratory investigations whose findings informed later
   decisions but which are not living documents

## Content

An entry is **never revised to match a changed reality**, which is the whole difference between this
zone and the wiki. When the world moves on, the entry stays as written and a newer one supersedes
it. Its value is precisely that it preserves the reasoning available at the time, including the
parts that turned out to be wrong.

Three edits are permitted once an entry is written, and no other:

- **A correction**, to any entry: it fixes what was already wrong on the day the entry was written,
  such as a review finding the merge outran, an instruction that would fail as written or a
  misstated fact, and it lands before anyone has acted on the entry. Once someone has acted on it,
  the entry stays as written, errors included, and a newer entry supersedes it instead.
- **A progress update**, to a plan only: its checklist and task boxes with their dated sub-items,
  and its status lines (a phase's status, and a Today statement that landed work made false) are
  kept current as work lands.
- **An amendment**, to a plan only: it records a decision the developer made that changes what the
  plan intends for work not yet landed. The affected pages are rewritten to show the current design,
  and the plan's amendment log gains one dated line naming what changed and which pages. Landed work
  is never rewritten.

A spec, an ADR and a spike are never amended: each is corrected before use, and superseded by a new
entry after that. Nothing brings an entry in line with something that happened afterwards, such as
work that drifted from its plan or code that diverged from its spec.

A new entry in `adr/`, `plans/`, `specs/` or `spikes/` is named for its subject and dated by the day
it was written, as `<subject>-<Mon><DD><YYYY>`, with `.md` for a file entry. An entry named before
that convention keeps its name.

This zone is engineering only, as its name says. A dated artifact about something other than
building the software is not a journal entry, however precisely it fits the shape.

### What Belongs Here

Anything whose filename carries a date or, for an entry named before the dated convention, an epoch,
whose subject is the building of this software, and whose content is finished when it is written
apart from the edits this page permits: architecture decisions, implementation plans, design specs,
and exploratory investigations.

### What Does Not

| Not this                                    | It goes here instead      |
| ------------------------------------------- | ------------------------- |
| A page you would edit when the code changes | [wiki/](../wiki/index.md) |
| A versioned procedure a human performs      | `docs/protocols/`         |
| Design system source or a diagram           | `docs/assets/`            |
| Non-engineering material, however dated     | `docs/business/`          |

The near-miss worth naming: a dated investigation belongs in [spikes/](./spikes/index.md), never the
wiki, even when its findings are still true. If you find yourself wanting to update an entry so it
stays accurate, you have written a wiki page in the wrong zone.
