<!-- Rule-sync: d46982e6bf77 -->

# Transitional Content

The wiki, the rule library and every `CLAUDE.md` describe the repository as it stands now. Where one
of them describes another state (a location something is leaving, a target it has not reached, a
mapping between the two), it does so in a transitional region: a fenced block naming the event that
refreshes it, the condition that ends it, and what it becomes when that condition arrives. Beside
the region, a reference page may mark a part that is not yet built as `(planned)`.

## Content

`docs/index.md` sorts every document by what makes it go out of date, and the wiki's answer is that
it never does: when reality changes, the page is edited, and a stale page is a defect. The rule
trees and `CLAUDE.md` inherit the same contract, because an agent reads them as a description of the
code in front of it.

That contract meets a hard case whenever the repository is partway through a change it cannot make
in one commit. A migration that moves workspaces into new folders one at a time is one: until the
last one moves, the most useful thing the wiki can tell a reader is which workspaces are still in
their old locations and where each is headed. Every clause of that answer is non-current: the old
location is on its way to being history, and the target is a future state. A page written without a
way to mark it is either wrong now or wrong later.

A transitional region makes that content legitimate by making its expiry explicit and checked. The
region says what keeps it correct while the transition runs, what finishes the transition, and what
the block turns into then, and a check fails the build the moment the transition finishes with the
region still standing.

### What Belongs Here

This page governs what counts as non-current content, what may and may not go inside a region, the
region's format, and how refresh and expiry are enforced.

### What Does Not

Four neighboring subjects are covered elsewhere:

- **How a rule cites tooling that has not landed**: [Forward References](./forward-references.md)
- **What a dated decision or plan looks like**: [Design Documents](./design-documents/index.md)
- **How a reference page marks a part not yet built**: [Zone Separation](./zone-separation.md)
- **Where a document belongs in the first place**: [Document Placement](./document-placement.md)

## The Present Tense Is the Default, and the Exceptions Are Two

Every wiki page, library rule and `CLAUDE.md` states what is true at the commit containing it. There
are exactly two ways to write anything else in text, a transitional region and a `(planned)` mark on
a page under `docs/wiki/reference/` carrying no date, phase or order, and keeping that set closed is
the point. A wiki with open-ended ways to hedge (a "currently", a "for now", a footnote promising a
later update, a page marked temporary) has no way to find its hedges again, and each one becomes
history the day the thing it hedged changes, without anyone noticing. A fenced form with required
fields and a fixed mark are both greppable, and neither is left behind by accident.

Content is non-current when it presents as fact a state the repository is not in:

- **A former state**: where something used to live, what it used to be called, what it replaced
- **A target not yet reached**: where something is headed, what it will be once work lands
- **A mapping between the two**: a table or tree pairing current and target values, or a status
  measuring the distance between them
- **A pending count or list**: what is still pending, stated as a fact about the repository
- **A real path, name or value cited as an example**: a path, name or value used to illustrate a
  state that will change

A value belongs in the last kind beside a path and a name, because it goes stale the same way and
less visibly. A timeout, a limit or a default quoted to illustrate a state the repository is leaving
reads exactly like a current one the day after it changes, and where a `packages/…` or `docs/…` path
that moved fails `yarn docs:paths:check`, a changed value fails nothing. The condition in this
example is invented for it; a real region names a registered one, as [The Region](#the-region)
requires:

```text
Disallowed: a real value cited outside a region, so nothing marks it as a state that will change.
  The capture service still waits 30s for an upload, where every other service waits 60s.

Correct: the same value inside a region, whose refresh keeps it true and whose expiry removes it.
  <!-- transitional: upload-timeout-migration
       refresh: a service named in this region changes its upload timeout
       expires: every service waits the target upload timeout
       then: replace the region with "Every service waits 60s for an upload." -->

  > **Transitional.** This describes the upload-timeout migration in progress.

  The capture service still waits 30s for an upload, where every other service waits 60s.

  <!-- /transitional -->
```

### A Mark for a Part Not Yet Built

A drawing has one allowance of its own. A generated diagram may show a part that does not exist, as
a placeholder marked as not built, as [Diagrams](./diagrams.md#where-the-output-lives) sets out. The
marking is part of the drawing, so no reader takes the part for current.

A reference page has one mark of the same kind in text: a part not yet built is marked `(planned)`,
with no date, phase or order, as [Zone Separation](./zone-separation.md) sets out. The mark says
only that the part does not exist yet, so it states the present, and nothing about the plan behind
it reaches the page.

## What Never Goes in a Region

A region is for a transition in progress, and three neighboring kinds of content resemble one
without being one:

- **Finished history.** A completed change is described by its commit, its pull request and the
  journal. The wiki describes where the change left things, and a region whose transition has
  finished has expired: it collapses into present-tense content, and it does not become an archive.
- **A plan.** Work with no transition underway is intent, and intent belongs in
  `docs/engineering-journal/plans/`, where a document is dated and finished when written. A wiki
  page never links or names that document, as [Zone Separation](./zone-separation.md) holds.
- **Tooling that has not landed.** A rule citing a check that does not exist yet carries a
  [forward reference](./forward-references.md). That is not a further exception: the marker's
  required sentence states the present honestly (nothing enforces this today), so the content is
  current, and only the pointer waits for the future.

## The Region

A region fences the smallest block that carries the transitional content:

```markdown
<!-- transitional: workspace-migration
     refresh: a workspace named in this region moves or is renamed
     expires: every yarn workspace sits at its target path under its target name
     then: replace the excerpt with the final layout and delete this section's status prose -->

> **Transitional.** This describes the folder-group migration in progress, and is updated as each
> workspace moves.

...the transitional content...

<!-- /transitional -->
```

Each part does one job, and none is optional:

1. **The condition name** is a key in
   `tooling/docs/src/wiki/validation/transitional-regions/conditions.mts`, where a function decides
   whether the transition has finished. A region may not name a condition nothing evaluates, because
   an expiry nobody checks is the hedge the rule exists to eliminate. The check lands in the same
   change as the first region that needs it. The build already fails a region whose condition is
   unregistered, so the gap left is a key registered with its real check deferred to later work,
   which is that hedge for as long as the work waits. A check landed ahead of any region decides a
   condition nothing names, with no region beside it to show a reviewer what it has to decide.
2. **`refresh:`** names the event that makes the content wrong while the transition runs, such as a
   workspace moving or a column being renamed. The region is edited in the change that causes it.
3. **`expires:`** states, in words, what is true once the transition is over.
4. **`then:`** says exactly what the region becomes. Where the region collapses into a smaller
   present-tense block rather than disappearing, the action names that block, or the person carrying
   it out has to reconstruct the intent.
5. **The visible notice** tells a reader of the rendered page that the block is temporary, since the
   comment above it never renders.
6. **The closing marker** bounds the region, and a region never nests inside another.

A region never licenses the prose around it. A paragraph outside the fence that says "headed for" is
a defect even when the region above it says the same, because that paragraph will not be found when
the region collapses.

## A Region May Cite the Tree

[Code Examples](./code-examples.md#written-for-the-page-never-cited-from-the-tree) states the
exception that lets a region name a real path, name or value that is part of its transition.

## Expiry Fails the Build

`yarn docs:transitional:check` reads every region in `docs/wiki/`, the rule library, its generated
mirror and every tracked `CLAUDE.md`, and CI's `static` job runs it. It fails on a malformed region
(a missing field, a missing notice, a nested or unclosed region, a stray closing marker), on a
region naming an unregistered condition, and on a region whose condition has arrived, printing the
region's `then:` action. A marker inside a fenced code block is an example of the format, and the
check does not read it.

The expiry failure is the one the rule is built on. The change that completes a transition cannot
merge while a region describing that transition still stands, so the collapse happens in that change
rather than whenever someone next reads the page. A region generated into a page collapses by
changing its generator, and the check reads the generated output like any other page.

Refresh is enforced in one case and not in general. `yarn docs:paths:check` fails on a `packages/…`
or `docs/…` path that no longer exists, so a region still citing a location a workspace has left
fails there. Every other refresh is the author's to make in the change that triggers it.

## Where a Transitional Region Does Not Reach

The engineering journal and the protocols describe a moment by design and carry no regions. Source
comments and JSDoc have no transitional form at all:
[Comments](../code-quality/style/commenting/comments.md) and, for a JSDoc block,
[What a Block Says](../code-quality/style/commenting/jsdoc/content.md) ban content that goes stale
without a code change, and a comment or a block describing a migration in progress is exactly that.
