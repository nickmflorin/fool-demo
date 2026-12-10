---
description:
  'Every sentence names a subject and a finite verb; a verbless label, an orphaned participle, an
  appositive dump or a dangling continuation is a fragment and is rewritten'
paths:
  - '**/*.md'
  - '**/*.<js-ts>'
  - '**/*.<yaml>'
  - '**/*.sh'
select:
  acts: ['fence', 'design-document']
  exclude: ['<generated-file>']
  anticipates:
    - '**/*.py'
    - '**/*.toml'
    - '**/*.sql'
    - '**/Dockerfile'
    - '<folder-group>/**/*.<stylesheet>'
  text: ['comment', 'jsdoc']
binds:
  contexts:
    - 'main'
    - 'prose-writer'
    - 'references-sweeper'
    - 'rules-condenser'
    - 'comment-judge'
    - 'jsdoc-rewriter'
    - 'prose-rewriter'
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.prose', 'documentation.comments', 'documentation.jsdoc']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/complete-sentences.md -->

# Complete Sentences

Every sentence in this repository states a subject and a finite verb, in every markdown document,
comment and JSDoc block. Terseness is no exception: a brief page is written in short complete
sentences rather than in labels.

## The Test

Point at the subject, then point at the verb. If you cannot point at both, the line is a fragment
and is rewritten rather than defended. Read it aloud with the heading above it covered: a fragment
stops making sense, because the heading carried the subject.

- **Point at the subject, then at the verb, and rewrite a line where you cannot point at both,
  rather than defending it.**
- **Read a line aloud with the heading above it covered, because a fragment stops making sense when
  the heading that carried its subject is hidden.**

## The Four Shapes

Fragments take four forms:

1. The verbless label: a noun phrase that ends in a period
2. The orphaned participle: a participle opening a sentence with no subject
3. The appositive dump: a noun phrase joined to a list by an em dash, neither half with a verb
4. The dangling continuation: a subordinate clause standing alone

- **Rewrite every fragment of these four forms (the verbless label, the orphaned participle, the
  appositive dump and the dangling continuation) as a complete sentence.**

### The Verbless Label

A verbless label is a noun phrase that ends in a period.

```markdown
Disallowed: Seven containers, defined in `docker/docker-compose.yml`.

Correct: This repository runs seven containers, each of which is defined in
`docker/docker-compose.yml`.
```

### The Orphaned Participle

An orphaned participle is a sentence opening on a participle (`Organized`, `Defined`, `Built`,
`Adapted`, `Written`, `Taken`) that never states the subject it modifies.

```markdown
Disallowed: Organized by the symptom rather than by the cause, because the symptom is what a reader
arrives with.

Correct: This page is organized by symptom rather than by cause, because the symptom is what a
reader arrives with.
```

### The Appositive Dump

An appositive dump is a noun phrase joined to a list with an em dash, where neither half carries a
verb.

```markdown
Disallowed: Failures from the tooling itself — the wrong Node version, an outdated Yarn, or a
command run from the wrong directory.

Correct: This section covers the failures that come from the tooling itself, such as a wrong Node
version, an outdated Yarn installation, or a command that ran in the wrong directory.
```

### The Dangling Continuation

A dangling continuation is a subordinate clause standing alone, usually opening on `Because`,
`Which`, `So that`, `Except` or `Unless`. It is joined back to the clause it belongs to.

```markdown
Disallowed: The seed writes nothing without its variable. Which is the usual reason it appears to
have run.

Correct: The seed writes nothing without its variable, which is the usual reason it appears to have
run.
```

## An Enumeration Says Something About What It Lists

A list of things is not a statement about them: the sentence says what the document does with the
list.

```markdown
Disallowed: Installing the dependencies, compiling the shared libraries and writing the environment
files.

Correct: This section of the documentation describes how to install the dependencies, compile the
shared libraries and write the environment files.
```

Bolting a verb onto the front does not fix it: "This section covers installing the dependencies,
compiling the shared libraries and writing the environment files" is complete and still says nothing
the heading did not, because `covers` is not a claim. Say what the list is: what the document
describes, what order it puts the items in, what they produce, or why they are grouped.

- **Say what the document does with a list of things, since a list is not a statement about them.**
- **Say what the list is: what the document describes, what order it puts the items in, what they
  produce, or why they are grouped.**

## A Sentence Does Not Point Outside Itself

`here`, `this`, `that`, `these`, `them` and `above` borrow their meaning from text the reader may
never have read.

```markdown
Disallowed: Run every command here from the root of the clone.

Correct: Run every command in this section from the root of the cloned repository.
```

Distrust a word that would still parse with the paragraph above it deleted, while meaning something
different. `this section` and `this page` are fine, because they travel with the sentence; `here`,
`the clone` and `them` are not. The heading-level form of the defect is
`docs/wiki/practices/documentation/section-structure.md`.

- **Never let a sentence point outside itself with `here`, `this`, `that`, `these`, `them` or
  `above`, words that borrow their meaning from text the reader may never have read.**
- **Distrust a word that would still parse with the paragraph above it deleted, while meaning
  something different.**

## Brevity Is Not a License

A runbook, a table cell, a heading and a commit subject may be short, and none may be a fragment
where a sentence belongs; "the reader is mid-task" is never the reason one is.

Three constructions are not fragments, and each of them stays:

1. **A list item that is not a sentence takes no period**, and
   `docs/wiki/practices/documentation/prose-style.md` sets that form.
2. **A table cell carries a value rather than prose, so it is written as a value.**
3. **A heading is a label by design**, and it is the one place a noun phrase is correct.

- **Write everything outside those three constructions in sentences, because it is prose.**
- **Never defend a fragment in a runbook, a table cell, a heading or a commit subject by saying the
  reader is mid-task.**

## Second Person Belongs to Instructions

Where a document tells a reader to perform steps in order, such as a getting-started sequence, a
runbook, or a protocol a person carries out, the reader is the subject:

- **Each step is an imperative, per `docs/wiki/practices/documentation/prose-style.md`.** Its
  subject is the reader, understood, so the step is complete.
- **A sentence about the reader that is not a step names them as `you`, never in the third person.**

Every other document is written in a declarative register, where the subject is the thing being
described rather than the person reading about it:

- **Write every other document in a declarative register, where the subject is the thing being
  described rather than the person reading about it.**

```markdown
Correct, in a step-by-step sequence: Once the containers report healthy, seed the database.

Correct, in a step-by-step sequence: The seed prints each table's row count, so you can tell when it
has finished.

Disallowed, in a step-by-step sequence: Once the containers report healthy, the developer can seed
the database.

Correct, in a reference page: The seed scripts connect through the shared data-source configuration.

Disallowed, in a reference page: You will find that the seed scripts connect through the shared
data-source configuration.
```

## Applying the Convention

Nothing checks any of this. The test is applied while the sentence is written, and a fragment that
reaches review is a defect in the writing.

- **Apply the test while the sentence is written.**
