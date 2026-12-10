<!-- Generated from .rule-library/documentation/section-structure.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0968cc7e52c6 -->

# Section Structure

A section's headings claim what belongs with what, and its body claims that everything under one
heading is one subject, read as one line of thought. This page holds five rules: the first keeps the
body's claim, the next three the headings', and the last keeps both as the page changes.

## Section Bodies
- **Never scatter disconnected paragraphs in a document.**
- **A change that adds to or edits a section leaves that section compliant, and restructures it where compliance takes that.**
- **Disorder already in the section is never a reason to add to it.**

### A Section's Paragraphs Follow From One Another
- **Within one section or subsection, consecutive paragraphs form one line of thought, each continuing from the one before as prose does.**
- **A paragraph whose subject differs from its neighbors' means a subsection or a list is missing: give each subject its own subsection, or gather parallel items into a list.**
- **New content goes where its subject belongs, never into a paragraph appended beside unrelated ones.**
- **Where the section has no place for it, restructure the section until it does.**

### Paragraph Size
- **A paragraph holds at most five sentences.**
- **A list item holds at most three sentences.**
- **At most three paragraphs run in a row under one heading.**
- **Count each ceiling on the section as the write leaves it, never on the text the write adds.**
- **A section past a ceiling is restructured, never trimmed to fit.**
- **Content is deleted to meet a ceiling only where it would be deleted without one**: it repeats what another page owns, or `docs/wiki/practices/documentation/reference-value.md` gives it no place.

### Parallel Items Are a List, and a Comparison Is a Table
- **Three or more sentences or paragraphs in a row that each say the same kind of thing about a different item become a list.**
- **Two or more items described by the same attributes become a table, one row per item and one column per attribute**, per `docs/wiki/practices/documentation/prose-style.md`.
- **Steps that run in order become a numbered list.**
- **A single fact, and the reason something is so, stay prose.**

### A Set Is Described, Listed, Then Sectioned
- **The section opens with what the set shares**: what the members are and what all of them have in common, said once
- **A sentence then says which members exist, followed by a numbered list**: its items take the form `**Member**: a one-line description`, which is also the overview a group heading opens with
- **One subsection per member follows**: each one level below the section, all of them peers, in the list's order, each holding everything specific to its member and nothing about another
- **Adding a member adds a list item and a subsection, never a paragraph beside the others.**

### A Table or List Belongs to the Paragraph That Introduces It
- **A table or a list sits directly after the paragraph that introduces it, inside the subsection whose subject it is.**
- **A table or a list never trails loose after a paragraph about something else, and is never left without an introducing paragraph.**

### A Boundary Section States Its Boundary in Sentences
- **`What Belongs Here` is a sentence**: the page or the module is its subject, and its verb makes a claim about what the page decides, sets or holds, never a noun phrase standing for the subject.
- **`What Does Not` lists its neighbors under a sentence**: a list or a table names each neighboring subject and the page that covers it, and a sentence introduces it, never a run of `which is` clauses.

## Sections Group What Belongs Together
- **Organize sections by what their content is about, never by a split invented for the document (mechanics against culture, basic against advanced, what a tool checks against what it does not).**
- **Where several sections at one level share a subject and nothing else at that level shares it, they become subsections of one section named for that subject.**
- **A page about a family or a module never sections off its first member at the page's top level.**
- **The test is whether a reader scanning the table of contents can tell which sections belong to one another.**

## A Heading Names Its Subject
- **A heading never refers to something named outside it.**
- **A heading that has subheadings names the subject they divide, as a noun phrase.**
- **A requirement, a stance or a condition is never the name of a heading that has subheadings.**
- **A heading whose name another rule fixes keeps that name**, as `docs/wiki/practices/documentation/index-pages.md` fixes `## Content`.

## A Subsection Nests Under What It Branches From
- **A heading is a subsection of another heading when its content is a branch, a case or a consequence of that other heading's content, and a sibling only when the two are peers.**
- **Adjacency in the order a reader meets them is not the test.**
- **Ask what a heading is about rather than when a reader reaches it: a failure mode belongs under the step that produces it, an option under the thing it configures, and a consequence under the decision that causes it.**
- **Every subheading is a part, a kind, a case, a step or a consequence of the subject its parent names.**
- **A subheading that fails that sentence becomes a sibling of its parent, or moves to the page whose subject it is.**
- **The text between a heading and its first subheading says what the section's subject is.**

## A Change Reshapes the Page Around It
- **Every addition, edit or removal is judged against the whole page, never only against the paragraph it lands in.**
- **Before writing it, read the page's structure (its headings, its lists, and what each section is about), decide what the change does to that structure, and make those edits in the same change.**
- **Inserting the new text at the nearest place it fits is the move this rule replaces.**
- **List the page's headings before writing.**
- **Name the heading whose subject the fact is a part, a kind, a case, a step or a consequence of.**
- **Put the fact beside its siblings under that heading**: a row in the table or an item in the list that holds facts of its kind, a sentence in the paragraph on the same subject, or a subsection of its own where it is a new branch.
- **Where no heading's subject holds the fact, add a heading for its subject at the level of its peers.**
- **Never append a paragraph or a list item to the end of a section unless the item before it is its sibling.**
- **Count the section again once the fact is in**: the ceilings of _Paragraph Size_, three parallel items, and the sentence each subheading owes its parent.
- **Split a section that now covers two subjects, and give each subject a heading of its own.**
- **Gather parallel items that now run as paragraphs into a list where `docs/wiki/practices/documentation/prose-style.md`'s threshold calls for one, or into a set described, listed, then sectioned, per the section above.**
- **Nest a section that now holds a branch or a case of another under the heading it branches from.**
- **Where a removal left something too thin to stand, fold a section that is down to a sentence into the one it belongs with, turn a list down to one item back into prose, and delete a heading with nothing left under it.**
- **Rename a heading where the change widened or narrowed its subject, so that it still names what sits under it.**
- **A removal is held to the same questions as an addition.**

## Applying the Convention
- **A rule under `.rule-library/` is held to every rule on this page but _A Set Is Described, Listed, Then Sectioned_**, since `docs/wiki/practices/documentation/rule-library-voice.md` states a set's requirements as list items and table rows.
- **The body rules and _A Change Reshapes the Page Around It_ have no exception.**
- **Every write that adds to, edits or removes from a section leaves that section in their shape, whatever shape it was in before, and reshapes the sections its effect reaches (a neighbor it now duplicates, a list it lengthened or emptied), never an unrelated section elsewhere on the page.**
- **A change that adds a member to a set reaches that section's structure, so it restructures the section into the described, listed and sectioned shape rather than appending the new member's paragraph.**
- **In a document closed to additions, a heading a restructure introduces is put to the developer, per `docs/wiki/practices/documentation/closed-content.md`.**
- **The heading rules govern new documents and deliberate restructures.**
- **A change that adds a heading, or adds to a section whose heading has subheadings, reaches that heading's structure**, so it holds that heading and its subheadings to the heading rules.
- **That narrowing never licenses adding to the scatter in a section the change does touch.**
- **Moving a heading breaks every cross-reference into it, so the change that moves one is the change that fixes those.**

Full rule: .rule-library/documentation/section-structure.md
