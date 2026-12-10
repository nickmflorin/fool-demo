# Documentation

<!-- illustrative-paths: docs/wiki/reference/usage-guides -->

This module holds the conventions that govern how documentation itself is written. They cover the
shape a page takes, the sentences it is written in, and how a page refers to another one.

## Sections

1. [Code Examples](./code-examples.md): Every code concept gets a tagged, realistic fenced block,
   with the correct and disallowed forms shown side by side, written for the page rather than cited
   from the tree
2. [Complete Sentences](./complete-sentences.md): Every sentence names a subject and a finite verb;
   the verbless label, the orphaned participle, the appositive dump and the dangling continuation
   are fragments and are rewritten
3. [Content Closed to Additions](./closed-content.md): A marked document admits a correction and
   holds a new section or page; the marker names what fixes the content, and a hook puts the write
   to the developer for approval
4. [Cross-References in Mirrored Pages](./mirrored-cross-references.md): References out of a
   mirrored body are repo-root paths, not relative links, and a rule cites a reference page without
   ever depending on one
5. [Design Documents](./design-documents/index.md): What a plan, a specification or a decision
   record under `docs/engineering-journal/` is named and carries, and what it leaves to the rest of
   the repository
6. [Diagrams](./diagrams.md): Draw a diagram wherever a reader would otherwise rebuild a shape from
   prose, in a plain-text block unless only mermaid stays legible
7. [Document Placement](./document-placement.md): The top-level zones under `docs/` are a closed
   set; place a document by what makes it go out of date, never by adding a folder
8. [Durable Statements](./durable-statements.md): A wiki page, a rule, a comment or a JSDoc block
   states a fact only as specifically as its purpose needs; a count, a list or a figure nothing
   generates or checks is generalized unless it is the point
9. [Forward References](./forward-references.md): Cite tooling that does not exist yet with a
   greppable `forward-ref` marker; never delete the reference, never assert unverified enforcement
10. [Index Page Structure](./index-pages.md): Every `index.md` follows one shape: title,
    description, a numbered `## Sections` table of contents, a `## Structure` section naming the
    child-module axis where there are child modules, then `## Content` carrying the explanation and
    the boundary statements
11. [Prose Style](./prose-style.md): Active voice, precise claims, no AI-generated tells,
    descriptive structure, real placeholders and exact units, with the declined upstream calls
    recorded
12. [Reference Scope](./reference-scope.md): Net-new documentation in a held reference directory is
    written only on request; a change there nobody asked to document corrects existing pages and
    adds nothing
13. [Reference Value](./reference-value.md): Reference documentation is written only where what it
    buys outweighs what keeping it true costs; detail about one construct belongs on that construct
14. [Rule Library Voice](./rule-library-voice.md): A library rule states its requirements as list
    items and table rows, keeps its scope, exceptions and example pairs, leaves the argument to its
    wiki page, and still writes complete sentences
15. [Section Structure](./section-structure.md): A section's body is one line of thought within
    fixed ceilings, parallel items are a list and a comparison a table, and a set is described,
    listed, then given a subsection per member; sections group related content, a heading with
    subheadings names the subject they divide, a subsection is a part of what its parent names, and
    every fact a change adds is placed under the heading it is a part of, beside its siblings
16. [Transitional Content](./transitional-content.md): The wiki, the rule library and `CLAUDE.md`
    describe the present; the one sanctioned way to describe any other state is a transitional
    region naming its refresh event, a checked expiry and what it becomes, beside a reference page's
    `(planned)` mark
17. [Usage Guides](./usage-guides.md): A usage guide under `docs/wiki/reference/usage-guides/`
    targets one development tool, workflow or process, says what it is and how a developer works
    with it, and links the reference page for every detail
18. [Workspace Documentation](./workspace-documentation.md): A workspace of any kind keeps its
    reference, practices and rules in modules under its folder group, and its root README only
    points at the reference module
19. [Zone Separation](./zone-separation.md): Nothing outside the engineering journal references
    anything in it; a reference page carries no plan and marks unbuilt content `(planned)`, and
    every diagram under the wiki is embedded in the page documenting its area

## Structure

Child modules at this level are `[document-kind]/`, one per kind of document whose content a
convention decides, such as the design documents under `docs/engineering-journal/`. A convention
about the shape, wording or placement of any page is a page in this module, never a child module.

## Content

Documentation conventions are prescriptive in the same way code conventions are, and they mirror
into the rule trees for the same reason: an agent writing a page should produce the same shape a
person would.

### What Belongs Here

This module holds the rules about how documentation is structured, shaped and worded, and when a
page gains new material at all.

### What Does Not

Three neighboring subjects are covered elsewhere:

| Not this                                  | It goes here instead                   |
| ----------------------------------------- | -------------------------------------- |
| What a particular document says           | That document                          |
| The taxonomy placing documents into zones | [docs/index.md](../../../index.md)     |
| How a system currently works              | [reference/](../../reference/index.md) |
