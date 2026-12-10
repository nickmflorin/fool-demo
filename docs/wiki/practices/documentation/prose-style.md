<!-- Rule-sync: f8ffb4ba2ab0 -->

# Prose Style

This page argues why documentation prose is held to rules of voice and precision and to a catalog of
AI-generated tells, wherever it appears, and records which upstream calls this repository
deliberately declined.

## Content

Two audiences read every page in this repository, and both punish the same defects. The developer
skims at speed, so a sentence that needs a second pass costs them the thread of the argument. The
agents read everything loaded into their context, so a vague claim ("typically fast") gets repeated
into new documents as if it were information, and a generated-sounding paragraph teaches the next
generation of generated paragraphs. Prose style is not polish in this repository: it is what keeps
the corpus worth loading into an agent's context.

The rules are adapted **selectively** from `vercel-labs/writing-guidelines`. That source carries
both genuinely portable craft (its catalog of AI-generated tells names failure modes no other page
in this corpus covered) and Vercel's house voice, which this repository has not adopted. The
selection principle follows [Rule Precedence](./../workflow/rule-precedence.md): a committed house
call beats an upstream guideline, so everything that conflicted was declined and is recorded in
_Deliberate House Calls_, where a future reader can see the divergence was a decision.

### What Belongs Here

This page sets the rules for voice, precision, the AI-generated tells, structure, lists,
comparisons, links, placeholders and units, and records the upstream calls this repository declined.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a code example inside a document is written**: [Code Examples](./code-examples.md)
- **How an index page is shaped**: [Index Page Structure](./index-pages.md)
- **How GitHub-rendered prose is written**: [PR Descriptions](../workflow/pr-descriptions.md)

## The Surfaces Prose Style Reaches

This page's rules reach every markdown document (wiki pages, rule files, records prose, READMEs) and
**every comment and JSDoc block in source**, which is documentation prose that happens not to live
in a `.md` file.

Widening past markdown is deliberate and it collapses a duplication rather than adding a
requirement. A JSDoc block is read on hover by more people than read most pages in this wiki, and
the implementation-narration ban in
[What a Block Says](../code-quality/style/commenting/jsdoc/content.md) is this page's spec-sheet
voice and summary-style transitions, rediscovered independently for a different surface. They are
one rule reaching two places.

This page's sections divide by whether they reach a comment or a block:

| Section                                                                         | Reaches a comment or a block   |
| ------------------------------------------------------------------------------- | ------------------------------ |
| Voice, Precision, The AI-Generated Tells, Lists                                 | Yes, unchanged                 |
| Structure, Comparisons, Examples and Links, Placeholders and Units, File Naming | No, these are about a document |

A block is held to one thing a page is not: whether it should exist at all.
[Applications](../code-quality/style/commenting/jsdoc/applications/index.md) decides that question,
and this page never asks it. Nothing on this page is a reason to write a block, and a well-written
block on a declaration that earned none is still deleted.

Of the sections that reach a block, the catalog of AI-generated tells pays off soonest, because a
block is where generated prose is least examined.

## Voice

Documentation prose is written in the active voice and the present tense, with steps in the
imperative. The "by monkeys" test makes the active voice mechanical: append "by monkeys" to the
sentence, and if it still parses, the sentence is passive: `the config is read by monkeys` parses,
and `the loader reads the config` does not.

The present tense is the default because a page states what is true now, and its reader checks the
claim against the code in front of them. Future tense on current behavior reads as a promise:
`the loader will read the config` leaves the reader unable to tell whether the behavior exists yet.
The exception is behavior that is genuinely future at the moment the sentence describes, such as
what a step the reader has not taken yet will produce. It covers what the software does and never
the repository's own state: on a wiki page, a rule or a `CLAUDE.md`, a sentence saying where code
will move is non-current content, which [Transitional Content](./transitional-content.md) admits
only inside a region.

```markdown
Disallowed: The loader will read the config from the workspace root.

Correct: The loader reads the config from the workspace root.

Correct, where the behavior is genuinely future: Book the session, and the item will receive a
confirmation email.
```

Three kinds of wording are banned outright, each for the same reason: they add confidence without
adding content. Each kind is listed with what it fails to carry:

- **`easy`, `simple` and `quick`**: if it were, the sentence would not need to say so
- **Filler**: `very`, `just`, `really` and `simply` carry nothing the sentence needs
- **Rhetorical questions**: the reader mid-task wants the answer, not the setup

### No Em Dashes

The em dash (U+2014) is never written, in a page, a comment or a docstring. A clause it would set
off is its own sentence, follows a colon, or sits in parentheses or commas:

```markdown
Disallowed: The loader reads the config — every key, including the optional ones — before boot.

Correct: The loader reads the config before boot, every key included (the optional ones too).
```

Three reasons carry the ban. The first is mechanical: an em dash is one character but three bytes in
UTF-8, so a tool that measures a line in bytes and a tool that measures it in characters disagree
about the same line. A line `@stylistic/max-len` passes at 100 characters reads as 102 to a byte
count, and different environments (an editor, a terminal, a review diff, a script) do not all count
the same way. The second is that the dash invites the construction that keeps tripping the checks: a
rewrite around an aside shifts the line length, and a sentence carrying two asides is the stacked
asides habit the JSDoc content rule bans by name. The third is that the dash is a tell of
machine-written prose; the catalog above names the tells, and this one is the most common.

The ban reaches new text and text a change already edits. An em dash already on a line a change
edits converts with that change, and a page the change does not touch is never swept, per
[Change Scope](../workflow/change-scope.md).

A table marks an empty cell with a plain hyphen (`-`), never an em dash: the marker is the same
character with the same byte count, and a hyphen reads as an empty cell to every tool.

<!-- forward-ref: #3231: the em dash sweep over changed markdown lines and source comments -->

> **Forward reference.** The `jsdoc` check reports an em dash only inside a JSDoc block a change
> adds or edits, at `Stop`, at a commit and in CI through `yarn jsdoc:changed`. Nothing reports one
> on a markdown line or in a `//`, `/* */` or `#` comment; a sweep will add that to the same check,
> which already judges only the lines a change touches, the scope the ban takes. Until it lands the
> ban binds there as a convention.
> [Check Schedule](../../reference/workflows/checks/schedule/index.md) holds the check's triggers
> and postures.

## Precision

Every detail earns its place: a number, name, or implementation detail that does not change what the
reader does or understands is cut. What survives is exact. Weasel words (`significantly`, `many`,
`often`, `typically`, `generally`) and vague quantifiers (`near-zero`, `sub-second`,
`most requests`) are banned. Each one is a claim wearing a disguise, so the reader cannot check it,
cite it, or notice when it stops being true:

```markdown
Disallowed: The check is fast and typically adds little overhead.

Correct: The check runs in under a second against the whole rule library, so it fits the pre-commit
hook's budget.
```

One kind of figure is exempt, and reading the ban without it produces the worse page: a number whose
upkeep costs more than its precision buys. A timing measured on one machine, a count that moves with
every ordinary edit and a size that follows a dependency are each exact when written and wrong soon
after, and a stale number is indistinguishable from a current one, so the reader cannot check it
either. The imprecise phrase is then the honest form, and it is what the reader needs anyway: the
scale rather than the digits. "Minutes rather than seconds" stays true unattended; "4 m 12 s on an
M2" does not survive the next machine. The ban is on the vague word standing in for a fact somebody
could have looked up, not on stating a scale where the digits would be fiction.

The second-read test binds every sentence: it parses in one read at speech pace, naming its subject,
its action, and the consequence. A sentence that needs a second pass is rewritten rather than
defended, because the reader with less context than the author will not give it that second pass.

Beneath that test sits a harder and more mechanical one: whether the sentence names a subject and a
finite verb at all. A line that names neither is a fragment rather than a sentence that reads
awkwardly, and [Complete Sentences](./complete-sentences.md) is the rule that governs it.

## The AI-Generated Tells

The catalog of AI-generated tells is the part this page exists for. Each tell reads as generated
text, and in a corpus agents both read and write, each one that survives becomes a template for the
next:

- **Summary-style transitions**: a paragraph opens by recapping the previous one
  (`With this setup complete, ...`). The recap tells the reader what they just read; pivot to the
  next point instead.
- **Stop-start fragments**: one dependent idea is split into choppy sentences, where its parts
  belong in one sentence whose structure shows the dependency. A line carrying no subject or no
  finite verb at all is the sharper version of this tell, and
  [Complete Sentences](./complete-sentences.md) names the four shapes it takes.
- **Spec-sheet voice**: datasheet verbs (`provides`, `is configurable`, `is explicitly labeled`)
  describe an artifact from outside instead of saying what it does.
- **Cold-open body paragraphs**: a paragraph opens with no antecedent, as if it began the document.
  Carry the prior subject forward.
- **Personified artifacts**: an artifact performs a human-physical action:

  ```markdown
  Disallowed: Hand the browser a URL and it walks the redirect chain.

  Correct: The browser fetches the URL and follows the redirects.
  ```

- **Reused template framing**: the framing is not specific to the page
  (`The question most teams face is whether ...`), and framing that would fit any page fits none.

## Structure

A page's structure is held to five rules:

- **Descriptive subheadings**: `Caveats when self-hosting`, never a bare `Caveats`, in every
  markdown file the rule trees included, as
  [A Heading Names Its Subject](./section-structure.md#a-heading-names-its-subject) argues
- **The point first**: every major section opens with the sentence carrying its point
- **Acronyms spelled out**: an acronym is spelled out on first use, as in
  `Content Security Policy (CSP)`
- **One idea per paragraph**: a paragraph covering two ideas is split
- **Terms defined**: every term is defined on first use, with a link to the page that owns it

### Headings Carry Structure, and Bold-Lead Paragraphs Do Not

A heading is the one structural device a reader can navigate by: the table of contents indexes it, a
link can target it, and a skim stops at it. A bold phrase opening a paragraph has none of those
properties, so a page built from bold-lead paragraphs is a page whose structure exists only to a
reader going line by line. Three rules follow:

- **Sub-headings over bold-lead paragraphs**: a run of paragraphs each opening on a bold phrase and
  a colon (`**Some point:** and then the paragraph`) is a list of topics wearing paragraph clothing.
  Where the topics are related through the parent heading but distinct inside it, each takes a
  sub-heading at the next level, which separates them visually and indexes them; sub-headings nest
  as far as the content has levels. The bold-term form stays what _Lists_ makes it, a list item, and
  never becomes a paragraph opener.
- **Content between a parent and its first child**: a heading is never followed directly by a
  sub-heading. A heading has a topic and its children are sub-topics; the topic itself has content,
  and the children break it into finer pieces. A parent with nothing to say is a parent that should
  not exist, or one whose introduction was skipped.

  ```markdown
  <!-- Disallowed: the parent heading carries nothing of its own. -->

  ## Parent Heading

  ### Child Heading

  The child's content.

  <!-- Correct: the parent states its topic before the children divide it. -->

  ## Parent Heading

  The topic, in a paragraph of its own.

  ### Child Heading

  The child's content.
  ```

- **A group heading carries an overview**: where a heading groups sub-headings rather than carrying
  a topic of its own, its sub-headings are the members of a set, and in a file Section Structure
  holds to it, the overview the heading opens with is the set shape
  [Section Structure](./section-structure.md#a-set-is-described-listed-then-sectioned) declares.
  Section Structure states the shape once, so the two pages cannot drift apart on it, and it leaves
  the rule trees out of that shape for their size, so a group heading in a library file takes no set
  shape and is held to the rule above, that a parent has content before its first child.

Nothing checks the three heading rules today.

## Lists

A list is held to three rules:

- Three or more list-shaped items become a list, introduced with a colon
- The bold-term form is `- **Term**: description`, the description opening in lowercase
- An item that is not a full sentence takes no period

## Comparisons

A document shows a comparison across items, states, settings or kinds as a table or a diagram, never
as paragraphs. A comparison sets two or more things against the same attributes: what each does,
where it is set, who it reaches. Its form follows its shape:

- **A table**: one row per item and one column per attribute
- **A diagram**: a comparison with a shape, such as branches or states and the moves between them,
  as [Diagrams](./diagrams.md) describes

```markdown
Disallowed: three channels compared in a paragraph, so the reader builds the grid themselves.

Email is sent at once and a user can turn it off. Push is sent at once and a user cannot turn it
off. SMS is batched hourly and a user can turn it off.

Correct: the same comparison, one row per channel and one column per attribute.

| Channel | Sent           | A user can turn it off |
| ------- | -------------- | ---------------------- |
| Email   | At once        | Yes                    |
| Push    | At once        | No                     |
| SMS     | Batched hourly | Yes                    |
```

### Why a Comparison Reads Better as a Table

A paragraph that compares delivers its attributes in sequence, so a reader holding the second item
has to keep the first in memory and look back to compare the third. The grid is there anyway, in the
facts, and prose makes each reader rebuild it. A table lays the grid out once, and three readers
gain from it:

- **A reader scanning a column**: compares every item on one attribute without reading the others
- **A reader scanning a row**: has everything about one item
- **A maintainer or an agent**: finds a changed fact in one cell, where a clause buried in a
  sentence is neither easy to keep true nor addressable

### When Prose Is Still Right

The rule covers comparisons and nothing else, so prose keeps three jobs:

- **A single fact**: one item with one attribute is a sentence, and a one-row table is padding
- **Steps that run in order**: a procedure is a sequence the reader follows, not a grid they scan
- **The reason something is so**: an explanation of why carries a causal chain that a cell cannot
  hold

A paragraph that does both, explaining a reason and comparing items along the way, keeps the reason
and moves the comparison into a table beside it.

A change that edits a paragraph comparing items converts it, and a page the change does not touch is
never swept, per [Change Scope](../workflow/change-scope.md).

## Examples and Links

A document never ends by pointing at "the full example file": it carries what the reader needs.

Where a page does point elsewhere, its anchor text names the destination. A bare URL, or `here` or
`link` as anchor text, forces the reader to follow the link to learn what it is. `here` and `link`
are one defect under two words: each says that the text is clickable, which the rendering already
shows, and nothing about where it goes. The cost lands hardest where the link is read alone, in a
screen reader's list of a page's links or a skim that stops only at underlined text, where every
`here` and every `link` reads the same.

```markdown
Disallowed: Read [here](./code-examples.md#every-verdict-has-its-pair) for the pairing check, and
follow this [link](./code-examples.md#labels-name-the-verdict-and-its-reason) for its labels.

Correct: [Every Verdict Has Its Pair](./code-examples.md#every-verdict-has-its-pair) describes the
pairing check, and
[Labels Name the Verdict and Its Reason](./code-examples.md#labels-name-the-verdict-and-its-reason)
describes its labels.
```

## Placeholders and Units

A placeholder that looks like a real value gets copied as one, and a placeholder that looks like
nothing (`xxx`, `<TOKEN>`) gets searched for literally. Placeholders and units each take one form:

- **Text placeholders**: descriptive `snake_case`, as in `your_access_token_here`, for a value
  written into an example, such as a token, a key, an ID or a secret. A command or path template is
  not a value: `<name>` there marks a slot the reader fills, as in `git rebase origin/<base>`, and
  the ban on angle brackets does not reach it.
- **Number placeholders**: digits that count up, as in `1234567890123`
- **Data sizes and durations**: a space and the unit's case, as in `64 KB` and `200 ms`, with bare
  seconds written `30s`
- **Counts**: numerals, as in `8 deployments`

## File Naming

A markdown file is named in hyphen-case, like every other non-component file. The full convention,
covering components, folders and the fixed names, is argued at
`docs/wiki/practices/code-quality/code-organization/file-names.md`; the markdown clause is restated
on this page because this page's rule counterparts apply to every markdown file while file-names'
apply only to code, and the moment the name matters is the moment the file is created:

```text
Correct: docs/wiki/practices/documentation/prose-style.md
Disallowed: docs/wiki/practices/documentation/ProseStyle.md, prose_style.md
```

`README.md` and `index.md` keep their conventional names and are never renamed. Each is load-bearing
rather than descriptive: a tool or a reader is looking for that exact string, and a rename breaks
the lookup rather than improving the description.

## Tone by Division

Each division of the documentation is written in its own register:

| Where                        | Register                                                                                  |
| ---------------------------- | ----------------------------------------------------------------------------------------- |
| `wiki/practices/`            | Argued: it states the rule and makes the case                                             |
| `.rule-library/`             | Stated: the requirement, dense by form, per [Rule Library Voice](./rule-library-voice.md) |
| `wiki/reference/`            | Neutral, quotable                                                                         |
| Runbooks inside `reference/` | Terse and direct, because the reader is mid-task                                          |

Terse means short sentences rather than fragments. A reader who is mid-task is the one least able to
reconstruct a subject the writer omitted, so [Complete Sentences](./complete-sentences.md) binds a
runbook exactly as it binds an argued page.

## What a Tool Backstops and What This Page Carries

Three tools already hold the mechanical half of prose quality, and this page leaves it to them so it
does not restate what a checker decides:

| Concern                                         | Held by                               |
| ----------------------------------------------- | ------------------------------------- |
| Line wrapping at 100                            | Prettier, through `proseWrap: always` |
| Spelling                                        | CSpell                                |
| Section length ceilings                         | `yarn docs:structure:check`           |
| Voice, precision, tells, heading and list shape | This page, and review                 |

The split follows what each can read. A tool decides a question a pattern over the text answers: the
width of a line, a word the dictionary lacks, the length of a section. Voice and the AI-generated
tells are judgments about how a sentence reads, which no pattern settles, so they stay with this
page and with review. Where a style guide adopted wholesale would add rules in the tools' half, this
page gains nothing from them, which is part of why it adapts one upstream selectively rather than
adopting another.

The markdown scope is `**/*.md`. The repository holds no `.mdx` file, so a glob for one would attach
the rule to nothing, and the rule's `paths` name markdown alone beside the source files whose
comments it also reaches.

## Deliberate House Calls

Each upstream guideline in this section's list was considered and declined, because a committed
convention already decides the question the other way. Recording the declined guidelines is the
point: without this list, the next reader of the upstream source "fixes" the corpus toward Vercel's
voice:

- **Hard-wrapping**: upstream forbids it; this repository wraps prose at 100 via `.prettierrc.yaml`
  `proseWrap: always`, with GitHub-rendered bodies as the one exception
  ([PR Descriptions](../workflow/pr-descriptions.md)).
- **Heading case**: upstream wants sentence case; headings in this repository are Title Case
  throughout.
- **Direct address, contractions, the 20-word sentence cap**: these belong to Vercel's house voice,
  and this wiki argues in a declarative register. Declarative is the default rather than a ban: a
  document telling a reader to perform steps in order writes each step in the imperative and names
  the reader as `you` elsewhere, per [Complete Sentences](./complete-sentences.md).
- **Curly quotes, the `…` character, non-breaking spaces**: each is typographically nicer and
  grep-hostile in source, and a reader searching for the text they see must find it.

The comment corpus keeps the same kind of record against its own upstream, Robert C. Martin's _Clean
Code_, in [Commenting](../code-quality/style/commenting/index.md), beside the pages that decline
each position rather than on this page, because those positions are about comments, not prose.
