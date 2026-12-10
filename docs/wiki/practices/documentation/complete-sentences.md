<!-- Rule-sync: 6664b6ed30d5 -->

# Complete Sentences

This page argues why every sentence in this repository names a subject and a finite verb, and why
the four ways of omitting one are worth recognizing by name.

## Content

There is a register that documentation slides into whenever the writer is in a hurry, and it is
recognizable long before it is nameable. It reads like this:

```markdown
Disallowed: Seven containers, defined in `docker/docker-compose.yml`.
```

That line looks like information and behaves like a caption. It names a thing and never says
anything about it, so the reader has to reach up to the heading, borrow a subject from it, and
supply a verb that nobody wrote. Doing that once costs nothing. Doing it for four hundred lines is
what makes a document exhausting to read without being obviously wrong anywhere, and it is the
single clearest signal that prose was generated rather than written.

The requirement is therefore mechanical rather than stylistic: every sentence states a subject and a
finite verb. It applies to markdown pages, to comments, and to JSDoc blocks equally, because all
three are read by a person who was not there when they were written.

### What Belongs Here

This page defines a fragment, names the four shapes it takes, and sets the test that separates a
short sentence from a sentence that is missing its spine.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which words a sentence may use**: [Prose Style](./prose-style.md)
- **Whether a comment or a block should exist at all**:
  [Applications](../code-quality/style/commenting/jsdoc/applications/index.md)

## The Test Is Mechanical on Purpose

Point at the subject, then point at the verb. If you cannot point at both, the line is a fragment.

The reason to state it that way rather than as "write clearly" is that clarity is a judgment and
this is not. A writer can disagree about whether a sentence is elegant; nobody can disagree about
whether it has a verb. That makes the rule enforceable in review by a reader who has no opinion
about the writing, and it makes it checkable by the writer before anyone else sees it.

The practical version of the test is to cover the heading and read the line aloud. A complete
sentence survives that, because it carries its own subject. A fragment collapses, because the
heading was doing work the sentence was supposed to do, and a reader who arrives from a search
result or a deep link never had the heading in view in the first place.

## The Four Shapes

Fragments are not infinitely varied. Four forms account for nearly all of them, and a writer who can
name the four stops producing them, because the naming is what turns an instinct into a check. The
four are:

1. **The verbless label**: a noun phrase that ends in a period
2. **The orphaned participle**: a participle opening a sentence with no subject
3. **The appositive dump**: a noun phrase joined to a list by an em dash, neither half with a verb
4. **The dangling continuation**: a subordinate clause standing alone

### The Verbless Label

A verbless label is a noun phrase that ends in a period:

```markdown
Disallowed: Seven containers, defined in `docker/docker-compose.yml`.

Correct: This repository runs seven containers, each of which is defined in
`docker/docker-compose.yml`.
```

The rewrite is longer, and that is the trade the rule is making. What the extra words buy is a line
that means the same thing when it is quoted in a pull request, read on its own in a search result,
or encountered by someone who scrolled past the heading.

### The Orphaned Participle

An orphaned participle opens on `Organized`, `Defined`, `Built`, `Adapted`, `Written` or `Taken`,
and never names what is being organized or defined:

```markdown
Disallowed: Organized by the symptom rather than by the cause, because the symptom is what a reader
arrives with.

Correct: This page is organized by symptom rather than by cause, because the symptom is what a
reader arrives with.
```

The orphaned participle is the most common of the four in this repository's own history, because it
is the natural way to write the first line under a heading: the heading said what the thing is, so
the sentence starts describing it. The fix is almost always the two words `This page`,
`This section` or `The script`.

### The Appositive Dump

An appositive dump joins a noun phrase to a list with an em dash:

```markdown
Disallowed: Failures from the tooling itself — the wrong Node version, an outdated Yarn, or a
command run from the wrong directory.

Correct: This section covers the failures that come from the tooling itself, such as a wrong Node
version, an outdated Yarn installation, or a command that ran in the wrong directory.
```

The em dash is what disguises the appositive dump. It creates a rhythm that feels like a sentence in
two halves, which hides that neither half of the line has a verb, so the dash is joining two
fragments rather than two clauses.

### The Dangling Continuation

A dangling continuation is a subordinate clause standing alone, usually opening on `Because`,
`Which`, `So that`, `Except` or `Unless`:

```markdown
Disallowed: The seed writes nothing without its variable. Which is the usual reason it appears to
have run.

Correct: The seed writes nothing without its variable, which is the usual reason it appears to have
run.
```

A dangling continuation can be deliberate, written for emphasis. The emphasis is real and the cost
is that the line cannot be quoted, excerpted or translated without carrying the sentence before it,
so the clause is rejoined to the one it belongs to.

## An Enumeration Says Something About What It Lists

The verbless label, the orphaned participle, the appositive dump and the dangling continuation are
all sentences missing a part. An enumeration with no claim attached is a sentence missing a point,
and it survives the repair that fixes the others.

```markdown
Disallowed: Installing the dependencies, compiling the shared libraries and writing the environment
files.
```

That line is a fragment, so the orphaned-participle rule already rejects it. Bolt a subject and a
verb onto the front and the real defect is still there:

```markdown
Disallowed, even with a subject bolted on: This section covers installing the dependencies,
compiling the shared libraries and writing the environment files.

Correct: This section of the documentation describes how to install the dependencies, compile the
shared libraries and write the environment files, in the order a first run needs them.
```

A list of nouns is not a statement about those nouns. `apple, pear, blueberry` names a set and
attaches no claim to it, and a reader cannot tell whether the document performs the items, describes
them, forbids them or merely mentions them in passing. `covers` is the tell: it is a verb that
asserts nothing, chosen because a real one would have required deciding what the section actually
does.

So say what the document does with the list. What it describes, what order it puts the items in,
what they produce together, or why they are grouped at all: any of those is a claim, and a claim is
what makes the sentence worth the line it occupies.

## A Sentence Does Not Point Outside Itself

`here`, `this`, `that`, `these`, `them` and `above` borrow their meaning from something the reader
is assumed to have just read. A reader who arrived from a search result, a deep link or a
cross-reference read none of it, and on a reference page that is most readers.

```markdown
Disallowed: Run every command here from the root of the clone.

Correct: Run every command in this section from the root of the cloned repository.
```

The word to distrust is the one that would still parse if the paragraph above it were deleted, while
meaning something different. `this section` and `this page` survive that test, because the section
and the page travel with the sentence wherever it is read. `here`, `the clone` and `them` do not,
because each names something only the previous paragraph established.

A sentence borrowing its subject is the same defect [Section Structure](./section-structure.md)
rules on for headings, reached from the sentence side. A heading is always read without its context;
a sentence is read without its context whenever a reader arrives from a search result or a link, so
the difference is one of degree.

## Brevity Is Not a License

The obvious objection is that some documents are supposed to be terse, and a runbook read mid-task
should not be padded with subjects and verbs the reader can infer. The objection has the argument
backwards. A reader who is mid-task, debugging something at the moment they reach the line, is
precisely the reader least able to reconstruct a subject the writer left out.

Terseness is achieved with short sentences rather than with fragments. "This page lists the ports"
is four words and a complete thought; "The ports, by service" is four words and a caption.

Three constructions are genuinely not prose, and each stays as it is:

1. **A list item that is not a sentence** takes no period, and [Prose Style](./prose-style.md) sets
   that form.
2. **A table cell** carries a value rather than prose, so it is written as a value.
3. **A heading** is a label by design, and it is the one place a noun phrase is correct.

Everything outside those three is prose, and prose is written in sentences.

## Second Person Belongs to Instructions

Whether a document addresses its reader as `you` settles the same way, by asking who the subject of
each sentence is. Where a document tells a reader to perform steps in order (a getting-started
sequence, a runbook, a protocol a person carries out), the reader genuinely is the subject. A step
is written in the imperative, whose subject is the reader, understood, so the step is complete as it
stands. A sentence about the reader that is not a step names them as `you`, because the third person
turns the reader into someone else:

```markdown
Correct, in a step-by-step sequence: Once the containers report healthy, seed the database.

Correct, in a step-by-step sequence: The seed prints each table's row count, so you can tell when it
has finished.

Disallowed, in a step-by-step sequence: Once the containers report healthy, the developer can seed
the database.
```

Every other document is declarative, and its subject is the thing being described rather than the
person reading about it:

```markdown
Correct, in a reference page: The seed scripts connect through the shared data-source configuration.

Disallowed, in a reference page: You will find that the seed scripts connect through the shared
data-source configuration.
```

The Deliberate House Calls in [Prose Style](./prose-style.md) record that the wiki takes no
_mandatory_ `you`. That house call is a statement about the declarative register being the default,
and it was never a ban: an instruction addressed to nobody is how a sequence of steps ends up
written as a list of nouns.

## Applying the Convention

Nothing checks this rule, because no linter parses English well enough to tell a fragment from a
short sentence without a parser and a great many false positives. The test is applied while the
sentence is being written, which is the only place it is cheap.
