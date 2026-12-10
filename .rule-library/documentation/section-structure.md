---
description:
  'A section body is one line of thought with no scattered paragraphs, a paragraph holds at most
  five sentences and a run at most three paragraphs, parallel items are a list and a comparison a
  table, and a set is described, listed, then given a subsection per member; sections group related
  content, a heading with subheadings names the subject they divide, a subsection is a part of what
  its parent names, and every fact a change adds is placed under the heading it is a part of, beside
  its siblings, never appended'
paths:
  - 'AGENTS.md'
  - 'CONTRIBUTING.md'
  - 'README.md'
  - '.claude/agents/**/*.md'
  - '.claude/skills/**/*.md'
  - '.rule-library/**/*.md'
  - '<folder-group>/**/*.md'
  - 'docs/**/*.md'
select:
  acts: ['design-document']
  anticipates: ['deploy/**/*.md', 'docker/**/*.md']
enforcement:
  - type: 'tool'
    by: ['docs:links:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.structure']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/section-structure.md -->

# Section Structure

A section's headings claim what belongs with what, and its body claims that everything under one
heading is one subject, read as one line of thought. This page holds five rules: the first keeps the
body's claim, the next three the headings', and the last keeps both as the page changes.

1. Section Bodies: paragraphs, lists, tables and subsections under one heading read as one subject,
   each within its size, and a set is described, listed, then sectioned
2. Sections Group What Belongs Together: sections at one level that share a subject become
   subsections of one section named for it
3. A Heading Names Its Subject: a heading carries its own subject, and a heading with subheadings
   names the subject they divide
4. A Subsection Nests Under What It Branches From: a part, a kind, a case, a step or a consequence
   nests under the heading it comes from, and only peers sit side by side
5. A Change Reshapes the Page Around It: every fact a change adds is placed under the heading it is
   a part of, and the structure around it is reorganized where the change calls for it

## Section Bodies

A section's body is everything between its heading and the next heading at the same level or above.

- **Never scatter disconnected paragraphs in a document.** This binds every documentation write,
  with no exception for an older document or a small change.
- **A change that adds to or edits a section leaves that section compliant, and restructures it
  where compliance takes that.**
- **Disorder already in the section is never a reason to add to it.**

`docs/wiki/practices/documentation/prose-style.md` governs one paragraph at a time. The subsections
below govern how paragraphs, lists, tables and subsections sit together inside a section.

### A Section's Paragraphs Follow From One Another

- **Within one section or subsection, consecutive paragraphs form one line of thought, each
  continuing from the one before as prose does.**
- **A paragraph whose subject differs from its neighbors' means a subsection or a list is missing:
  give each subject its own subsection, or gather parallel items into a list.**
- **New content goes where its subject belongs, never into a paragraph appended beside unrelated
  ones.**
- **Where the section has no place for it, restructure the section until it does.**

```markdown
<!-- Disallowed: the second paragraph turns to retries and the third returns to the email itself, so
     nothing marks where one subject ends and the next begins. -->

## Email Notifications

An email notification is sent through the mail provider when a session is booked.

A failed delivery is retried three times, five minutes apart.

The email names the item and links to the session.

<!-- Correct: the same content. The paragraphs about the email continue one another, and the retry
     policy, a subject of its own, takes a subsection named for it. -->

## Email Notifications

An email notification is sent through the mail provider when a session is booked. The email names
the item and links to the session.

### Retrying a Failed Email

A failed delivery is retried three times, five minutes apart.
```

### Paragraph Size

- **A paragraph holds at most five sentences.** A longer one is split at its second idea, or its
  parallel items move into a list.
- **A list item holds at most three sentences.** A longer one becomes a subsection named for its
  subject, and the item keeps one line that names it.
- **At most three paragraphs run in a row under one heading.** A list, a table, a code block or a
  subheading ends a run, and a fourth paragraph means one of them is missing.
- **Count each ceiling on the section as the write leaves it, never on the text the write adds.**
- **A section past a ceiling is restructured, never trimmed to fit.** What the write added moves to
  the subsection, the list or the table the ceiling says is missing, and a finding from
  `yarn docs:structure:check` is resolved the same way.
- **Content is deleted to meet a ceiling only where it would be deleted without one**: it repeats
  what another page owns, or `docs/wiki/practices/documentation/reference-value.md` gives it no
  place.

### Parallel Items Are a List, and a Comparison Is a Table

- **Three or more sentences or paragraphs in a row that each say the same kind of thing about a
  different item become a list.** The test is that each could open on its item's name and a colon.
- **Two or more items described by the same attributes become a table, one row per item and one
  column per attribute**, per `docs/wiki/practices/documentation/prose-style.md`.
- **Steps that run in order become a numbered list.**
- **A single fact, and the reason something is so, stay prose.**

```markdown
<!-- Disallowed: four outcomes of one kind run as sentences in one paragraph, so the reader finds
     the fourth by reading the first three. -->

## Email Delivery

A delivered email is logged. A bounced email is retried once, after a day. A rejected template is
never retried, and the failure is reported instead. A deferred email is retried by the provider.

<!-- Correct: the same four outcomes, one item each, under the sentence that says what they are. -->

## Email Delivery

What happens to an email depends on the provider's answer:

- **Delivered**: logged
- **Bounced**: retried once, after a day
- **Rejected template**: never retried, and the failure is reported instead
- **Deferred**: retried by the provider
```

### A Set Is Described, Listed, Then Sectioned

A section covering several members of a set takes three parts, in this order:

1. **The section opens with what the set shares**: what the members are and what all of them have in
   common, said once
2. **A sentence then says which members exist, followed by a numbered list**: its items take the
   form `**Member**: a one-line description`, which is also the overview a group heading opens with
3. **One subsection per member follows**: each one level below the section, all of them peers, in
   the list's order, each holding everything specific to its member and nothing about another

```markdown
<!-- Disallowed: each backend is a loose paragraph, the object store's upload limit and settings
     trail after the archive's paragraph, and what every backend shares arrives last. -->

## Storage Backends

A recording is written to one of three storage backends.

The local disk backend writes under the data directory, and development uses it.

The object store backend uploads to a bucket.

The archive backend moves a recording to cold storage once it is 30 days old.

Uploads switch to multipart above 64 MB.

| Setting      | Default |
| ------------ | ------- |
| `partSizeMb` | `16`    |

Every backend stores a recording under its id and returns the URL the player reads it back from.

<!-- Correct: the same content. What every backend shares opens the section, a sentence and a
     numbered list name the backends, and each backend's material, its table included, sits in a
     subsection of its own in the list's order. -->

## Storage Backends

A storage backend is where a recording is kept once its session ends. Every backend stores a
recording under its id and returns the URL the player reads it back from. Three backends exist:

1. **Local Disk Backend**: writes under the data directory, for development
2. **Object Store Backend**: uploads to a bucket
3. **Archive Backend**: moves a recording to cold storage once it is 30 days old

### Local Disk Backend

The local disk backend writes under the data directory, and development uses it.

### Object Store Backend

The object store backend uploads to a bucket, and switches to a multipart upload above 64 MB. Its
part size is a setting:

| Setting      | Default |
| ------------ | ------- |
| `partSizeMb` | `16`    |

### Archive Backend

The archive backend moves a recording to cold storage once it is 30 days old.
```

- **Adding a member adds a list item and a subsection, never a paragraph beside the others.**

### A Table or List Belongs to the Paragraph That Introduces It

- **A table or a list sits directly after the paragraph that introduces it, inside the subsection
  whose subject it is.**
- **A table or a list never trails loose after a paragraph about something else, and is never left
  without an introducing paragraph.**

The list half is already `docs/wiki/practices/documentation/prose-style.md`'s rule that a list is
introduced with a colon; a table is held to the same.

```markdown
<!-- Disallowed: the table follows a paragraph about the archive, so it reads as the archive's
     settings, and nothing introduces it. -->

### Object Store Backend

The object store backend uploads to a bucket.

### Archive Backend

The archive backend moves a recording to cold storage once it is 30 days old.

| Setting      | Default |
| ------------ | ------- |
| `partSizeMb` | `16`    |

<!-- Correct: the same table, inside the object store's subsection, after the sentence that
     introduces it. -->

### Object Store Backend

The object store backend uploads to a bucket. Its part size is a setting:

| Setting      | Default |
| ------------ | ------- |
| `partSizeMb` | `16`    |

### Archive Backend

The archive backend moves a recording to cold storage once it is 30 days old.
```

### A Boundary Section States Its Boundary in Sentences

`### What Belongs Here` and `### What Does Not` are held to the body rules like any other section:

- **`What Belongs Here` is a sentence**: the page or the module is its subject, and its verb makes a
  claim about what the page decides, sets or holds, never a noun phrase standing for the subject.
- **`What Does Not` lists its neighbors under a sentence**: a list or a table names each neighboring
  subject and the page that covers it, and a sentence introduces it, never a run of `which is`
  clauses.

```markdown
<!-- Disallowed: a noun phrase and two clauses, none of them a sentence. -->

### What Belongs Here

How far a `try` extends, and where its handler sits.

### What Does Not

What the `catch` does with the error, which is Surfacing. What class is thrown, which is Custom
Errors.

<!-- Correct: the page is the subject of a claim, and a sentence introduces the neighbors. -->

### What Belongs Here

This page sets how far a `try` extends and where its handler sits.

### What Does Not

Two neighboring subjects have pages of their own:

- **What the `catch` does with the error**: [Surfacing](./surfacing.md)
- **What class is thrown**: [Custom Errors](./custom-errors.md)
```

## Sections Group What Belongs Together

- **Organize sections by what their content is about, never by a split invented for the document
  (mechanics against culture, basic against advanced, what a tool checks against what it does
  not).**
- **Where several sections at one level share a subject and nothing else at that level shares it,
  they become subsections of one section named for that subject.**
- **A page about a family or a module never sections off its first member at the page's top level.**
  Where every top-level section is about one member (the provider on an animation page, the button
  on a buttons page), that member's sections become subsections of a section named for it, so a
  member added later sits beside it rather than among its parts.

```markdown
<!-- Disallowed: every section of a page about the animation module is about its provider, so a
     second component has nowhere to sit that is not parallel to a section about a dynamic import. -->

## Using the Provider

## A Nested Provider Does Nothing

## Strict Mode Is Off

<!-- Correct: the provider is one section, and its parts are its subsections. -->

## The Motion Provider

### Using the Provider

### A Nested Provider Does Nothing

### Strict Mode Is Off

## Conditionally Animated Presence

<!-- Disallowed: three sibling sections share a subject, and the structure does not say so. -->

## Opening a Pull Request

## Reviewing a Pull Request

## Merging a Pull Request

## Environment Variables

<!-- Correct: the shared subject becomes the parent, and the three become its branches. -->

## Pull Requests

### Opening a Pull Request

### Reviewing a Pull Request

### Merging a Pull Request

## Environment Variables
```

- **The test is whether a reader scanning the table of contents can tell which sections belong to
  one another.**

## A Heading Names Its Subject

- **A heading never refers to something named outside it.** `Running Them`, `Working With These`,
  `Configuring That` and `What Happens Here` all borrow a subject from a heading above or a sentence
  before.

```markdown
<!-- Disallowed: the subject lives in the parent heading, and the anchor reads as nothing. -->

## Migrations

### Running Them

<!-- Correct: the heading carries its own subject, and a link to it still means something. -->

## Migrations

### Running a Migration
```

Repeating a word from the parent heading is the cost.
`docs/wiki/practices/documentation/complete-sentences.md` governs the sentence-level form of the
same defect.

- **A heading that has subheadings names the subject they divide, as a noun phrase.** The test is
  that the heading completes the sentence "This section is about …".
- **A requirement, a stance or a condition is never the name of a heading that has subheadings.** It
  names at most a heading with none.
- **A heading whose name another rule fixes keeps that name**, as
  `docs/wiki/practices/documentation/index-pages.md` fixes `## Content`.

```markdown
<!-- Disallowed: the parent states a condition, so the lifetime of an entry reads as a part of
     "only on a hit", which it is not. -->

## Serve From the Cache Only on a Hit

### How Long a Cache Entry Lives

<!-- Correct: the parent names the subject, and the condition is one of its subsections. -->

## Caching

### No Cached Response on a Miss

### How Long a Cache Entry Lives
```

## A Subsection Nests Under What It Branches From

- **A heading is a subsection of another heading when its content is a branch, a case or a
  consequence of that other heading's content, and a sibling only when the two are peers.**
- **Adjacency in the order a reader meets them is not the test.**

```markdown
<!-- Disallowed: the second heading covers a failure of the first, so it is not a peer of it. -->

### 1.1 Cloning the Repository

### 1.2 If the Clone Is Refused

<!-- Correct: the branch nests under the step that produces it. -->

### 1.1 Cloning the Repository

#### 1.1.1 If the Clone Is Refused
```

- **Ask what a heading is about rather than when a reader reaches it: a failure mode belongs under
  the step that produces it, an option under the thing it configures, and a consequence under the
  decision that causes it.**
- **Every subheading is a part, a kind, a case, a step or a consequence of the subject its parent
  names.** The test is the sentence "<subheading> is a part, a kind, a case, a step or a consequence
  of <parent>".
- **A subheading that fails that sentence becomes a sibling of its parent, or moves to the page
  whose subject it is.**
- **The text between a heading and its first subheading says what the section's subject is.**

## A Change Reshapes the Page Around It

- **Every addition, edit or removal is judged against the whole page, never only against the
  paragraph it lands in.**
- **Before writing it, read the page's structure (its headings, its lists, and what each section is
  about), decide what the change does to that structure, and make those edits in the same change.**
- **Inserting the new text at the nearest place it fits is the move this rule replaces.**

A change places each fact it adds in these steps, in order:

1. **List the page's headings before writing.**
2. **Name the heading whose subject the fact is a part, a kind, a case, a step or a consequence
   of.** That heading is where the fact goes, however far it is from the text the change started in.
3. **Put the fact beside its siblings under that heading**: a row in the table or an item in the
   list that holds facts of its kind, a sentence in the paragraph on the same subject, or a
   subsection of its own where it is a new branch.
4. **Where no heading's subject holds the fact, add a heading for its subject at the level of its
   peers.** A fact never goes under the nearest heading because it is the nearest.
5. **Never append a paragraph or a list item to the end of a section unless the item before it is
   its sibling.**
6. **Count the section again once the fact is in**: the ceilings of _Paragraph Size_, three parallel
   items, and the sentence each subheading owes its parent.

The change then asks five questions of the page around it:

1. **Split a section that now covers two subjects, and give each subject a heading of its own.**
2. **Gather parallel items that now run as paragraphs into a list where
   `docs/wiki/practices/documentation/prose-style.md`'s threshold calls for one, or into a set
   described, listed, then sectioned, per the section above.** The list is numbered where order or
   count matters and bulleted otherwise.
3. **Nest a section that now holds a branch or a case of another under the heading it branches
   from.**
4. **Where a removal left something too thin to stand, fold a section that is down to a sentence
   into the one it belongs with, turn a list down to one item back into prose, and delete a heading
   with nothing left under it.**
5. **Rename a heading where the change widened or narrowed its subject, so that it still names what
   sits under it.**

```markdown
<!-- Disallowed: the third retry policy is appended as another paragraph, so the section's tail is
     three parallel policies written as prose. -->

## Email Notifications

An email notification is sent through the mail provider when a session is booked.

A failed delivery is retried three times, five minutes apart.

A bounced address is retried once, after a day.

A rejected template is never retried; the failure is reported instead.

<!-- Correct: the change that added the third policy also gave the policies a subsection and a
     list, because three of one kind are a set. -->

## Email Notifications

An email notification is sent through the mail provider when a session is booked.

### Retrying a Failed Email

A failed email is retried according to what failed:

- **Delivery failure**: three times, five minutes apart
- **Bounced address**: once, after a day
- **Rejected template**: never, and the failure is reported instead
```

The answer is sometimes that the structure is right as it stands; the rule asks for the decision,
not a restructure every time. A removal is held to the same questions as an addition: it can leave a
list of two, a heading over one sentence, or a section that now belongs with its neighbor.

- **A removal is held to the same questions as an addition.**

## Applying the Convention

This page's rules reach only the files their `paths` name: the repository root's `AGENTS.md`,
`CONTRIBUTING.md` and `README.md`, and the directories that list names, `.rule-library/` among them.
The root's `CLAUDE.md` and `CLAUDE.local.md` are outside them, as is every other directory the list
does not name, such as `.husky/`, `.vscode/` or a top-level directory added later, until `paths`
gains it. The one exception is _A Heading Names Its Subject_, which
`docs/wiki/practices/documentation/prose-style.md` carries into every markdown file.

- **A rule under `.rule-library/` is held to every rule on this page but _A Set Is Described,
  Listed, Then Sectioned_**, since `docs/wiki/practices/documentation/rule-library-voice.md` states
  a set's requirements as list items and table rows.
- **The body rules and _A Change Reshapes the Page Around It_ have no exception.**
- **Every write that adds to, edits or removes from a section leaves that section in their shape,
  whatever shape it was in before, and reshapes the sections its effect reaches (a neighbor it now
  duplicates, a list it lengthened or emptied), never an unrelated section elsewhere on the page.**
- **A change that adds a member to a set reaches that section's structure, so it restructures the
  section into the described, listed and sectioned shape rather than appending the new member's
  paragraph.**
- **In a document closed to additions, a heading a restructure introduces is put to the developer,
  per `docs/wiki/practices/documentation/closed-content.md`.**

Nothing checks the body rules or the page-level one; they are applied while the section is written.

- **The heading rules govern new documents and deliberate restructures.** A document that predates
  them is reorganized when a change already reaches its structure.
- **A change that adds a heading, or adds to a section whose heading has subheadings, reaches that
  heading's structure**, so it holds that heading and its subheadings to the heading rules.
- **That narrowing never licenses adding to the scatter in a section the change does touch.**
- **Moving a heading breaks every cross-reference into it, so the change that moves one is the
  change that fixes those.**

`yarn docs:links:check` validates that a link naming a heading resolves to a heading that exists, so
a rename made without its cross-references fails rather than rotting into a link that lands at the
top of the right page.
