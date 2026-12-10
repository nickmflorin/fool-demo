# Applications

This module answers whether a declaration earns a block, and how the block is then framed, per kind
of declaration rather than in general. The same sentence that is required documentation on a member
of a type is noise on a component, and a single rule covering both can only be written loosely
enough to be useless.

## Sections

1. [record-types](./record-types.md): Interfaces, object type aliases and decorated classes, read as
   data shapes, behavioral contracts and component props, each with its members
2. [types](./types.md): Enums and their members, unions, aliases of primitives, named function
   types, generic utilities and type parameters
3. [values](./values.md): Module-scope constants, schemas, class lists and the variables inside a
   body
4. [functions](./functions.md): Plain functions, type guards and assertions, hooks, exports whose
   name a framework dictates, overloads, and the parameter and return tags
5. [classes](./classes.md): The class itself, its constructor, its own and implementing methods,
   accessors, properties and static members
6. [components](./components.md): The React component, the one leaf whose why is filtered twice
7. [file](./file.md): The block at the top of a file, attached to no declaration
8. [script](./script.md): The block at the top of a file that runs as a command, which it always
   carries

## Content

The invariants live in the pages beside this module: a block never says how, and a block has one
shape. This module is where the variation lives: two thresholds, a taxonomy of every place a block
can attach, and a fixed set of criteria every leaf of that taxonomy answers for itself.

### What Belongs Here

This module sets the two thresholds and how reach splits a leaf, holds the taxonomy with its codes
and paths and the rules for filing a declaration into it, states what is never an application, and
fixes the criteria every leaf answers. Its child pages carry one section per node of the taxonomy,
holding those answers.

### What Does Not

Three neighboring subjects have pages of their own:

- **The how a block never carries, and the test that catches it**:
  [What a Block Says](../content.md)
- **Delimiters, tag syntax and line length**: [Format](../format.md)
- **Whether the explanation should have become a declaration rather than a block at all**:
  [Extraction](../extraction/index.md)

## Two Thresholds, Not One

A block carries at most two things (the what and the why), and they are earned separately. Every
leaf therefore states **two** thresholds, and the pair decides both whether a block exists and what
it may contain. Each threshold answers a question of its own:

| The threshold | Answers                                                     |
| ------------- | ----------------------------------------------------------- |
| **What**      | May the what be written on its own, and what earns it       |
| **Why**       | How far outside the code the justification has to come from |

Collapsing the two into one ladder is a defect. "A what where the name does not carry it" and "a why
from outside the code" are answers to different questions, and stacking them makes the higher rung
look like it demands the lower one when it in fact **withdraws** it.

Read the pair as a coordinate. `public-surface` + `repository` means a what may stand alone here,
and any why written beside it must clear the repository boundary. `why-bound` + `repository` means
no block exists at all unless a why clears that boundary, and the what is then written only to
introduce it.

### The What Threshold Is a Trigger, Not a Level

The four values are not a scale, and nothing is gained by ranking them. Each names **what earns a
standalone what**, and a leaf takes exactly one:

| Value                | A what may stand alone                                               |
| -------------------- | -------------------------------------------------------------------- |
| **`name-gap`**       | Where the name and the type leave the meaning open                   |
| **`public-surface`** | Because the reader cannot see the body, whatever the name's quality  |
| **`why-bound`**      | Never; the what exists only to open a block a why has already earned |
| **`none`**           | Never, and no why qualifies either; the declaration carries no block |

The line between the first two is **parts against wholes**. A part (a member, a parameter, an enum
case) is met alongside its neighbors in a list the reader is already scanning, so a description
earns its place only by saying something the name does not. A whole that a module exports (a
function, a class, a type, a contract's method) is met by someone who has the name and the signature
and no body at all, so a description of what it does is worth writing even where the name is good.

`name-gap` is also where a **default** is documented. A default applied inside a body is invisible
from the declaration, which is exactly a gap the name and the type leave open.

One floor holds under `name-gap`, `public-surface` and `why-bound` alike, and it is what stops
`public-surface` from permitting anything at all: a description that only restates what the
declaration already says is noise wearing the costume of diligence. The linter agrees: it fails
`jsdoc/informative-docs` at `error`, the rule aimed precisely at documentation written because
documentation seemed due.

### A Permitted What Is a Ceiling, Not an Invitation

`name-gap` and `public-surface` say a what **may** stand alone. Neither says a block should then be
completed with a why, and reading them that way is the most common route to an over-written block:
the author establishes that a sentence is allowed, writes it, and then supplies a second paragraph
because the block looks unfinished with one.

The two thresholds are answered independently and in either order. A block whose what is permitted
and whose why does not clear the boundary is **one sentence**, and it is finished. Adding a why that
fails the why threshold does not improve it; it replaces a correct block with a wrong one, and the
whole thing goes rather than the paragraph alone. [What a Block Says](../content.md) sets out why
the what does not survive the why's removal.

```typescript
// Correct: the what is permitted and there is no why from outside the code, so the block stops.
/**
 * Loads the calling subscriber's saved responses, newest first.
 */
```

```typescript
// Disallowed: the second paragraph was written because one sentence looked thin. It restates the
// signature and the body, so the block is now narration with a correct opening line.
/**
 * Loads the calling subscriber's saved responses, newest first.
 *
 * The query filters by subscriber and orders by creation date descending, returning an empty array
 * when the subscriber has saved nothing.
 */
```

### A Description That Restates the Name Is Deleted

The floor under every threshold, stated once and worth stating plainly: **a description that only
restates what the declaration already says is deleted, not improved.** It is the single most common
defect in generated documentation, because a model asked to document a declaration will describe the
declaration, and the result reads as diligence.

`jsdoc/informative-docs` catches it at `error`, and it is the one rule in
`tooling/eslint/src/configs/base/jsdoc.mjs` aimed precisely at this. It is not a style preference
with a linter attached; the linter is the reason the rule can be stated absolutely.

```typescript
// Disallowed: each says what its own name says, and each fails `jsdoc/informative-docs`.
/**
 * The item's id.
 */
readonly itemId: string;

/**
 * Formats a name.
 */
const formatName = (name: string): string => {
  /* ... */
};

/**
 * Defines the props for SittingSummary.
 */
interface SittingSummaryProps {}
```

The repair is deletion. A restating block is not a draft to be expanded (expanding it is how it
becomes a restating block with narration under it), and the declaration it sits on is documented
correctly by having no block at all.

### The Why Threshold Is a Radius

The why threshold names the **boundary the justification must clear**. This one is a genuine scale,
and it is checkable by the deletion test: remove everything inside the boundary and ask whether the
sentence could still be known. Three radii make up the scale, from the narrowest to the widest:

| Value             | The why must not be derivable from | It may still be about        |
| ----------------- | ---------------------------------- | ---------------------------- |
| **`declaration`** | This declaration and its own body  | Other code in the repository |
| **`file`**        | Anything in this file              | Other files and packages     |
| **`repository`**  | Any code in the repository         | Only the world outside it    |

**Every leaf in this module that admits a why currently sits at `repository`**, which is the
strictest radius and the one
[The Why Comes From Outside the Code](#the-why-comes-from-outside-the-code) argues in full. The two
narrower radii are defined so the scale means something and so a leaf can be moved deliberately
rather than by loosening the prose. The two comment leaves of
[Stylesheet Applications](../../stylesheets/applications.md) sit at `declaration`.

### Reach Is a Leaf, Not a Modifier

Reach (exported against module-local, public against private) changes both thresholds, and it
changes them differently for different kinds. It is therefore a **level of the taxonomy** rather
than a modifier applied on top of one, and a leaf whose thresholds vary by reach splits into
`exposed` and `internal` children that each state their own pair. Two reaches cover every
declaration:

| Reach          | Covers                                         | Who meets the name without the body        |
| -------------- | ---------------------------------------------- | ------------------------------------------ |
| **`exposed`**  | Exported, or a public class member             | Anyone importing it or holding an instance |
| **`internal`** | Module-local, or a private or protected member | A reader already in the file               |

`protected` folds into `internal` because a subclass author is reading the class, and every rule
that separates the two says the same thing twice.

Only the ten leaves whose thresholds actually move are split. A member of a record type is met at
every use of its type and has no body at any reach; a component's surface is its props however
widely it is exported. Those state one pair and carry no children, rather than growing a split whose
two halves would be identical.

## The Taxonomy

The tree in this section draws every place a block can attach. A name with a trailing slash is a
**category**: it groups the nodes beneath it and is not itself an application. A name without one is
a **leaf**: a place a block can attach, and the unit every rule in this module is stated for.

```text
.
├── record-types/
│   ├── data-shapes/
│   │   ├── self
│   │   └── members
│   ├── behavioral-contracts/
│   │   ├── self
│   │   ├── methods
│   │   └── properties
│   └── component-props/
│       ├── self
│       ├── callbacks
│       └── properties
├── types/
│   ├── enums/
│   │   ├── self
│   │   └── members
│   ├── unions
│   ├── primitive-aliases
│   ├── function-types
│   ├── utility-types
│   └── type-parameters
├── values/
│   ├── constants/
│   │   ├── exposed
│   │   └── internal
│   ├── schemas/
│   │   ├── exposed
│   │   └── internal
│   ├── class-lists
│   └── local-variables
├── functions/
│   ├── plain/
│   │   ├── exposed
│   │   └── internal
│   ├── type-guards-assertions/
│   │   ├── exposed
│   │   └── internal
│   ├── hooks/
│   │   ├── exposed
│   │   └── internal
│   ├── framework-contract-exports
│   ├── overloads/
│   │   ├── exposed
│   │   └── internal
│   └── parameters-return
├── classes/
│   ├── self
│   ├── constructor
│   ├── methods/
│   │   ├── own/
│   │   │   ├── exposed
│   │   │   └── internal
│   │   └── implementing
│   ├── accessors/
│   │   ├── exposed
│   │   └── internal
│   ├── properties/
│   │   ├── exposed
│   │   └── internal
│   └── static-members/
│       ├── exposed
│       └── internal
├── components
├── file
└── script
```

The first cut is by **role**, not by keyword, because the keyword is a poor predictor of what a
block can add. A class whose members are all decorated fields (a TypeORM entity, a GraphQL object
type) has no body for a block to compete with and reads exactly like an interface, so it is filed as
one. An `interface` whose members are methods is a contract for implementers, and its reader is
choosing or writing an implementation rather than handling data. The three record-type roles differ
in who reads them, and that is what the block is written for.

### Codes and Paths

Every node (category or leaf) has a **code**: lowercase, hyphen-separated, one segment of the tree.
Every node also has a **path**: its codes from the root, joined with `|`. The path is the node's
identity everywhere it is referred to, in a heading, a review comment, a lint message or a
cross-reference from another page.

```text
Correct: the code is one hyphenated segment, and the path joins the codes on the way to it.
  type-guards-assertions          functions|type-guards-assertions
  self                            record-types|data-shapes|self
  file                            file

Disallowed: spaces or capitals in a code, or a path that drops a segment.
  Type Guards and Assertions      functions|type guards
  self                            data-shapes|self
```

A leaf coded `self` is the category's own declaration: the interface, as opposed to its members, or
the class, as opposed to its methods. The code repeats across categories and the path is what
distinguishes them, which is why a heading always carries the path and never the bare code.

### The Documents Mirror the Tree

The pages of this module map onto the taxonomy one to one, and in both directions:

- **Every category is a section, and every child of it is a subsection inside that section**, down
  to the leaves. A leaf is the deepest heading on its path, and there is no heading in these pages
  that is not a node of the tree.
- **A top-level category is a file** named for its code (`record-types.md`). A deeper category or a
  leaf may become a file of its own when it outgrows a section, named for its code and placed inside
  a directory named for its parent, so the location on disk restates the path. The parent's section
  then links to the file where the subsection would have been.
- **Every heading is a title, then the node's code and path in parentheses**, so a section is
  locatable by its name, its code or its path. The title is the node in words (`Plain Functions`,
  `The Enum Itself`), and the parenthetical is what a search for either identifier lands on:

```markdown
## Data Shapes (code = `data-shapes`, path = `record-types|data-shapes`)

### The Data Shape Itself (code = `self`, path = `record-types|data-shapes|self`)
```

Adding a node to the tree therefore means adding a section, and finding a section with no node in
the tree means one of the two is wrong.

### The Registry

A leaf's pair of thresholds is its summary and the leaf's section carries the argument, so the
registry lists every leaf with its pair and the page that holds its section:

| Path                                             | What             | Why        | Page                              |
| ------------------------------------------------ | ---------------- | ---------- | --------------------------------- |
| `record-types\|data-shapes\|self`                | `public-surface` | repository | [record-types](./record-types.md) |
| `record-types\|data-shapes\|members`             | `name-gap`       | repository | [record-types](./record-types.md) |
| `record-types\|behavioral-contracts\|self`       | `public-surface` | repository | [record-types](./record-types.md) |
| `record-types\|behavioral-contracts\|methods`    | `public-surface` | repository | [record-types](./record-types.md) |
| `record-types\|behavioral-contracts\|properties` | `name-gap`       | repository | [record-types](./record-types.md) |
| `record-types\|component-props\|self`            | `why-bound`      | repository | [record-types](./record-types.md) |
| `record-types\|component-props\|callbacks`       | `name-gap`       | repository | [record-types](./record-types.md) |
| `record-types\|component-props\|properties`      | `name-gap`       | repository | [record-types](./record-types.md) |
| `types\|enums\|self`                             | `public-surface` | repository | [types](./types.md)               |
| `types\|enums\|members`                          | `name-gap`       | repository | [types](./types.md)               |
| `types\|unions`                                  | `public-surface` | repository | [types](./types.md)               |
| `types\|primitive-aliases`                       | `public-surface` | repository | [types](./types.md)               |
| `types\|function-types`                          | `public-surface` | repository | [types](./types.md)               |
| `types\|utility-types`                           | `public-surface` | repository | [types](./types.md)               |
| `types\|type-parameters`                         | `name-gap`       | repository | [types](./types.md)               |
| `values\|constants\|exposed`                     | `public-surface` | repository | [values](./values.md)             |
| `values\|constants\|internal`                    | `why-bound`      | repository | [values](./values.md)             |
| `values\|schemas\|exposed`                       | `public-surface` | repository | [values](./values.md)             |
| `values\|schemas\|internal`                      | `why-bound`      | repository | [values](./values.md)             |
| `values\|class-lists`                            | `why-bound`      | repository | [values](./values.md)             |
| `values\|local-variables`                        | `why-bound`      | repository | [values](./values.md)             |
| `functions\|plain\|exposed`                      | `public-surface` | repository | [functions](./functions.md)       |
| `functions\|plain\|internal`                     | `why-bound`      | repository | [functions](./functions.md)       |
| `functions\|type-guards-assertions\|exposed`     | `public-surface` | repository | [functions](./functions.md)       |
| `functions\|type-guards-assertions\|internal`    | `why-bound`      | repository | [functions](./functions.md)       |
| `functions\|hooks\|exposed`                      | `public-surface` | repository | [functions](./functions.md)       |
| `functions\|hooks\|internal`                     | `why-bound`      | repository | [functions](./functions.md)       |
| `functions\|framework-contract-exports`          | `why-bound`      | repository | [functions](./functions.md)       |
| `functions\|overloads\|exposed`                  | `public-surface` | repository | [functions](./functions.md)       |
| `functions\|overloads\|internal`                 | `why-bound`      | repository | [functions](./functions.md)       |
| `functions\|parameters-return`                   | `name-gap`       | repository | [functions](./functions.md)       |
| `classes\|self`                                  | `public-surface` | repository | [classes](./classes.md)           |
| `classes\|constructor`                           | `why-bound`      | repository | [classes](./classes.md)           |
| `classes\|methods\|own\|exposed`                 | `public-surface` | repository | [classes](./classes.md)           |
| `classes\|methods\|own\|internal`                | `name-gap`       | repository | [classes](./classes.md)           |
| `classes\|methods\|implementing`                 | `none`           | -          | [classes](./classes.md)           |
| `classes\|accessors\|exposed`                    | `name-gap`       | repository | [classes](./classes.md)           |
| `classes\|accessors\|internal`                   | `why-bound`      | repository | [classes](./classes.md)           |
| `classes\|properties\|exposed`                   | `name-gap`       | repository | [classes](./classes.md)           |
| `classes\|properties\|internal`                  | `why-bound`      | repository | [classes](./classes.md)           |
| `classes\|static-members\|exposed`               | `public-surface` | repository | [classes](./classes.md)           |
| `classes\|static-members\|internal`              | `name-gap`       | repository | [classes](./classes.md)           |
| `components`                                     | `why-bound`      | repository | [components](./components.md)     |
| `file`                                           | `why-bound`      | repository | [file](./file.md)                 |
| `script`                                         | `public-surface` | repository | [script](./script.md)             |

`classes|methods|implementing` is the one leaf at `none`: a method written to satisfy a contract is
documented on the contract, at `record-types|behavioral-contracts|methods`, and a block on the
implementation is a second copy. It stays in the tree because a reader meeting that method needs to
find the answer, and the answer is a redirect.

Read the `why-bound` rows together and the pattern is the point: a private helper, a module-local
constant, a component and a file all reach the same coordinate. What separates them is not the
threshold but which declaration the why is allowed to attach to, which
[A Block Attaches to the Narrowest Thing It Is About](#a-block-attaches-to-the-narrowest-thing-it-is-about)
decides.

### Filing the Ambiguous Cases

A taxonomy that claims to place any declaration has to say where the edge cases go, or two readers
file the same declaration differently:

- **A function that returns JSX, or is typed as a component, is `components`.** It is never a
  function, however it is declared.
- **A class whose members are decorated fields and nothing else is `record-types|data-shapes`.** An
  ORM entity, a GraphQL object type and a GraphQL input type all land there. A class with a method
  of its own is `classes`.
- **An arrow function assigned to a constant is `functions`.** `const load = async () => …` is filed
  by what it is, not by the keyword that binds it.
- **A schema constant is `values|schemas`, and the type inferred from it is not an application.**
  The block goes on the schema once; `type Experience = z.infer<typeof ExperienceSchema>` gets
  nothing.
- **A function-typed member of component props is `record-types|component-props|callbacks`; one on a
  behavioral contract is `record-types|behavioral-contracts|methods`.** The type containing an arrow
  settles nothing; the role of the enclosing record does.
- **A method a class writes to satisfy a contract is `classes|methods|implementing`**, and its block
  lives on the contract. The class's own methods are the ones with no counterpart on an interface or
  an abstract parent. An override that changes what a caller may rely on has a counterpart in name
  only, makes a promise of its own, and is filed at `classes|methods|own|exposed`.
- **A hook is `functions|hooks` however it is exported**, and a module-local one takes the reach
  shift like any other function.
- **A file that runs as a command is `script`, and every other file is `file`.** What decides it is
  whether a person, a manifest script or a `bin` runs the file, never the directory it sits in: a
  shared CLI helper beside the commands in `scripts/` is `file`, because nothing runs it.

## What Is Never an Application

The taxonomy is complete only if what it leaves out is stated, so a reader who cannot find their
construct knows it is excluded rather than missing. None of the following carries a block:

- **An import, an export statement or a re-export**: a barrel file is a list of them and gets
  nothing, including at the file level.
- **A statement inside a body**: a `/** */` on one is an inline comment whatever its syntax, and
  [Extraction](../extraction/index.md) is the move that gives it a declaration to attach to.
- **A property of an object literal**: nothing surfaces it at a use site, and the reasoning is in
  [What a Block Says](../content.md). A declaration object is the exception that page sets out: a
  typed factory turns each of its keys into a named member, filed at
  `record-types|data-shapes|members`.
- **A variant of a union**: the union is the declaration, and is documented as one.
- **A JSX element or attribute**: the class-list case is
  [Class Lists](../extraction/class-lists.md), and the general case is the same extraction move.
- **A re-exported name**: an `export { thing } from './thing'` line documents nothing, and the block
  belongs on the declaration the name came from.
- **A test or describe title**: a title states the behavior under test and carries nothing else, and
  [External References](../../../../external-references.md) owns the argument.

## Every Leaf Answers the Same Criteria

A leaf carries more than its two thresholds. The point of view a block is written from, what its
first sentence is and which tags it may use all vary by kind, and a section that states a coordinate
and stops has settled the least of it. So every leaf section answers the same criteria, under the
same bold terms, in the same order, and then shows an example:

| Criterion   | The question it answers                                                          |
| ----------- | -------------------------------------------------------------------------------- |
| **What**    | Which trigger earns a standalone what here, and what that trigger looks like     |
| **Why**     | Which boundary a why must clear, and which sources qualify at this leaf          |
| **Reader**  | Who meets this declaration without its body (the person the block is written to) |
| **Opening** | The vantage (the reader's position) it is written from, and the forms it admits  |
| **Tags**    | Which are used, which are required, which are disallowed                         |
| **Never**   | The narration form specific to this kind                                         |
| **Example** | A correct and a disallowed block                                                 |

No criterion states a block's depth, because the two thresholds decide it. A leaf at
`public-surface` runs one sentence, or a sentence plus a why where one clears the boundary. A leaf
at `why-bound` is either nothing at all or a what introducing a why, never a lone sentence. A depth
stated per leaf would be a field that could disagree with the coordinate of its two thresholds, and
the coordinate is the thing that binds. What each leaf says about its why (which sources qualify
there, and which near-misses recur) belongs under **Why**.

No criterion states reach either, for the same reason: reach is a level of the taxonomy, so a leaf
that varies by reach has two sections rather than one section with a field explaining the variance.

Every leaf answers every criterion in full, in its own section. Two leaves that share an answer each
state it, because a reader arrives at one leaf and reads that section alone; a leaf that says
"inherits the category" sends them somewhere else to learn what they came for. "Does not apply" is
an answer and is written out; a blank is not, and a reader who finds a leaf silent on tags cannot
tell an omission from a decision.

A category section carries what its children have in common (who they are read by, what unites them,
and how to tell them from a neighboring category) and no criteria of its own. The criteria belong to
leaves, because a block attaches to a leaf.

One shape is admitted as the exception, and it is the reach split. A pair of `exposed` and
`internal` leaves under one parent differ only in what reach moves (the **What**, the role the
**Why** plays, and the **Reader**) while the **Opening**, **Tags** and **Never** are properties of
the kind and not of who meets it. So the parent section states those three once, each leaf states
What, Why and Reader in its own section and answers the other three with "as above", and the
**Example** follows the pair. The three-word answer is a decision rather than a blank: it says the
parent settled it, and the parent is on the same page one heading up.

## The Opening Follows the Vantage

The first sentence has one job: to say what the declaration is **from the position the reader stands
in when they meet it**. That position is what the criterion calls the **vantage**, and getting it
wrong produces a sentence whose every fact is true and which still reads as though written by
someone who had not used the thing.

Fixing one verb per kind of declaration cannot work, because the kind does not settle the position.
A property read off an instance and a property a caller sets are the same syntax met from two
places, and they take different sentences. So the rule fixes the **frame** and leaves the wording
open. Four vantages cover every leaf, each with the opening it takes:

| Vantage        | The reader                                      | The opening is                                                             |
| -------------- | ----------------------------------------------- | -------------------------------------------------------------------------- |
| **Agent**      | Invokes it, and it does something               | A predicate whose subject is the declaration                               |
| **Value**      | Reads a value off it                            | A noun phrase naming what the value is                                     |
| **Slot**       | Supplies it, and supplying it settles something | A noun phrase naming what supplying it settles                             |
| **Definition** | Refers to it as a shape or a fixed quantity     | `Defines`, or `Describes` for a shape mirroring something outside the code |

Every leaf names its vantage. Where a leaf can genuinely be met from two positions (a prop, a
settable field, an input shape), it names both, and the noun phrase serves either, which is why the
Slot row admits one form rather than two.

### Restore the Declaration's Name and Read the Opening Aloud

The test is mechanical. Put the declaration's own name in front of the sentence, with the connector
its vantage takes, and see whether it parses:

```text
Agent        sortRoster        →  sorts the roster by the item's display name.
Value        timeoutMs      is →  the number of milliseconds before the request is abandoned.
Slot         isAnimated     is →  whether the bar animates as its value changes.
Definition   CapturedMoment    →  describes a moment as it is stored.
```

A sentence that will not take its vantage's subject was written from the wrong place, and the
failure is legible the moment the subject is restored:

```typescript
// Disallowed: `Holds` is an agent's verb on a value — `timeoutMs` is not something that holds, it
// is the number itself, and the verb prepends a mechanism to a phrase that already read correctly.
/**
 * Holds the number of milliseconds before the request is abandoned.
 */
readonly timeoutMs: number;

// Disallowed: the slot form on a value nobody supplies — a consumer reads `warmupMs` off the
// instance and never sets it, so there is no act of defining for the sentence to describe.
/**
 * Defines the warmup portion of an instance.
 */
readonly warmupMs: number;
```

```typescript
// Correct: each sentence is written from where the reader stands. The first two are read off an
// instance; the third is supplied by a caller, so both of its forms are available.
/**
 * The number of milliseconds before the request is abandoned.
 */
readonly timeoutMs: number;

/**
 * The number of milliseconds to wait before this instance can be used.
 */
readonly warmupMs: number;

/**
 * Defines whether the bar animates as its value changes.
 */
readonly isAnimated?: boolean;
```

### Name a Role, Never a Syntactic Kind

Within the right vantage, an opening may classify the thing it documents, but only where the
classifier names a **kind carrying its own contract**, never where it names the **declaration form**
the code is written in. The first tells a reader how the thing behaves; the second is what they are
already looking at.

The permitted classifiers are a closed list, because the distinction is not one anybody derives the
same way twice:

| Classifier                                                | Because it names                               |
| --------------------------------------------------------- | ---------------------------------------------- |
| `A component that…`                                       | Something that renders and takes props         |
| `A hook that…`                                            | Something bound to React's render lifecycle    |
| `A type guard that…`, `A type assertion that…`            | Something whose return narrows a type          |
| `A callback invoked…`                                     | Something the enclosing unit calls back into   |
| `An {@link Error} that…`, `An extension of {@link Base}…` | A thrown value, or an inheritance relationship |

Everything else is the declaration form and is stripped. `class`, `method`, `function`, `property`,
`interface`, `constant` and `variable` name a position the reader occupies, and a sentence opening
on one spends its first words telling them where they are.

```text
Correct: the classifier names a contract, or the sentence opens on its verb.
  A component that renders one kept response and the way back to its session.
  A hook that tracks the elapsed time of a live sitting.
  A type guard that narrows a payload arriving over the room's data channel.
  Owns the lifecycle of a subscriber's saved responses.

Disallowed: the classifier names the declaration form, which the reader can see.
  A class that owns the lifecycle of a subscriber's saved responses.
  A method on this class that resolves the originating conversation.
  A property on the props interface that holds the item's id.
```

Both halves of the first block are correct, and the choice between them is a matter of what reads
better in the sentence. `A component that` followed by any predicate (`renders…`, `lays out…`,
`is responsible for…`) and `Renders…` are equally available; `A class that owns…` is not, and
`Owns…` is the only form.

**An `Error` subclass takes two openings no other class does.** Its contract is not what it does but
when it is thrown, so `Thrown when a sitting is resumed after its retention window` is a complete
opening, and `An {@link Error} that is thrown when…` is the same sentence with its subject restored.
Any class may also open on `An extension of {@link SomeBase} that…`, because the inheritance is a
fact about the contract rather than about the syntax.

### What Is Fixed and What Is Free

Three things are fixed: the vantage, the ban on syntactic classifiers, and the floor that no opening
restates the declaration's own name. Everything else is free. Two blocks at the same leaf may open
on different verbs, one may carry a role classifier and the other not, and neither is more correct
than the other.

Two forms fail wherever the vantage wants a verb, because neither takes any subject at all. An
**interrogative** (`Whether`, `Which`, `What`, `When`) begins the answer to a question nobody asked,
and a **pronoun** (`It`, `This`) begins a sentence whose subject the reader has to reconstruct. A
boolean property is the one place `Whether` is the finished form, since a property opens on a noun
phrase and `Whether the bar animates as its value changes` is one.
[What a Block Says](../content.md) argues both, along with the caption failure they belong to.

## The Why Comes From Outside the Code

Every leaf at `why-bound` is justified by a why alone, and the why on any leaf is held to one test
that no threshold relaxes: **no code anywhere tells you this.** The test excludes this body, another
file, another package in this repository and the framework's own source alike. The boundary is the
repository and everything reachable from it, never the file the block sits in. A sentence about what
the api does, what the capture agent sends, or what the console renders is a sentence about code
somebody can open, and it is not a why however far from this file that code lives.

That distinction is the one this section exists for, because the near-miss is so convincing. Prose
describing another package reads as outside knowledge: the reader of this file genuinely cannot see
it, the author genuinely had to know it, and the sentence feels earned. It still fails, because the
information is in the repository and the block is a second copy of it that nothing keeps true.

### The Sources a Why May Come From

A why comes from one of these, and a sentence that cannot name its source is not a why:

- **A business rule**: what the plan allows, who may see a grant, what the product promised
- **A product decision**: the cadence a clock ticks at because the console shows the same one, the
  cut a card makes because of where it renders
- **An external system's constraint**: a provider's rate limit, an identity provider's id format, a
  tool's expectation of a file it cannot find
- **A specification**: invalid markup per HTML, a locale rule, a wire format
- **A fact about the data in production**: names carrying diacritics, a buffer that predates the
  start signal, an id that stays valid after its row is deleted
- **A failure that was observed**: what went wrong when the obvious implementation shipped

### What Never Qualifies

None of the following is a why, however carefully it is phrased, because each is recoverable from
the code:

- **What the body does**, in any register: what it checks, filters, subscribes to, defers, excludes
  or retries. That is the how, and it is disallowed at every threshold on every leaf.
- **What a framework mechanism does**: that a forward reference defers resolution, that an effect
  cleans up on unmount, that a loader runs before render. The framework's documentation says it.
- **What another file does with this declaration**: that the scheduler compares positions in this
  union, that the submit handler produces this message. A reader can open that file, and the
  sentence goes stale when it changes.
- **What another package does**: that the api retains a row after its parent is deleted, that the
  agent validates before sending, that a sibling route owns the streaming. It is the same defect as
  another file at greater distance, and distance is not externality.
- **What the type already says**: that a value may be `null`, that a parameter is a string

### Delete the Repository and Ask What Survives

The test is mechanical: delete every file in the repository and ask whether the sentence could still
be known. A provider's rate limit, a plan's allowance, a signed agreement and the HTML specification
all survive the deletion; "the api keeps the id after the conversation is deleted" does not, because
deleting the repository deletes the behavior the sentence describes. A why that fails the test is
narration, and the whole block goes with it. [What a Block Says](../content.md) sets out why the
what does not survive on its own.

### Ask What the Reader Would Get Wrong Without the Why

Surviving the deletion is necessary and not sufficient. A great deal of what survives it is general
knowledge of the platform and the world (that a request without a timeout can hang, that a provider
can be down, that a locale has a date format) and none of it is a why, because the reader every leaf
names already has it. The source test says where a why may come from. This test says whether it is
worth a sentence at all, and it is the one that stops a block from being earned by finding something
external to say.

The question is **consequence**: what would a competent reader of this stack do wrong without the
sentence? A why earns its place only where the answer is concrete: a constraint they would violate,
a value they would change, a decision they would reverse, a failure they would reintroduce. Where
the honest answer is nothing, the reader would write the same code with or without the block, and
the sentence is trivia wearing a why's clothes. It is deleted, never kept for completeness, and a
block whose only why fails this test goes with it, the what included.

```typescript
// Disallowed: true, external to the repository, and known to everyone who has made a request.
// Nothing in it changes what a reader does with the value, so it is a why in form only.
/**
 * Defines how long a roster request waits before it is abandoned, in milliseconds.
 *
 * A request without a timeout can hang indefinitely if the provider never responds.
 */
const RosterRequestTimeoutMs = 90_000;
```

```typescript
// Correct: a reader who did not know this would lower the value to something that looks sane and
// start reporting a healthy provider as down. The sentence says what they would get wrong.
/**
 * Defines how long a roster request waits before it is abandoned, in milliseconds.
 *
 * The roster provider holds a connection open for up to ninety seconds while it warms a cold index,
 * so a timeout under that reports a healthy provider as unavailable on the first request of the
 * day.
 */
const RosterRequestTimeoutMs = 90_000;
```

The two tests together are the whole bar. The first is a test of provenance and the second of worth,
and an agent applying only the first will keep every block it can attach an external fact to, which
is the failure this section exists to name.

## A Block Attaches to the Narrowest Thing It Is About

A why that survives the test above still has to land in the right place, and the right place is the
**most granular declaration the explanation is actually about**. A parent (a component, a class, a
function, a file) carries a block only for what nothing inside it can own.

Ask what the sentence is about before writing it on the enclosing declaration:

| The explanation is about        | It belongs on                                          |
| ------------------------------- | ------------------------------------------------------ |
| One prop, or one field          | That member, inside the props interface or the type    |
| One value inside the body       | A named constant, extracted to carry it                |
| One element in the markup       | The component that renders that element                |
| One method's contract           | That method, never the class                           |
| One parameter                   | That parameter's `@param`                              |
| Nothing narrower than the whole | The parent (and only here is the parent's block right) |

Hoisting is the failure, and it is invisible while writing because the hoisted block reads as
thorough. Its cost is paid by the reader who is looking at the specific thing: they hover the prop,
the constant or the method, and the explanation is not there; it is one level up, in a paragraph
about something larger, where nothing pointed them. A block on the parent is read by someone asking
about the parent.

This is the extraction gate applied to a block rather than to a comment.
[Extraction](../extraction/index.md) asks what would have to be named for this not to be a comment;
this asks which existing declaration the explanation is already about. The two share a failure mode
(an explanation resting one level above the thing it describes) and they share the fix.

```tsx
// Disallowed: three sentences on the component, each about something inside it that could hold the
// sentence itself — a prop, a value, and a child element.
/**
 * Renders the sitting summary card.
 *
 * `allowed` is null when the plan is unmetered rather than zero. The card is capped at four lines
 * because a longer excerpt pushes the action row below the fold. The retake control is an anchor
 * rather than a button because it sits inside the row's link.
 */
export const SittingSummary: FC<SittingSummaryProps> = ({ sitting }) => {
  /* ... */
};
```

```tsx
// Correct: each sentence moved to the declaration it is about — the member, an extracted constant,
// and the child component — and the parent, having nothing left that only it can own, keeps none.
export const SittingSummary: FC<SittingSummaryProps> = ({ sitting }) => {
  /* ... */
};
```

## A Block That Rescues a Name Is a Defect

Every threshold above asks whether a declaration earns a block. Turn the question around: when a
block is genuinely needed to say **what** a declaration does, that is evidence about the name, and
the response is a rename rather than a block.

A reader meets a name at the call site, where there is no hover, no body and no block, only the
argument list. A block supplying the meaning the name withheld helps only the reader who stops to
open it, and that is not the reader who is about to get the call wrong.

```typescript
// Disallowed: the block exists because the signature does not say what the number means, or whether
// the sitting is mutated. Both answers belong in the name, where the call site can see them.
/**
 * Extends the sitting by the given number of minutes, returning a new sitting and leaving the
 * original untouched.
 */
export const extend = (sitting: Sitting, amount: number): Sitting => {
  /* ... */
};
```

```typescript
// Correct: the name carries both answers, so the call reads correctly at its site and the block has
// nothing left to rescue.
export const extendedByMinutes = (sitting: Sitting, minutes: number): Sitting => {
  /* ... */
};
```

This sharpens the thresholds rather than weakening them, and the two triggers come apart cleanly. A
block carrying a **why** does work no name can do, and it stays at any threshold. A block carrying a
**what** the name should have carried is a rename waiting to happen, and writing the block is how it
goes on waiting. That is the same ladder [Extraction](../extraction/index.md) opens with, reached
from the other end: naming is the first rung, and a block written in place of a rename has skipped
it.

Names drift, and the drift is invisible to whoever was there when the name was chosen. Where a
declaration's block and its name have grown apart, the block is the symptom: the name moved, or the
declaration's job did, and only the prose recorded it.

## A Floor, Not a Ceiling

All of this describes when a block is **required to be justified**, not a quota. A block that clears
its leaf's thresholds is never removed for being unrequested: a human may document any declaration
whose block passes the two tests, and existing documentation that passes them stays whether or not
anyone asked for it. What the thresholds delete is the block that fails them (the what standing
alone at `why-bound`, the why inside the radius) and they delete it whether it was written to
satisfy a habit or to satisfy a reader.

## Documentation Is Written for the Change, Never Volunteered

The floor above is a permission to keep, not an invitation to add. A block is written because the
declaration being changed earns one under its leaf, never because a file looked undocumented, and an
unrelated edit is never an occasion to document what surrounds it. Two forms are disallowed unless
they were explicitly requested:

- **A file-level block** at the top of a file, per [The File](./file.md): never write one while
  making a change about something else, and never add one to a file that has managed without it. A
  script is the exception: [The Script](./script.md) requires its block, so a script without one is
  missing documentation rather than managing without it.
- **A block on a declaration the change does not touch**: the declaration was not part of the work,
  so nothing about the work established that its block clears the thresholds, and a description
  nobody verified is the block most likely to be wrong.

```typescript
/* Disallowed: the task was to fix the rate limit. The header documents a file nobody asked about,
   and every claim in it is now a thing that can go stale. */
/**
 * Reminder dispatch.
 *
 * Sends the reminder queue in batches and reports failures to the caller.
 */
const ReminderDispatchRatePerSecond = 10;
```

A declaration being **added or modified** is different: it is part of the change, and it takes the
block its leaf earns like any other. The prohibition is on documenting what the change does not
touch. Where a file or a declaration genuinely warrants a block and the work at hand does not
otherwise touch it, say so and let the developer decide: an offer costs a sentence, and an
unsolicited block costs a reviewer the reading, asserts descriptions nobody verified, and decays
like any other prose beside code.
