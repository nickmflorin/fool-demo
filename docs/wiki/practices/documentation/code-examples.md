<!-- Rule-sync: 68c9f71dec8f -->

# Code Examples

<!-- illustrative-names: @larder/api-contract -->

This page argues how a code example inside documentation is written so it stays true: what earns a
fenced block, how the correct and incorrect forms are paired, and what an example may leave out.

## Content

A document about code that contains no code is asking the reader to compile a sentence in their
head. The reconstruction is where the meaning is lost: the prose says a props interface declares its
properties `readonly`, and the reader produces something plausible that is not what the convention
meant, because the sentence never showed the shape.

The two blocks that most often go missing are the violation and the context. Prose explaining why a
rule holds with no block for the form it rules out, or a block showing a line with its location
named in a comment, each leave the reader to supply the half that carries the verdict.

A block is also the only part of a document that can be checked. Prettier formats embedded
`typescript` and `tsx` blocks inside Markdown, so a tagged block is held to the repository's own
formatting and has to parse; prose can rot quietly for a year. That is the argument for tagging
every fence and for keeping examples close to real code: the closer an example sits to something the
toolchain reads, the sooner it fails when the convention around it moves.

### What Belongs Here

This page sets when a concept requires a block, how correct and incorrect forms are labeled and
paired, which language tags to use and what an example may elide. It argues why an example is
written for the page rather than cited from the tree, it sets the portability test every example
passes, and it sets what a design document's blocks carry in place of both.

### What Does Not

Two neighboring subjects have pages of their own:

- **How the surrounding page is structured**: [Section Structure](./section-structure.md), and
  [Index Page Structure](./index-pages.md) for an `index.md`
- **How a page refers to another document**:
  [Cross-References in Mirrored Pages](./mirrored-cross-references.md)

## Every Concept Gets a Block

Every code concept a page explains is shown in a fenced block. Prose alone is not sufficient, and
neither is prose carrying inline code spans. Spans and blocks do different jobs: a span **names** a
thing mid-sentence, and a block **shows** a thing the reader is expected to pattern-match against,
adapt or copy.

<!-- prettier-ignore -->
```markdown
The `readonly` modifier applies to every property declared on a type.
```

````markdown
```typescript
interface ChartProps {
  readonly series: number[];
  readonly onSelect?: (index: number) => void;
}
```
````

Spans need no justification; the mistake is using them _instead of_ a block. The test is whether the
sentence describes a **shape**: a signature, a declaration, an annotation, a structure. If it does,
it needs a block. If it merely refers to something by name, a span is enough.

Use blocks liberally. A document explaining four distinct concepts and carrying one block is
under-illustrated, and over-illustration is not the failure mode this convention was written to
correct.

### What Always Warrants a Block

Six kinds of content take a block every time a page documents one, so no writer has to apply the
shape test to them. Each is something a reader copies or matches against rather than reads, and each
goes wrong in its own way when a sentence stands in for it:

- **A syntactic form that is required or forbidden**: the reader has to recognize the form in code
  that looks nothing like the page, and a description names the form without showing what to match
- **A type-level construct**: a generic, a conditional or mapped type, a `satisfies` clause, a type
  predicate or an assertion signature is syntax a sentence can only paraphrase, and the paraphrase
  is what the reader then writes
- **A naming convention, shown on a real declaration**: "component files are named in PascalCase"
  leaves the reader to decide how an acronym inside the name is cased, and a declaration written out
  as real code, in the sense of the realism this page asks for rather than one cited from the tree,
  decides it
- **A configuration snippet, quoted from the actual config file**: a paraphrased option may not
  exist under that name, and the file is the subject of the claim, which is the exception
  [Written for the Page, Never Cited From the Tree](#written-for-the-page-never-cited-from-the-tree)
  makes for it
- **A file or folder layout, drawn as a tree in a `text` block**: containment is what a sentence
  loses first, as [File Layouts Are Drawn as Trees](#file-layouts-are-drawn-as-trees) argues
- **A command to run, in a `bash` block**: a command written into a sentence is retyped rather than
  copied, and the script name or the flag is what the retyping gets wrong

Every other shape a page describes, such as an order of work, an architecture, a call sequence or a
layout, is drawn as [Diagrams](./diagrams.md) sets out.

The command is the case a sentence hides best, because a short command fits inside one and looks
complete there:

````markdown
<!-- Disallowed: the command is a sentence, so the reader rebuilds the script name from a
     description of it. -->

Before pushing, run the documentation example-pairing check through yarn.

<!-- Correct: the command is a `bash` block, copied whole and run as written. -->

```bash
yarn docs:examples:check
```
````

## Every Verdict Has Its Pair

A rule the reader has only seen stated in the abstract is a rule they will violate in a shape nobody
anticipated. Showing the violation is what makes the rule recognizable in code that does not look
like the author's example, so every example ruled in (`Correct`, `Preferred`, `Justified`, `Better`
or `Best`) has a `Disallowed` example of the same concern beside it, in its own block or the one
directly before or after it under the same heading.

```typescript
// Correct: the element type is derived from the collection, so it cannot drift.
const first: (typeof rows)[number] | undefined = rows[0];

// Disallowed: `Row` is a second place that has to be kept in step with `rows`.
const first: Row | undefined = rows[0];
```

The pairing has no exception for the obvious case, because the obvious case is where it pays most. A
correct form standing alone is the rule in the one shape its author happened to think of, and the
reader who meets the violation in a different shape has nothing to match it against. A `Justified`
form is the extreme of this: it licenses one shape under a condition, and without the form the
condition rules out, the reader cannot see where the license ends.

```text
Disallowed: the correct form stands alone, so the reader never sees what the rule refuses.
  // Correct: the derived type follows the collection.
  const first: (typeof rows)[number] | undefined = rows[0];

Correct: the same verdict, answered by the form it rules out.
  // Correct: the derived type follows the collection.
  const first: (typeof rows)[number] | undefined = rows[0];
  // Disallowed: `Row` restates the element type, and drifts from `rows` without an error.
  const first: Row | undefined = rows[0];
```

A convention a reviewer has to remember is one that erodes a page at a time, so
`yarn docs:examples:check` holds the pairing over the rule library and the practice pages in CI. It
reads the label word and nothing else. It cannot tell whether a `Disallowed` answers the `Correct`
beside it, so the concern the two share is still the author's to get right. Every page is held to
the pairing, and none is exempt.

### A Pair Sits Under the Requirement It Illustrates

A pair is the violation of one requirement, and a reader looks for it right after the requirement it
belongs to. A section that lists several requirements and then gathers every pair after the list
makes the reader match each pair to its requirement by reading its code. That matching is the
reconstruction a pair exists to spare. A pair answering the requirement above it in a different
shape is also read as the wrong requirement's example. So each pair sits directly after the one
requirement it illustrates, before the next one begins. Its `Disallowed` label names what that
requirement forbids, so the reader confirms the match from the label alone. A pair that bears on two
requirements goes under the one its `Disallowed` half breaks, because that is the requirement the
reader is checking their own code against.

````text
Disallowed: two requirements, then two pairs, so the reader works out which pair answers which.
  - **A list with no item renders no container.**
  - **An empty element is left out of the tree, never hidden by a class.**

  ```tsx
  // Disallowed: the paragraph stays in the document.
  <p className='empty:hidden'>{hint}</p>;
  // Correct: ...
  ```

  ```tsx
  // Disallowed: the list draws with no item.
  <ul>{items.map(renderItem)}</ul>;
  // Correct: ...
  ```

Correct: each requirement is followed by its own pair, whose label names what it forbids.
  - **A list with no item renders no container.**

  ```tsx
  // Disallowed: an empty list still renders its container.
  <ul>{items.map(renderItem)}</ul>;
  // Correct: ...
  ```

  - **An empty element is left out of the tree, never hidden by a class.**

  ```tsx
  // Disallowed: a class hides the paragraph, which stays in the document.
  <p className='empty:hidden'>{hint}</p>;
  // Correct: ...
  ```
````

### The Pair Shares One Context

A pair teaches by difference, and a reader attributes every difference between its halves to the
verdict. Two halves written in different places (a consumer's import against a package's barrel, a
loader against a component) differ in where they sit as well as in the defect, and the reader has no
way to tell which difference the label is about. Both halves are written in the same construct or
the same file, and differ only in what the label names.

```text
Disallowed: one half is a consumer's import and the other is the package's barrel, so the pair
compares two files rather than two forms.
  // Correct: a type-only import from the root.
  import type { GqlResult } from '@larder/api-contract';
  // Disallowed: the root re-exports a value.
  export { ApiGqlClient } from './client';

Correct: both halves are the barrel, written two ways.
  // src/index.ts
  // Correct: the root re-exports types alone, so importing it costs a consumer no runtime.
  export type * from './types';
  // Disallowed: the root re-exports a value, so every type import becomes a runtime dependency.
  export { ApiGqlClient } from './client';
```

### Each Half Shows the Same Thing, and Reads on Its Own

Sharing one context is not enough if the halves are different kinds of thing. A call site set beside
a merge expression lifted from somewhere else is in the same file and still compares two things: the
reader sees a usage that works and a fragment that does not, and has to rebuild the definition the
fragment came from before the verdict means anything. The halves are the same construct written two
ways (a component against the same component, a call against the same call), so the label's
difference is the only one there is.

Each half also has to read on its own. A fragment that uses a name it never declares, as the
disallowed half of the session-length example in this subsection does with `seconds`, asks the
reader to guess what the name holds, and a guess is exactly what the example was meant to replace.
Whatever the difference between the halves turns on is declared once in the block, above both, so
the declarations are shared and only the verdict differs.

A name the point does not turn on is the opposite case. `cn`, `FC`, a logger or a client a reader
meets in every file says what it is by its name, and declaring it in every block adds lines the
reader skims past, burying the one declaration that explains the verdict. So a widely used name the
difference does not depend on goes undeclared and unimported, and the test is whether a reader who
did not know what the name holds could still tell why one half is correct and the other is not.

Where the verdict turns on an outcome (what renders, what returns), each half follows its definition
with the same call sites and the result, because an outcome the reader has to work out is a claim
the page has not shown.

```text
Disallowed: one half is a call site and the other an expression, and nothing in the block says
what `seconds` holds or where the expression runs.
  // Correct: the length reads in whole minutes.
  <SessionLength seconds={3730} />;
  // Disallowed: the length is divided without rounding.
  seconds / 60;

Correct: both halves define the same component over one shared props type, then make the same call.
  interface SessionLengthProps {
    readonly seconds: number;
  }

  // Correct: the length is rounded, so a reader never sees a fraction of a minute.
  const SessionLength: FC<SessionLengthProps> = ({ seconds }) => (
    <span>{`${Math.round(seconds / 60)} min`}</span>
  );
  <SessionLength seconds={3730} />; // 62 min

  // Disallowed: the length is divided without rounding, so most sessions show a long fraction.
  const SessionLength: FC<SessionLengthProps> = ({ seconds }) => <span>{`${seconds / 60} min`}</span>;
  <SessionLength seconds={3730} />; // 62.166666666666664 min
```

### Labels Name the Verdict and Its Reason

`// Correct:` and `// Disallowed:` are the default labels, with `// Justified:`, `// Preferred:` and
`// Error:` available where they read better, and the graded pair `// Better:` and `// Best:` for a
case worked in three forms, each fixing a defect in the one before it. That is the closed set of
seven, because the check reads the label word and reports the common words outside it, such as
`Good:` or `Bad:`. Where the verdict holds under a condition, a label may carry a short qualifier
naming it before the colon, in a form `tooling/docs/src/wiki/validation/example-pairs/parse.mts`
declares (`Disallowed by default:`, `Disallowed in new code:`, `Justified, and legacy:`,
`Correct, where the constant genuinely stays a constant:`); the label word itself stays one of the
seven. The label carries the **reason**, not only the verdict: `// Bad` identifies a form without
teaching anything about it, so the next unfamiliar shape gets no help from it.

Both forms go in one block when they are short and the contrast is the whole point; they split into
separate blocks, each with its own paragraph, when either is long.

## The Context Is Written Out, Never Asserted

Most verdicts on architecture are verdicts about place. A transport error is wrong in a service and
right in a resolver; a server module is wrong imported by a component and right imported by a
loader. A block that shows the line and names the place in a comment (`// In the resolver.` above a
bare `throw`) asks the reader to take the half of the example that carries the verdict on faith, and
a reader who copies the line copies it without the place that made it correct.

So the block declares the place: the class, the method, the function or the component the line sits
in, with what does not bear on the point elided as `/* ... */`. A comment can still add what code
cannot show (a constraint from outside the repository, the reason one form fails), but it never
stands in for code that could show it. Where the place is a file rather than a construct, the block
opens on the file's path, invented where no real file is the subject, as the example under
[Declare the Property the Example Turns On](#declare-the-property-the-example-turns-on) does.

```typescript
// Disallowed: the comments claim where each line runs, and nothing in the block shows it.
// In the controller.
throw ended.error.toRestError();

// In the resolver.
throw ended.error.toGqlError();
```

```typescript
// Correct: each adapter is declared, so the reader sees which wire each error is sent on.
@Controller('sessions')
export class SessionController {
  constructor(private readonly sessions: SessionService) {}

  @Delete(':roomName')
  async end(@Param('roomName') roomName: string): Promise<void> {
    const ended = await this.sessions.endSession(roomName);
    if (ended.error !== undefined) {
      throw ended.error.toRestError();
    }
  }
}

@Resolver()
export class SessionResolver {
  constructor(private readonly sessions: SessionService) {}

  @typedMutation(() => Boolean)
  async endSession(@Args('roomName') roomName: string): Promise<boolean> {
    const ended = await this.sessions.endSession(roomName);
    if (ended.error !== undefined) {
      throw ended.error.toGqlError();
    }
    return true;
  }
}
```

The disallowed half owes the same. A form ruled out because of where it sits is shown inside that
construct, so the reader sees the placement that makes it wrong rather than a line that would be
right somewhere else.

## Realistic, Minimal, and Tagged

Every fence carries a language tag: `typescript`, `tsx`, `bash`, `json`, `yaml`, `markdown`, `sql`,
`go`, `python`, `mermaid` for a mermaid diagram, or `text` for output, trees, plain-text diagrams
and non-code illustrations. The tag drives more than highlighting: it is what puts the block inside
Prettier's reach, which in turn means the block has to be valid syntax. An example that would not
parse is a defect, and a block deliberately mis-formatted to make a point is marked
`<!-- prettier-ignore -->` rather than left untagged.

Two of the tags follow from what the block holds. A block containing JSX is tagged `tsx`, never
`typescript`, because the tag tells a reader copying the block which kind of file it goes in, and a
`.ts` file cannot hold JSX: TypeScript reads `<span>` there as the start of a type assertion and
rejects the line. A shell command is tagged `bash`, because `text` is the tag for output, and a
reader has to tell the line they type from the lines the terminal prints back.

````markdown
<!-- Disallowed: the block holds JSX under `typescript`, so a reader copies it into a `.ts` file
     that rejects it. -->

```typescript
const ItemName: FC<ItemNameProps> = ({ item }) => <span>{item.name}</span>;
```

<!-- Correct: the tag names the dialect the block is written in, and so the file it belongs in. -->

```tsx
const ItemName: FC<ItemNameProps> = ({ item }) => <span>{item.name}</span>;
```
````

Beyond the tag, an example earns trust by being close to real:

- Take the example's shape from real code where a real instance exists, and write it out for the
  page rather than citing the file, for the reason
  [Written for the Page, Never Cited From the Tree](#written-for-the-page-never-cited-from-the-tree)
  gives.
- Be minimal but complete: elide an irrelevant body with `/* ... */`, never the part the example is
  about.
- Follow the conventions the documentation itself prescribes, since examples are read as templates.
- Write real code rather than pseudocode wherever real code would serve, and an item, an order or a
  user rather than `foo` or `bar`.

### Show the Error the Reader Will Hit

When a rule exists because the compiler or the linter says something, quote what it says. A reader
who has just been handed an error message searches for it verbatim, so the message is the index
entry that leads them to the explanation.

```typescript
const rows: Row[] = getRows();

/* Error: "Unnecessary conditional, value is always truthy." `rows[0]` is typed `Row`, an object
   type, and every object is truthy. */
if (rows[0]) {
  return rows[0].id;
}
```

## Written for the Page, Never Cited From the Tree

An example is constructed for the page it sits on. It never points at a particular file, declaration
or line of application code as the thing it demonstrates: not in a fenced block, not as "the
reference implementation" in the prose beside one, and not as the incident that produced the rule.
What it shows is written out with product-neutral names (an item, an order, a user), never in this
codebase's own domain vocabulary, so that it stays true on its own and reads the same to someone who
has never seen this codebase.

The reason is what a citation costs. A path, a symbol or a count is a claim about the tree at the
moment the page was written, and the tree does not consult the page when it changes: the file is
moved, the function renamed, repurposed or deleted, the seven call sites become four. Nothing fails
when that happens (no link breaks, no check reports it), so the page goes on teaching from a
citation the reader cannot verify, or from one that now names the opposite of what the rule asks. A
narrated incident is the same defect in past tense: "this came out of the sidebar module" reads as
settled history whether or not the code it describes has landed, and a reader who checks the claim
against the tree and finds nothing has been taught to distrust the page.

```text
Disallowed: a citation. Every clause is owned by code the page cannot see, and the tense claims a
history a reader has to take on faith.
  The sharpest form of this came out of the sidebar module, where `960` was wrong because seven
  modules in the consuming app already named it; see `ui/base/src/components/rail/`.

Correct: the same point, written for the page with no codebase context.
  Take an item list in a shared UI package. Its container queries read against the width it
  was handed, so it owns them; a viewport query in the same file is the application's, because the
  app already names that width wherever its layout turns on the window.
```

A count of files, modules or call sites is the same claim in numeric form. Where the current figure
matters, the page carries the command that produces it, per [Precision](./prose-style.md#precision);
where it does not, the sentence is written without it.

A figure whose upkeep would cost more than its precision buys, such as a count that changes with
every ordinary edit, takes the imprecise phrase instead, under the exception
[Precision](./prose-style.md#precision) argues.

The exception is a reference the rule cannot be stated without, and it names its reason. An example
that reads the same with the name removed drops it. Four kinds of reference qualify:

- **Enforcement**: a rule about enforcement cites the configuration it is verified against (the
  ESLint module carrying the rule, `.prettierrc.yaml`, a compiler flag in the shared tsconfig),
  because the claim is about that file, and [Forward References](./forward-references.md) already
  holds the claim to what the file says.
- **A governed artifact**: a rule that exists to govern one artifact names it. As with enforcement,
  the name is the subject of the rule rather than an illustration of it, and the test is whether the
  page would be wrong without it.
- **A transitional region**: a real path, name or value that is part of the transition may be named.
  The region's refresh condition is the event that would make the citation wrong, and its expiry
  removes it, as [Transitional Content](./transitional-content.md#a-region-may-cite-the-tree)
  argues.
- **A design document**: its blocks name the code they propose, as
  [Design Document Code Blocks](./design-documents/code-blocks.md) argues.

## An Example Survives a Port to Another Codebase

An example has to make sense ported whole into an entirely different React and TypeScript codebase.
Where the reader can see why it is correct or disallowed only by knowing the concrete code it refers
to (that a real component is deprecated, where a real module lives, what a real function returns,
which real files a pattern appears in), the example is wrong, and it is rewritten so that every fact
it turns on appears in the example itself.

Deleting the concrete name does not pass the test. An example that renders a component and labels it
disallowed "because the package is retiring it" still depends on the tree once the name is gone: the
verdict rests on a fact the page asserts and never shows, so the reader either takes it on faith or
goes looking for a declaration that may have changed since the page was written. The repair is a
rewrite rather than a redaction.

Two things fail the test. Dependence on a real declaration fails: its tag, its location, its return
type, its callers. This codebase's domain vocabulary fails too: a noun such as an item or a sitting
ties the example to one product, and a reader elsewhere has to translate it before the point lands.
An item, an order or a user reads the same in any codebase, which is why
[Written for the Page, Never Cited From the Tree](#written-for-the-page-never-cited-from-the-tree)
asks for product-neutral names.

### Declare the Property the Example Turns On

Where an example's point turns on a property of a declaration (that it is deprecated, that it
returns null on a miss, that it throws, that it is server-only), the example declares an invented
declaration carrying that property, in its own snippet headed by a comment naming an invented path,
and the correct and disallowed snippets import from that path. The reader then sees why an example
is disallowed in the snippet itself, and the example cannot go stale when a real declaration changes
or disappears, because it never depended on one.

```text
Disallowed: the verdict rests on the banner being deprecated, which the page never shows.
  // Disallowed: a new page renders the banner the package is retiring.
  import { StatusBanner } from '@shared/components/banners';

Correct: the property the verdict turns on is declared in the example, under an invented path.
  // @shared/components/banners/StatusBanner.tsx — invented, declared here for the example.
  /**
   * Renders an order's status as a banner.
   *
   * @deprecated Use {@link Notice} from '@shared/components/notices'.
   */
  export const StatusBanner: FC<StatusBannerProps> = props => { /* ... */ };

  // Disallowed: `StatusBanner` carries @deprecated, and this page adds a caller to migrate.
  import { StatusBanner } from '@shared/components/banners';
```

The declaring snippet costs a few lines, and those lines are the part of the example doing the work:
they are the premise the verdict follows from. The same form carries every other property, each
stated once where the reader is already looking: a signature returning `| null` shows the miss, a
`.server.ts` path shows the runtime, and a `@throws` tag shows the failure.

## File Layouts Are Drawn as Trees

A hierarchy gets a tree in a `text` block, drawn with box-drawing characters:

```text
app/features/billing/
├── components/
│   ├── display/
│   │   └── CreditCard.tsx
│   └── typography/
│       ├── EmphasisText.tsx        # the styling layer
│       └── InvoicePriceText.tsx    # formats, and composes EmphasisText
├── hooks/
├── tests/                          # the feature's whole suite
└── paths.ts
```

`├──` marks a child and `└──` the last one, with `│` carrying an open branch past a nested block. A
trailing slash marks a directory. The root line is the path being described, so the prose does not
have to repeat where the tree is rooted. Annotations use `#`, aligned into a column, and appear only
where a name does not speak for itself, since a tree annotating every line is a table wearing
branches.

Indentation alone is not enough, which is the case for the characters rather than a preference about
them. Two names at the same depth look aligned until one of them is long, and a reader counting
spaces to decide whether `typography/` is a sibling of `display/` or a child of it is doing work the
punctuation removes. The characters also survive being pasted into a comment, a commit message or a
review thread, where the indentation of a bare block usually does not.

Omit what does not bear on the point. A tree is an illustration, not an inventory, and the impulse
to list a directory exhaustively produces a block the reader skims instead of reads.

A tree that describes a real directory of this repository makes a claim about the disk, and every
file added, renamed or moved makes a file-level tree false. It is therefore drawn at folder depth,
with the principle a new file follows, which stays true while files come and go. A complete listing
is worth having only where a script generates it and a check holds it to the tree, because nothing
else notices when a hand-kept one falls behind. `yarn docs:trees:check` holds the Structure tree of
every `CLAUDE.md`, `SKILL.md` and wiki page to the disk: a row naming a file fails, and so does a
directory the tree expands that leaves out a tracked folder. A placeholder row or a `…` row marks a
listing as an excerpt, so a tree that shows only the folders bearing on its point says so rather
than reading as complete.

The folder-depth requirement reaches the documents that describe the repository as it stands and are
kept true as it changes: the pages under `docs/wiki/practices/` and `docs/wiki/reference/`, the
rules under `.rule-library/`, every `CLAUDE.md` and every `SKILL.md`. A plan, a spec or a record
under `docs/engineering-journal/` is dated and superseded rather than updated, so a file listing in
one records the change it proposed at the moment it was written, and the files a plan adds are its
content rather than a claim about the disk that can fall behind. Such a document, and any markdown
file outside that set, draws the files it names.

```text
Correct: a plan under docs/engineering-journal/plans/ lists the files its change adds, which is
what the reader reviews it for.
    services/api/src/export/
    ├── export.controller.ts
    └── export.service.ts

Disallowed: a reference page lists a real directory file by file, which the next added file makes
false.
  docs/wiki/reference/workspaces/services/api/api.md
    services/api/src/export/
    ├── export.controller.ts
    └── export.service.ts
```

A tree that prescribes a shape is a different thing, and draws its files freely. The files a module
holds, or where a new spec goes, are the point of such a tree, and it is drawn on an invented root,
so it makes no claim about the disk that a change elsewhere could falsify. The check never reads
one, since it reads only the Structure sections that describe directories that exist.

```text
Correct: the directory at folder depth, each folder carrying the principle a new file follows.
  packages/scheduling/
  ├── src/      # a folder per subsystem; a new command goes in src/commands/
  └── tests/    # the whole suite, mirroring src/

Disallowed: the same directory listed file by file, which the next added file makes false.
  packages/scheduling/
  ├── src/
  │   ├── index.ts
  │   └── commands/
  │       └── book-slot.ts
  └── tests/
```

### A Path List Is Not a Tree

Showing one path, or several unrelated ones, is a different job and takes no tree characters:

```text
Correct: the component lives in its own PascalCase file.
  components/icons/Icon.tsx

Disallowed: the folder is a modularized component "file".
  components/icons/Icon/index.tsx
```

The test is whether containment is what the reader has to see. A tree earns its characters when the
answer depends on what sits inside what; a path list is right when the answer is about the paths
themselves. Drawing a single path as a one-branch tree is the recurring overreach, and it adds
punctuation without adding information. A page whose every claim is about a filename rather than a
hierarchy uses the second form throughout, because drawing those pairs as trees would add
punctuation around the one part that is not in question.

## Wiki Pages and Rule Files Both Need Examples

A wiki page argues why a convention exists; its counterparts under `.claude/rules/` and
`.github/instructions/` state what to do. The split is voice and emphasis, not a division of labor
where one side keeps the code. A wiki page that describes a pattern in prose only, on the grounds
that the rule file has the examples, sends the reader who wanted the explanation to a second file to
see the thing being explained.

The wiki page will usually carry fewer examples, because it is not enumerating every allowed and
disallowed form. Fewer is not none.

## Applying the Convention

A citation of the tree in a section a change already edits is rewritten for the page in that change,
never left because it was true when it was written.
