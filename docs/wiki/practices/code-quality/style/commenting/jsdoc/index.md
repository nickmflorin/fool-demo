# JSDoc

This module governs code documentation in TypeScript and JavaScript: which declarations earn a
block, what belongs inside one, and the shape it takes. A JSDoc block is a **doc**, not a comment.
[Commenting](../index.md) fixes the terminology, and this module uses it strictly throughout.

## Sections

1. [What a Block Says](./content.md): The what and the why a block carries, the how it never
   carries, the test that separates a real rationale from prose restating the code, and the bars
   against a block that goes stale or is only approximately true
2. [Applications](./applications/index.md): The taxonomy of every place a block can attach, and for
   each leaf its two thresholds, reader, opening and tags
3. [Format](./format.md): The block's shape, covering its delimiters, the tag vocabulary and its
   order, and the bare block that a non-JSDoc comment uses instead
4. [Extraction](./extraction/index.md): The move that takes an explanation off an inline comment and
   onto a declaration built to carry it

## Structure

Child modules at this level are `[practice]/`, one per documentation practice that takes more than a
single page to state. A further case of a practice already here is a page inside it, never a sibling
at this level.

## Content

This module governs a different artifact from its sibling page,
[Comments and Deferred Work](../comments.md), not a dialect of the same one. A doc is attached to a
declaration and read by tooling; a comment is attached to nothing and read by whoever scrolls past.
Comments and Deferred Work governs the second and stops there, so its central rule (record the why,
never the what) does not reach a doc, whose opening sentence **is** the what and is required.

Four requirements a doc shares with a comment, because their subject is prose in a source file
rather than the comment form, are stated in this module rather than inherited from Comments and
Deferred Work: nothing that goes stale without a code change, no external references, and the
requirement that a description of behavior be exactly true, in [What a Block Says](./content.md),
and the 100-character limit, in [Format](./format.md). A write whose only prose is a doc is held on
this module and not on that page.

The requirement that a description of behavior be exactly true costs more on a doc than on a
comment. A comment that is approximately true misleads whoever scrolls past it; a doc that is
approximately true is surfaced on hover at every use site, so the same imprecision reaches every
caller.

What TypeScript and JavaScript add is somewhere better to put an explanation than beside the code: a
declaration the compiler checks, the editor surfaces on hover, and the linter holds to a format.
Once that exists, "extract instead of commenting" stops being advice and becomes the requirement.
The move it names is a conversion, turning a comment into a doc, rather than a relocation of the
same artifact.

### What Belongs Here

This module holds everything about a `/** */` block attached to a TypeScript or JavaScript
declaration: whether it should exist, what it may say, and how it is written. It also holds the
extraction move that is the alternative to writing an inline comment at all.

### What Does Not

Four neighboring subjects have pages of their own:

- **When a comment is justified, what it may contain and where deferred work goes**:
  [Comments and Deferred Work](../comments.md)
- **The terminology dividing the two artifacts**: [Commenting](../index.md)
- **How a Markdown page is structured**: [documentation/](../../../../documentation/index.md)
- **The ESLint disable directive**: [ESLint](../../../guardrails/eslint.md)

## Four Questions, Four Pages

The pages divide on the four questions asked about a block, in the order they come up while writing
one:

| The question                                               | Answered by                             |
| ---------------------------------------------------------- | --------------------------------------- |
| Should this be a declaration rather than a comment at all? | [Extraction](./extraction/index.md)     |
| Does this declaration earn a block?                        | [Applications](./applications/index.md) |
| What may the block say?                                    | [What a Block Says](./content.md)       |
| What does the block look like?                             | [Format](./format.md)                   |

The order matters more than the split does. Extraction comes first because it can remove the
question entirely: an explanation that belongs on a name is not a block decision, and asking whether
to document a line is the wrong question when the line should have been a declaration. Applications
comes second because a block that has not earned its place is not improved by being well written.
Only then do content and format apply, and they apply to a block that has already survived the two
questions that come before them.

Reading the pages out of order is how the two recurring failures happen. A carefully formatted block
on a declaration that should never have carried one is a format answer to an applications question,
and an elegantly named constant extracted purely so it can hold a block that says nothing is an
extraction answer to the same question.

## One Invariant Across Every Page

The threshold a declaration is held to varies, and [Applications](./applications/index.md) exists
because it varies a great deal (a member of a type and a React component sit at opposite ends of
it). One thing does not vary at any point on that scale:

**A block never says how.** The ban holds alike for an exported function, a widely consumed type and
a class at the centre of a module. A description of the mechanism (what the unit holds, what it
calls, what happens when it runs, how its pieces relate) is disallowed at every threshold, because
the mechanism is on the screen directly below the block and the block is a second copy of it that
nothing keeps true.

The what and the why are what a block carries, and only the why's bar moves. That is the single
sentence the whole module expands: [What a Block Says](./content.md) defines the three terms and
gives the test that tells a real why from an impostor, and [Applications](./applications/index.md)
sets how high the bar sits for each kind of declaration.
