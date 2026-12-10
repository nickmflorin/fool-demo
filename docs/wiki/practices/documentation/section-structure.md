<!-- Rule-sync: 0968cc7e52c6 -->

# Section Structure

A document's headings make a claim about what belongs with what, and a section's body makes the same
claim inside one heading: everything under it is one subject, read as one line of thought. Each rule
on this page keeps those claims true, and the last keeps them true as the page changes. This page
holds five rules:

1. **Section Bodies**: paragraphs, lists, tables and subsections under one heading read as one
   subject, each within its size, and a set is described, listed, then sectioned
2. **Sections Group What Belongs Together**: sections at one level that share a subject become
   subsections of one section named for it
3. **A Heading Names Its Subject**: a heading carries its own subject, and a heading with
   subheadings names the subject they divide
4. **A Subsection Nests Under What It Branches From**: a part, a kind, a case, a step or a
   consequence nests under the heading it comes from, and only peers sit side by side
5. **A Change Reshapes the Page Around It**: every fact a change adds is placed under the heading it
   is a part of, and the structure around it is reorganized where the change calls for it

## Content

A document's headings are the only part of it most readers see. They fill the table of contents,
they are what a search result returns, and they are what a cross-reference links to. That makes the
heading structure a claim (this belongs with that, and this other thing does not), and a document
whose claim is false is harder to read than one with no headings at all, because the structure is
actively pointing the wrong way.

A section's body makes the same claim one level down. Paragraphs under one heading read as one
subject, each continuing the one before, so a run of paragraphs about different things under one
heading is a false claim of the same kind. It is also the more common one, because it is how a
section decays: each change appends its paragraph wherever is cheapest, no single change looks
wrong, and the section ends up as a pile no author would have written whole.

Three rules keep the headings' claim true, and each is about the same thing from a different angle:
a heading has to survive being read on its own. A fourth, in four parts, keeps the body's claim
true, and it comes first because it binds every documentation write without exception. The fifth is
about the moment both claims are most often broken: a change that is right about its own paragraph
and never looks at the page it lands on.

### What Belongs Here

This page sets how a section's body is arranged into paragraphs, lists, tables and subsections, how
a document's sections are grouped, what a heading may say, when a heading nests rather than sits
beside another, and how a change reshapes the page it lands on.

### What Does Not

Three neighboring subjects have pages of their own:

- **What a sentence under a heading may say**: [Complete Sentences](./complete-sentences.md)
- **The fixed shape of an `index.md`**: [Index Page Structure](./index-pages.md)
- **The words a heading uses and the voice of a single paragraph**: [Prose Style](./prose-style.md)

## Section Bodies

A section's body is everything between its heading and the next heading at the same level or above.
Scattered, disconnected paragraphs are never written into a document. The rule binds every
documentation write, with no exception for an older document or a small change: a change that adds
to or edits a section leaves that section compliant, restructuring it where compliance takes that,
and disorder already in the section is never a reason to add to it.

The absence of an exception is the point of the rule. Scatter accumulates one paragraph at a time,
and every one of those paragraphs was appended by a change that looked small and reasonable on its
own. A rule that exempted older documents, or changes too small to restructure for, would exempt
exactly the place the defect grows, and "the section was already like this" is how every scattered
section got that way. The heading rules further down carry the usual narrowing for older documents
because moving a heading has a cost that reaches other pages; fixing the body of a section a change
is already editing costs nothing outside that section.

[Prose Style](./prose-style.md) already governs one paragraph at a time: a paragraph covering two
ideas is split, and a body paragraph never cold-opens without an antecedent. What it leaves open is
how paragraphs sit together: whether the next one continues this one, or belongs somewhere else
entirely. The rules below answer that question:

1. **A Section's Paragraphs Follow From One Another**: consecutive paragraphs are one line of
   thought, and a change of subject means a subsection or a list is missing
2. **Paragraph Size**: a paragraph, a list item and a run of paragraphs each have a ceiling
3. **Parallel Items Are a List, and a Comparison Is a Table**: items of one kind and items set
   against the same attributes leave prose for the form that shows them
4. **A Set Is Described, Listed, Then Sectioned**: a section covering a set says what the members
   share, lists them, then gives each a subsection
5. **A Table or List Belongs to the Paragraph That Introduces It**: a table or a list sits inside
   the subsection whose subject it is
6. **A Boundary Section States Its Boundary in Sentences**: `What Belongs Here` makes a claim about
   the page, and `What Does Not` introduces the neighbors it lists

### A Section's Paragraphs Follow From One Another

Within one section or subsection, consecutive paragraphs form one line of thought, each continuing
from the one before as prose does. A paragraph whose subject differs from its neighbors' means a
subsection or a list is missing.

A reader moving from one paragraph to the next assumes it continues the one before, because that is
what paragraphs under one heading signal. Where it does not, the reader has no way to tell where one
subject ended and the next began, or how each relates to the section's subject, and the structure
that would have told them (a subsection naming each subject, or a list showing the items are
parallel) is exactly what is missing. A change of subject between paragraphs is therefore not a
transition to smooth over with a better opening sentence. It is a missing heading or a missing list,
and it is fixed by adding one.

The test applies while writing: read the new paragraph's first sentence directly after the previous
paragraph's last. Where it continues that thought, it belongs there. Where it starts a new subject,
it goes under the heading whose subject it is, and where no such heading exists, the section is
restructured until one does. Appending the paragraph to the end of the section is the cheapest move
and the one this rule exists to stop.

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

The retry paragraph is accurate in both forms. What changes is that the correct form tells the
reader it is a different subject before they reach it, rather than leaving them to notice halfway
through that the section has moved on and then moved back.

### Paragraph Size

Three units of a section's body have a ceiling, counted on the section as the write leaves it and
never on the text the write adds:

| Unit                                     | Ceiling          | Past the ceiling                                                                       |
| ---------------------------------------- | ---------------- | -------------------------------------------------------------------------------------- |
| A paragraph                              | Five sentences   | It is split at its second idea, or its parallel items move into a list                 |
| A list item                              | Three sentences  | Its subject takes a subsection named for it, and the item keeps one line that names it |
| Consecutive paragraphs under one heading | Three paragraphs | The run takes the subheading, list or table it is missing                              |

A list, a table, a code block or a subheading ends a run of paragraphs.

The ceilings are numbers because "one line of thought" is a judgment a writer makes in their own
favor. Whoever adds the sixth sentence to a paragraph has a reason it belongs there, and so did
whoever added the fifth. A count cannot be argued with while writing, and it fires at the moment the
structure is missing rather than at review. The list-item ceiling closes the route around the
others: a section that may not grow a long paragraph otherwise grows a list item that is one.

The count is taken on the section as the write leaves it because the text a write adds is short
almost every time. Three sentences appended to a three-sentence paragraph pass any test applied to
the addition, and fail the one applied to the paragraph.

#### Restructuring a Section Past a Ceiling

A section past a ceiling is restructured, never trimmed to fit. The table's last column names the
structure each ceiling says is missing, and what the write added moves into it: a subsection for a
subject of its own, a list for parallel items, a table for a comparison. A finding from
`yarn docs:structure:check` is resolved the same way.

Deleting the sentence that crossed the line is the cheapest way to pass a count, and it is the
outcome the count exists to prevent, because a ceiling measures a structure the section is missing
and never a surplus of content. Content is deleted to meet a ceiling only where it would be deleted
without one: it repeats what another page owns, or [Reference Value](./reference-value.md) gives it
no place.

### Parallel Items Are a List, and a Comparison Is a Table

The shape of the content decides its form:

| The content is                                                                                    | Its form        |
| ------------------------------------------------------------------------------------------------- | --------------- |
| Three or more sentences or paragraphs that each say the same kind of thing about a different item | A list          |
| Two or more items described by the same attributes                                                | A table         |
| Steps that run in order                                                                           | A numbered list |
| A single fact, or the reason something is so                                                      | Prose           |

The test for the first row is that each sentence could open on its item's name and a colon. The
table's shape, one row per item and one column per attribute, is
[Prose Style](./prose-style.md#comparisons)'s.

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

Parallel items written as prose hide that they are parallel. A reader looking for one outcome reads
every sentence before it, and the writer who adds a fifth has a paragraph to lengthen rather than a
list to extend, which is how the paragraph came to hold four.

### A Set Is Described, Listed, Then Sectioned

The most common scattered section is a set: several members of one kind, each given a paragraph of
its own under a heading that names the kind. A section covering several members of a set takes three
parts, in this order:

1. **What the set shares**: what the members are and what all of them have in common, said once
2. **The members**: a sentence saying which members exist, followed by a numbered list whose items
   take the form `**Member**: a one-line description`, which is also the overview a group heading
   opens with
3. **One subsection per member**: each one level below the section, all of them peers, in the list's
   order, each holding everything specific to its member and nothing about another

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

Each part does a job the disallowed form leaves undone:

- **What the set shares**: before any member matters, a reader asks what a backend is at all, and
  the shared description answers that question. Saying it once keeps every member's subsection from
  opening on its own partial restatement of it.
- **The members**: the list is the reader's map of the set, and a group heading's overview in
  [Prose Style](./prose-style.md) points to this page for its shape, so a reader meets one shape for
  both and it is declared once. That shape is one form for every item,
  `**Member**: a one-line description`. The bold term carries the member's name as its subsection
  heading does, so the reader finds each subsection from its item, and the description stays to one
  line, because a description that runs longer is the subsection's material leaking into the map.
- **One subsection per member**: the subsections give each member an entry in the table of contents
  and an anchor a cross-reference can land on, and they contain the member's material: the object
  store's settings cannot drift under the archive's paragraph when they sit inside the object
  store's own heading.

A member's subsection contains its material only while it also keeps every other member's out, so a
subsection holds everything specific to its member and nothing about another. A sentence about the
archive inside the object store's subsection is the disallowed form's stray part-size table again,
one level down: a reader who goes to the archive's heading never finds it, and the reader of the
object store's subsection takes it for the object store's.

The shape also makes growth cheap in the right direction. Adding a member to the set adds one list
item and one subsection, and the place for each is obvious. In the disallowed form a new member has
nowhere in particular to go, so it lands wherever the author happened to be, and the shared sentence
that should have opened the section ends up wherever the last change left it.

### A Table or List Belongs to the Paragraph That Introduces It

A table or a list sits directly after the paragraph that introduces it, inside the subsection whose
subject it is. It never trails loose after a paragraph about something else, and it never stands
without an introducing paragraph.

A table has no subject of its own. A reader takes it to be about whatever the paragraph above it was
about, so a table placed after a paragraph on a different subject is worse than a table no paragraph
introduces, because it is attributed to the wrong subject:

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

In the disallowed form the part size reads as the archive's, because the archive's paragraph is the
last thing before it, and a reader configuring the object store never finds it.
[Prose Style](./prose-style.md) already introduces a list with a colon; a table is held to the same,
for the same reason.

### A Boundary Section States Its Boundary in Sentences

`### What Belongs Here` and `### What Does Not` are the two sections most often left as fragments,
because their headings read like the start of a sentence and the writer finishes it in the body: a
noun phrase for what the page covers, and a run of "which is" clauses for what it leaves out. Each
line looks complete beside its heading, and none is a sentence once the heading is taken away, which
is the test [Complete Sentences](./complete-sentences.md) applies.

Fragments cost more in the two boundary sections than anywhere else on a page. A reader who lands on
a page from a search reads its boundary to learn whether they are on the right page at all, and a
review reads `What Does Not` to decide whether a new document landed where it belongs, so the two
sections are read cold more often than any other. The form that survives that reading is a claim and
a list:

- **`What Belongs Here` is a sentence**: the page or the module is its subject, and its verb makes a
  claim about what the page decides, sets or holds, never a noun phrase standing for the subject.
- **`What Does Not` lists its neighbors under a sentence**: a list or a table names each neighboring
  subject and the page that covers it, and a sentence introduces it, never a run of "which is"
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

A table serves where each neighbor needs more than a name, as on an index page that sends a reader
to another module with the section that answers them. The table is introduced by a sentence like any
other, per
[A Table or List Belongs to the Paragraph That Introduces It](#a-table-or-list-belongs-to-the-paragraph-that-introduces-it).

## Sections Group What Belongs Together

Sections are organized by what their content is about. Where several sections at one level share a
subject, and nothing else at that level shares it, they belong under one section named for that
subject:

```markdown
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

The failure that grouping by subject prevents is subtler than a messy table of contents. A split
invented for the document rather than taken from the subject (mechanics against culture, basic
against advanced, what a tool checks against what it does not) scatters related material across the
document and puts unrelated material side by side. A reader looking for how pull requests work then
has to know the author's organizing principle before they can find anything, and the next
contributor adding a pull-request section has to guess which half it belongs in.

A page about a family or a module has the same trap in a form that is easy to write by accident. Its
first member, such as the provider on a page about the animation module, is the first thing the page
describes, so every section that follows is about that member and each sits at the page's top level.
The page then reads as a page about the member, and the next component added to the module can sit
nowhere that is not parallel to a section about the first one's dynamic import. Sectioning a member
off prematurely is the failure, so the first member's sections become subsections of a section named
for it, and a member added later sits beside that section:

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
```

The test is mechanical enough to apply while writing: scan the headings at one level and ask whether
a reader could tell, from those headings alone, which ones belong to each other. Where two obviously
do and the structure does not say so, the structure is wrong.

## A Heading Names Its Subject

A heading never refers to something named outside it. `Running Them`, `Working With These`,
`Configuring That` and `What Happens Here` each borrow a subject from a heading above or a sentence
before:

```markdown
<!-- Disallowed: the subject lives in the parent heading, and the anchor reads as nothing. -->

## Migrations

### Running Them

<!-- Correct: the heading carries its own subject, and a link to it still means something. -->

## Migrations

### Running a Migration
```

A heading is the one construct in a document that is routinely read with nothing around it. Three
places strip its context, and every heading is read in all three: the table of contents, a search
result, and the anchor a cross-reference links to. `#running-them` is a link that tells the person
following it nothing about where it goes, and a search result reading `Running Them` is one nobody
clicks.

The objection is that the parent heading already said the subject and repeating it is redundant.
That objection is right about the prose and wrong about the heading: redundancy costs one word, and
the ambiguity it buys off costs every reader who arrives at that heading by any route other than
reading the page from the top.

A heading that has subheadings also names the subject they divide, as a noun phrase. The test is
that the heading completes the sentence "This section is about …". A requirement, a stance or a
condition is never the name of a heading that has subheadings; it names at most a heading with none.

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

A heading that states a requirement is a good name for the one thing it requires, and a bad
container. Every later fact about the subject has to go somewhere, and the only heading on the
subject is the requirement, so the fact lands beneath it and the structure then claims that an
entry's lifetime is a part of serving only on a hit. Naming the parent for the subject gives each
later fact a place before it arrives. A heading whose name another rule fixes keeps that name, as
[Index Page Structure](./index-pages.md) fixes `## Content`.

## A Subsection Nests Under What It Branches From

A heading is a subsection of another when its content is a branch, a case or a consequence of that
other's content. It is a sibling only when the two are genuinely peers:

```markdown
<!-- Disallowed: the second heading covers a failure of the first, so it is not a peer of it. -->

### 1.1 Cloning the Repository

### 1.2 If the Clone Is Refused

<!-- Correct: the branch nests under the step that produces it. -->

### 1.1 Cloning the Repository

#### 1.1.1 If the Clone Is Refused
```

Nesting goes wrong because reading order and structure feel like the same thing. A reader does meet
"if the clone is refused" after "cloning the repository", so writing it as the next section feels
natural, but the structure is not a record of what a reader meets next. It is a claim about what
contains what, and a failure mode is contained by the step that produces it.

Ask what the heading is about rather than when it is reached. A failure mode belongs under the step
that produces it, an option belongs under the thing it configures, and a consequence belongs under
the decision that causes it. A section that reads as "and then, separately" where the content means
"and if that does not work" is nested wrongly, however natural the reading order.

The relation is tested with one sentence, read for each subheading: "<subheading> is a part, a kind,
a case, a step or a consequence of <parent>". A subheading that fails the sentence becomes a sibling
of its parent, or moves to the page whose subject it is. The sentence needs the parent to name a
subject, which is why [A Heading Names Its Subject](#a-heading-names-its-subject) has a heading with
subheadings name one. The text between a heading and its first subheading says what that subject is,
so a reader meets the subject before its parts.

## A Change Reshapes the Page Around It

Every addition, edit or removal is judged against the whole page, never only against the paragraph
it lands in. Before writing it, read the page's structure (its headings, its lists, and what each
section is about), decide what the change does to that structure, and make those edits in the same
change.

The move a whole-page judgment replaces is the natural one: find the nearest place the new text
fits, and insert it there. It is natural because it is locally correct: the new paragraph is
accurate, it sits beside related material, and no reviewer reading the diff sees anything wrong with
it. The cost appears only at the scale of the page. A section that once had one subject gains a
second, three parallel items accumulate as three paragraphs, a heading goes on naming a narrower
subject than the one now under it, and the page ends up with a structure nobody designed, assembled
from changes that were each fine. The only point at which that drift is cheap to stop is the change
that causes it, because that is the one moment someone is already reading the section.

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
6. **Count the section again once the fact is in**: the ceilings of
   [Paragraph Size](#paragraph-size), three parallel items, and the sentence each subheading owes
   its parent.

The steps exist because "decide what the change does to the structure" can always be answered
"nothing" by a writer looking at their own sentence. Each step instead produces something that can
be stated and checked afterwards: the heading the fact went under, and the sibling it sits beside.

The change then asks five questions of the page around it:

1. **Does a section now cover two subjects?** Split it, and give each subject a heading of its own.
2. **Do parallel items now run as paragraphs?** Gather them into a list where
   [Prose Style](./prose-style.md#lists)'s threshold calls for one, numbered where order or count
   matters and bulleted otherwise, or into a set described, listed, then sectioned, per
   [A Set Is Described, Listed, Then Sectioned](#a-set-is-described-listed-then-sectioned).
3. **Does a section now hold a branch or a case of another?** Nest it under the heading it branches
   from.
4. **Did a removal leave something too thin to stand?** Fold a section that is down to a sentence
   into the one it belongs with, turn a list down to one item back into prose, and delete a heading
   with nothing left under it.
5. **Does a heading still name what sits under it?** Rename it where the change widened or narrowed
   its subject.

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

Each of the three policies was a reasonable paragraph when it was added. The defect is in what the
third one did to the section, and it was only visible to the author who stopped to look at the
section rather than at the sentence.

The answer is sometimes that the structure is right as it stands, and that is a legitimate outcome.
The rule asks for the decision, not for a restructure every time; what it rules out is a change that
never asked.

A removal is held to the same questions as an addition, and it is the case most often skipped,
because deleting text feels like it can only make a page cleaner. It can leave a list of two, a
heading over one sentence, or a section that now belongs with its neighbor. The change that removed
the content is the one that leaves the page coherent.

## Applying the Convention

This page's rules reach only the files named by their library file's `paths`: the repository root's
`AGENTS.md`, `CONTRIBUTING.md` and `README.md`, and the directories that list names,
`.rule-library/` among them. The list leaves out the root's `CLAUDE.md` and `CLAUDE.local.md` on
purpose: each is loaded into an agent's context, where size is the cost. Every other directory the
list does not name, such as `.husky/`, `.vscode/` or a top-level directory added later, is outside
the rules too, until `paths` gains it, because a rule's `paths` can name only what it includes and
never subtract what it does not.

Two cases differ from the list:

- **A rule under `.rule-library/`**: it is held to every rule on this page but
  [A Set Is Described, Listed, Then Sectioned](#a-set-is-described-listed-then-sectioned), since
  [Rule Library Voice](./rule-library-voice.md) states a set's requirements as list items and table
  rows, and a subsection per member would spend the context a library file is kept small for. Its
  headings are held in full, because a rule's wiki page takes its structure from the rule, so a
  misplaced heading in the library is misplaced twice.
- **A markdown file `paths` does not name**: it is still held to
  [A Heading Names Its Subject](#a-heading-names-its-subject), which
  [Prose Style](./prose-style.md#structure) carries into every markdown file. A heading that names
  its subject costs a word or two, and it is cited by name and linked by anchor wherever it sits.

The body rules and [A Change Reshapes the Page Around It](#a-change-reshapes-the-page-around-it)
have no exception. Every write that adds to, edits or removes from a section leaves that section in
their shape, whatever shape it was in before, and reshapes the sections its effect reaches (a
neighbor it now duplicates, a list it lengthened or emptied), never an unrelated section elsewhere
on the page. A change that adds a member to a set reaches that section's structure, so it
restructures the section into the described, listed and sectioned shape rather than appending the
new member's paragraph. The moment a set gains a member is the moment its section is cheapest to
fix, because the author is already reading every paragraph in it.

In a document closed to additions, a heading a restructure introduces is put to the developer, per
[Content Closed to Additions](./closed-content.md), because a new heading there is the decision the
closure exists to require. Nothing checks the body rules or the page-level one; they are applied
while the section is written, and a scattered section that reaches review is a defect in the
writing.

The heading rules govern new documents and deliberate restructures. A document that predates them is
reorganized when a change already reaches its structure, and a change that adds a heading, or adds
to a section whose heading has subheadings, reaches that heading's structure: it holds that heading
and its subheadings to the heading rules. A document or section a change does not touch is never
swept as a side effect of unrelated work, because a sweep turns a focused diff into a structural one
nobody can review. That narrowing is about how far a change reaches; it never licenses adding to the
scatter in a section the change does touch.

### Cross-References to a Moved Heading

Moving a heading breaks every cross-reference into it, so the change that moves one is the change
that fixes those. That point has teeth rather than being a caution: `yarn docs:links:check`
validates that a link naming a heading resolves to a heading that exists, so a rename made without
its cross-references fails the build rather than rotting into a link that silently lands at the top
of the right page.
