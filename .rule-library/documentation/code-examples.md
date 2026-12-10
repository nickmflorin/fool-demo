---
description: 'How code examples in documentation are written, scoped and kept honest'
paths:
  - '**/*.md'
select:
  acts: ['design-document']
  exclude: ['<generated-file>']
enforcement:
  - type: 'tool'
    by: ['docs:examples:check']
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['documentation.examples']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/code-examples.md -->

# Code Examples

<!-- illustrative-names: @larder/api-contract -->

Every code concept a document explains is illustrated with at least one fenced code block. Prose
alone is not sufficient, and neither is prose carrying inline code spans. This covers every kind of
documentation in the repository: the wiki under `docs/wiki/`, the rules under `.claude/rules/` and
`.github/instructions/`, the records under `docs/engineering-journal/`, every `CLAUDE.md` and every
`README.md`. Use blocks liberally: a document explaining four distinct concepts with one block is
under-illustrated.

## Inline Spans Versus Blocks

A span **names** a thing mid-sentence: a symbol, a type, a compiler flag, a path, a short expression
referred to in passing:

<!-- prettier-ignore -->
```markdown
The `readonly` modifier applies to every property declared on a type.
```

A block **shows** a thing: anything the reader is expected to pattern-match against, adapt, or copy:

````markdown
```typescript
interface ChartProps {
  readonly series: number[];
  readonly onSelect?: (index: number) => void;
}
```
````

Spans need no justification, but a paragraph describing a construct entirely through spans needs a
block added alongside it. The test: a sentence describing a **shape** (a signature, a declaration,
an annotation or a structure) needs a block, and one that only refers to something by name takes a
span.

- **A paragraph describing a construct entirely through spans needs a block added alongside it.**
- **A sentence describing a shape (a signature, a declaration, an annotation or a structure) needs a
  block, and one that only refers to something by name takes a span.**

## Every Verdict Has Its Pair

Every example ruled in, labelled `Correct`, `Preferred`, `Justified`, `Better` or `Best`, has a
`Disallowed` example of the same concern beside it: in the same block, or in the fenced block
directly before or after it, under the same heading.

- **Every example labelled `Correct`, `Preferred`, `Justified`, `Better` or `Best` has a
  `Disallowed` example of the same concern beside it, in the same block or in the fenced block
  directly before or after it, under the same heading.**

```typescript
// Correct: the element type is derived from the collection, so it cannot drift.
const first: (typeof rows)[number] | undefined = rows[0];

// Disallowed: `Row` is a second place that has to be kept in step with `rows`.
const first: Row | undefined = rows[0];
```

No verdict is exempt for being obvious, and a `Justified` form needs its pair most of all, because
the justification is the condition that separates it from the form it does not license.

- **No verdict is exempt from its pair for being obvious, and a `Justified` form needs its pair most
  of all.**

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

`yarn docs:examples:check` holds the pairing over the rule library and `docs/wiki/practices/`, in
CI, and no page is exempt. `Error:` rules nothing in or out, so it neither needs a pair nor counts
as one.

### A Pair Sits Under the Requirement It Illustrates

- **Place each pair directly after the one requirement it illustrates, before the next
  requirement.** Pairs are never gathered after a list of several requirements, where the reader has
  to match each pair to its requirement by reading its code.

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

- **The `Disallowed` label names what that requirement forbids**, so the pair reads as the
  requirement's own violation.
- **A pair that bears on two requirements goes under the one its `Disallowed` half breaks.**

### The Pair Shares One Context

The two halves sit in the same place (the same enclosing construct, file or call) and differ only in
the defect the label names.

- **The two halves of a pair sit in the same place (the same enclosing construct, file or call) and
  differ only in the defect the label names.**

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

- **Show the same construct in both halves, written two ways**: a component against the same
  component, a call against the same call. Never pair a definition with a usage, or a usage with an
  expression lifted out of another definition.
- **Declare once, above both halves**, whatever the difference turns on (a props type, a record, a
  variable, an import).
- **Leave a name undeclared when the point does not turn on it**: a widely used name such as `cn`,
  `FC` or a logger is used without a declaration or an import.
- **Follow each half with outcomes where the verdict turns on what the code produces**: each half
  follows its definition with the same call sites and what each renders or returns.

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

Label each form with a leading comment on its own line:

- **`// Correct:` and `// Disallowed:` are the default pair.** `// Justified:`, `// Preferred:` and
  `// Error:` are also in use, and the graded pair `// Better:` and `// Best:` serves a case worked
  in three forms, each fixing a defect in the one before it.
- **These seven words are the closed set**: `yarn docs:examples:check` reports the common words
  outside it, such as `Good:` or `Bad:`.
- **A label may carry a short qualifier before the colon**, in a form
  `tooling/docs/src/wiki/validation/example-pairs/parse.mts` declares (`Disallowed by default:`,
  `Disallowed in new code:`, `Justified, and legacy:`,
  `Correct, where the constant genuinely stays a constant:`) where the verdict holds under a
  condition the qualifier names; the label word itself stays one of the seven.
- **Always say why in the label, not merely which form it is.**

  ```typescript
  // Disallowed: `Partial` makes every key optional, so a missing member is legal.
  const Labels: Partial<Record<Status, string>> = { active: 'Active' };

  // Bad
  const Labels: Partial<Record<Status, string>> = { active: 'Active' };
  ```

- **Put both forms in one block when they are short and the contrast is the whole point.**
- **Split them into separate blocks, each with its own explanatory paragraph, when either form is
  long.**

## The Context Is Written Out, Never Asserted

Where a verdict turns on where the code runs (a service or a resolver, a loader or a component, a
spec or production code), the block declares the enclosing construct, with what does not bear on the
point elided as `/* ... */`. A label or a sentence naming the context is no substitute. A comment
may add what the code cannot show, such as a constraint from outside the repository or the reason
one form fails, but never stands in for code that could show it. Where the context is a file rather
than a construct, the block opens with the file's path as a comment, invented where no real file is
the subject, as _Declare the Property the Example Turns On_ below does.

- **Declare the enclosing construct in the block where a verdict turns on where the code runs,
  eliding what does not bear on the point as `/* ... */`.**
- **Never let a label or a sentence naming the context stand in for code that could show it.**
- **Open the block with the file's path as a comment where the context is a file rather than a
  construct, inventing the path where no real file is the subject.**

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

The disallowed half owes the same: a form ruled out because of where it sits (a transport error
built in a service, a server module imported by a component) is shown inside that construct.

- **Show a form ruled out because of where it sits inside that construct.**

## Every Block Carries a Language Tag

A bare fence is disallowed. Tag every block with its language: `typescript`, `tsx`, `bash`, `json`,
`yaml`, `markdown`, `sql`, `go`, `python`, `mermaid` for a mermaid diagram, or `text` for command
output, trees, plain-text diagrams and illustrations that are not code. A tagged `typescript` or
`tsx` block is formatted by Prettier, so it has to be **valid syntax**; an example that would not
parse is a defect. Precede a block deliberately mis-formatted to make a point with
`<!-- prettier-ignore -->` rather than dropping the tag. Use `tsx` rather than `typescript` for any
block containing JSX, and `bash` for shell commands.

- **Tag every block with its language, and never leave a fence bare.**
- **Write a tagged `typescript` or `tsx` block as valid syntax.**
- **Precede a block deliberately mis-formatted to make a point with `<!-- prettier-ignore -->`
  rather than dropping the tag.**
- **Use `tsx` rather than `typescript` for any block containing JSX, and `bash` for shell
  commands.**

## Blocks Must Be Realistic

- **Take the shape from real code, and write it for the page.** Where the repository contains an
  instance of the pattern, base the example on it and write it out rather than citing the file.
- **Be minimal but complete.** Include enough for the example to stand on its own, and nothing more.
  Elide an irrelevant function body with `/* ... */`, never the part the example is about.
- **Honor the repository's own conventions.** `readonly` on declared properties, module-scope
  constants cased per `docs/wiki/practices/code-quality/style/variable-naming.md`, single quotes,
  two-space indentation, and lines within 100 characters, per `.prettierrc.yaml`.
- **Do not write pseudocode where real code would serve, and use product-neutral names (an item, an
  order, a user, a `Status` union) rather than `foo`/`bar` placeholders.**
- **Never use this codebase's own domain vocabulary or constructs in an example.**

## Written for the Page, Never Cited From the Tree

An example is constructed for the page. It never names a particular file, declaration or line of
application code as the thing it demonstrates: not in a block, not as "the reference implementation"
beside one, and not as the incident that produced the rule. Write the example with product-neutral
names (an item, an order, a user), never in this codebase's own domain vocabulary.

- **An example is constructed for the page and never names a particular file, declaration or line of
  application code as the thing it demonstrates.**
- **Write the example with product-neutral names (an item, an order, a user), never in this
  codebase's own domain vocabulary.**

```text
Disallowed: a citation, in the past tense of a settled incident.
  The sharpest form of this came out of the sidebar module, where `960` was wrong because seven
  modules in the consuming app already named it; see `ui/base/src/components/rail/`.

Correct: the same point, written for the page.
  Take an item list in a shared UI package. Its container queries read against the width it
  was handed, so it owns them; a viewport query in the same file is the application's.
```

A count of files, modules or call sites is the same claim in numeric form: carry the command that
produces the current figure where the figure matters, and drop it where it does not. A figure that
would need re-measuring to stay true takes the imprecise phrase, under the exception
`docs/wiki/practices/documentation/prose-style.md` states in its Precision section.

- **Carry the command that produces the current figure where a count of files, modules or call sites
  matters, and drop the count where it does not.**

Four references are excepted:

- **The configuration an enforcement claim is verified against may be cited**, which
  `docs/wiki/practices/documentation/forward-references.md` governs
- **An artifact the rule exists to govern may be cited.**
- **A real path, name or value that is part of a transition may be cited**, inside a transitional
  region, whose refresh condition keeps it true and whose expiry removes it, per
  `docs/wiki/practices/documentation/transitional-content.md`
- **A design document's block names the real code it proposes**, per
  `docs/wiki/practices/documentation/design-documents/code-blocks.md`

- **Outside those four, if the sentence reads the same with the name removed, remove the name.**

- **A citation of the tree in a section a change edits is rewritten for the page in that change.**

## An Example Survives a Port to Another Codebase

An example makes sense ported whole into an entirely different React and TypeScript codebase. An
example whose verdict is visible only by knowing the concrete code it refers to (that a real
component is deprecated, where a real module lives, what a real function returns, which real files a
pattern appears in) is wrong: rewrite it so that every fact it turns on appears in the example
itself. Removing the concrete name is not enough when the verdict still rests on a fact the page
never states. Product-neutral names pass; this codebase's domain vocabulary and dependence on a real
declaration both fail.

- **An example makes sense ported whole into an entirely different React and TypeScript codebase.**
- **Rewrite an example whose verdict is visible only by knowing the concrete code it refers to, so
  that every fact it turns on appears in the example itself.**
- **Removing the concrete name is not enough when the verdict still rests on a fact the page never
  states.**
- **Product-neutral names pass; this codebase's domain vocabulary and dependence on a real
  declaration both fail.**

### Declare the Property the Example Turns On

Where an example's point turns on a property of a declaration (deprecated, returns null on a miss,
throws, server-only), declare an invented declaration carrying that property, in its own snippet
headed by a comment naming an invented path, and have the correct and disallowed snippets import
from that path.

- **Declare an invented declaration carrying the property the example's point turns on, in its own
  snippet headed by a comment naming an invented path, and have the correct and disallowed snippets
  import from that path.**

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

The same form carries every other property: a signature returning `| null` shows the miss, a
`.server.ts` path shows the runtime, and a `@throws` tag shows the failure.

## File Layouts Are Drawn as Trees

A **hierarchy** (a directory and what sits inside it, at any depth) is drawn as a tree in a `text`
block, using box-drawing characters, never described in prose and never implied by indentation
alone:

- **Draw a hierarchy (a directory and what sits inside it, at any depth) as a tree in a `text`
  block, using box-drawing characters, never described in prose and never implied by indentation
  alone.**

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

A tree follows these conventions:

- **Use `├──` for every child and `└──` for the last one**, and `│` to carry an open branch down
  past a nested block.
- **A trailing slash marks a directory**, and its absence marks a file.
- **The root line is the path being described**, with its trailing slash.
- **Annotate with `#`**, aligned into a column, and only where the name does not speak for itself.
- **Omit what is irrelevant.** A tree is an illustration, not an inventory.
- **A tree of a real directory is drawn at folder depth** in a page under `docs/wiki/practices/` or
  `docs/wiki/reference/`, a rule under `.rule-library/`, a `CLAUDE.md` and a `SKILL.md`, each folder
  carrying the principle a new file follows. There a complete listing is written only where a script
  generates it and a check holds it.
- **A design document draws the files it names**: a plan, a spec or a record under
  `docs/engineering-journal/`, and any markdown file outside the set above, may list the files a
  change adds or touches, and the folder-depth requirement does not reach it.
- **A tree that prescribes a shape draws its files**: the files a module holds, or where a new spec
  goes, drawn on an invented root, is the illustration the rule exists to give, and the folder-depth
  requirement does not reach it.
- `yarn docs:trees:check` holds the Structure tree of every `CLAUDE.md`, `SKILL.md` and wiki page to
  the disk: a row naming a file fails, and so does a directory the tree expands that leaves out a
  tracked folder, unless a placeholder row or a `…` row marks the listing an excerpt.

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

## A Path List Is Not a Tree

Showing one path, or several unrelated ones, takes no tree characters. Write the paths plainly, one
per line, labeled where a contrast is the point:

```text
Correct: the component lives in its own PascalCase file.
  components/icons/Icon.tsx

Disallowed: the folder is a modularized component "file".
  components/icons/Icon/index.tsx
```

The test is whether **containment** is what the reader has to see: a tree is right when the answer
depends on what sits inside what, and a path list when the answer is about the paths themselves.
Never draw a single path as a one-branch tree.

- **Write one path, or several unrelated ones, plainly, one per line, labeled where a contrast is
  the point, with no tree characters.**
- **Draw a tree where containment is what the reader has to see, and a path list where the answer is
  about the paths themselves.**
- **Never draw a single path as a one-branch tree.**

## Show the Error the Reader Will Hit

When a rule exists because the compiler or the linter reports something, show that report.

- **Show the report where a rule exists because the compiler or the linter reports something.**

```typescript
const rows: Row[] = getRows();

/* Error: "Unnecessary conditional, value is always truthy." `rows[0]` is typed `Row`, an object
   type, and every object is truthy. */
if (rows[0]) {
  return rows[0].id;
}
```

## What Always Warrants a Block

Each of the following kinds of content gets at least one block, every time it is documented:

- **Give a block to a syntactic form that is required or forbidden.**
- **Give a block to a type-level construct**: a generic, a conditional or mapped type, a `satisfies`
  clause, a type predicate, an assertion signature
- **Give a block to a naming convention**, shown on a declaration rather than described
- **Give a block to a configuration snippet**, quoted from the actual config file
- **Give a block to a file or folder layout**, drawn as a tree in a `text` block
- **Give a block to a command to run**, in a `bash` block

Every other shape a page describes (an order of work, an architecture, a call sequence, a layout) is
drawn as `docs/wiki/practices/documentation/diagrams.md` requires.

## Anti-Patterns

Beside the patterns this page's sections rule out, the table adds two that no section states:

| Pattern                                     | Fix                                |
| ------------------------------------------- | ---------------------------------- |
| A block with no surrounding explanation     | Lead with the point, then show it  |
| Several blocks demonstrating the same point | Keep the clearest, delete the rest |

- **Lead a block with the point, then show it.**
- **Keep the clearest of several blocks demonstrating the same point, and delete the rest.**

## Wiki Pages and Rule Files Both Need Examples

The wiki pages under `docs/wiki/practices/` and their counterparts under `.claude/rules/` and
`.github/instructions/` both carry concrete examples. A wiki page describing a pattern in prose
only, on the grounds that the rule file has the examples, is incomplete; it will usually carry fewer
examples than its rule counterpart, but fewer is not none.

- **A wiki page describing a pattern carries concrete examples, never prose only on the grounds that
  the rule file has them.**
