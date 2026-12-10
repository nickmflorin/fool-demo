<!-- Generated from .rule-library/documentation/code-examples.md by `yarn rules:build` — edit the library file, never this one. Rule body: 68c9f71dec8f -->

# Code Examples

Every code concept a document explains is illustrated with at least one fenced code block. Prose
alone is not sufficient, and neither is prose carrying inline code spans. This covers every kind of
documentation in the repository: the wiki under `docs/wiki/`, the rules under `.claude/rules/` and
`.github/instructions/`, the records under `docs/engineering-journal/`, every `CLAUDE.md` and every
`README.md`. Use blocks liberally: a document explaining four distinct concepts with one block is
under-illustrated.

## Inline Spans Versus Blocks
- **A paragraph describing a construct entirely through spans needs a block added alongside it.**
- **A sentence describing a shape (a signature, a declaration, an annotation or a structure) needs a block, and one that only refers to something by name takes a span.**

## Every Verdict Has Its Pair
- **Every example labelled `Correct`, `Preferred`, `Justified`, `Better` or `Best` has a `Disallowed` example of the same concern beside it, in the same block or in the fenced block directly before or after it, under the same heading.**
- **No verdict is exempt from its pair for being obvious, and a `Justified` form needs its pair most of all.**

### A Pair Sits Under the Requirement It Illustrates
- **Place each pair directly after the one requirement it illustrates, before the next requirement.**
- **The `Disallowed` label names what that requirement forbids**, so the pair reads as the requirement's own violation.
- **A pair that bears on two requirements goes under the one its `Disallowed` half breaks.**

### The Pair Shares One Context
- **The two halves of a pair sit in the same place (the same enclosing construct, file or call) and differ only in the defect the label names.**

### Each Half Shows the Same Thing, and Reads on Its Own
- **Show the same construct in both halves, written two ways**: a component against the same component, a call against the same call.
- **Declare once, above both halves**, whatever the difference turns on (a props type, a record, a variable, an import).
- **Leave a name undeclared when the point does not turn on it**: a widely used name such as `cn`, `FC` or a logger is used without a declaration or an import.
- **Follow each half with outcomes where the verdict turns on what the code produces**: each half follows its definition with the same call sites and what each renders or returns.

### Labels Name the Verdict and Its Reason
- **`// Correct:` and `// Disallowed:` are the default pair.**
- **These seven words are the closed set**: `yarn docs:examples:check` reports the common words outside it, such as `Good:` or `Bad:`.
- **A label may carry a short qualifier before the colon**, in a form `tooling/docs/src/wiki/validation/example-pairs/parse.mts` declares (`Disallowed by default:`, `Disallowed in new code:`, `Justified, and legacy:`, `Correct, where the constant genuinely stays a constant:`) where the verdict holds under a condition the qualifier names; the label word itself stays one of the seven.
- **Always say why in the label, not merely which form it is.**
- **Put both forms in one block when they are short and the contrast is the whole point.**
- **Split them into separate blocks, each with its own explanatory paragraph, when either form is long.**

## The Context Is Written Out, Never Asserted
- **Declare the enclosing construct in the block where a verdict turns on where the code runs, eliding what does not bear on the point as `/* ... */`.**
- **Never let a label or a sentence naming the context stand in for code that could show it.**
- **Open the block with the file's path as a comment where the context is a file rather than a construct, inventing the path where no real file is the subject.**
- **Show a form ruled out because of where it sits inside that construct.**

## Every Block Carries a Language Tag
- **Tag every block with its language, and never leave a fence bare.**
- **Write a tagged `typescript` or `tsx` block as valid syntax.**
- **Precede a block deliberately mis-formatted to make a point with `<!-- prettier-ignore -->` rather than dropping the tag.**
- **Use `tsx` rather than `typescript` for any block containing JSX, and `bash` for shell commands.**

## Blocks Must Be Realistic
- **Take the shape from real code, and write it for the page.**
- **Be minimal but complete.**
- **Honor the repository's own conventions.**
- **Do not write pseudocode where real code would serve, and use product-neutral names (an item, an order, a user, a `Status` union) rather than `foo`/`bar` placeholders.**
- **Never use this codebase's own domain vocabulary or constructs in an example.**

## Written for the Page, Never Cited From the Tree
- **An example is constructed for the page and never names a particular file, declaration or line of application code as the thing it demonstrates.**
- **Write the example with product-neutral names (an item, an order, a user), never in this codebase's own domain vocabulary.**
- **Carry the command that produces the current figure where a count of files, modules or call sites matters, and drop the count where it does not.**
- **The configuration an enforcement claim is verified against may be cited**, which `docs/wiki/practices/documentation/forward-references.md` governs
- **An artifact the rule exists to govern may be cited.**
- **A real path, name or value that is part of a transition may be cited**, inside a transitional region, whose refresh condition keeps it true and whose expiry removes it, per `docs/wiki/practices/documentation/transitional-content.md`
- **A design document's block names the real code it proposes**, per `docs/wiki/practices/documentation/design-documents/code-blocks.md`
- **Outside those four, if the sentence reads the same with the name removed, remove the name.**
- **A citation of the tree in a section a change edits is rewritten for the page in that change.**

## An Example Survives a Port to Another Codebase
- **An example makes sense ported whole into an entirely different React and TypeScript codebase.**
- **Rewrite an example whose verdict is visible only by knowing the concrete code it refers to, so that every fact it turns on appears in the example itself.**
- **Removing the concrete name is not enough when the verdict still rests on a fact the page never states.**
- **Product-neutral names pass; this codebase's domain vocabulary and dependence on a real declaration both fail.**

### Declare the Property the Example Turns On
- **Declare an invented declaration carrying the property the example's point turns on, in its own snippet headed by a comment naming an invented path, and have the correct and disallowed snippets import from that path.**

## File Layouts Are Drawn as Trees
- **Draw a hierarchy (a directory and what sits inside it, at any depth) as a tree in a `text` block, using box-drawing characters, never described in prose and never implied by indentation alone.**
- **Use `├──` for every child and `└──` for the last one**, and `│` to carry an open branch down past a nested block.
- **A trailing slash marks a directory**, and its absence marks a file.
- **The root line is the path being described**, with its trailing slash.
- **Annotate with `#`**, aligned into a column, and only where the name does not speak for itself.
- **Omit what is irrelevant.**
- **A tree of a real directory is drawn at folder depth** in a page under `docs/wiki/practices/` or `docs/wiki/reference/`, a rule under `.rule-library/`, a `CLAUDE.md` and a `SKILL.md`, each folder carrying the principle a new file follows.
- **A design document draws the files it names**: a plan, a spec or a record under `docs/engineering-journal/`, and any markdown file outside the set above, may list the files a change adds or touches, and the folder-depth requirement does not reach it.
- **A tree that prescribes a shape draws its files**: the files a module holds, or where a new spec goes, drawn on an invented root, is the illustration the rule exists to give, and the folder-depth requirement does not reach it.

## A Path List Is Not a Tree
- **Write one path, or several unrelated ones, plainly, one per line, labeled where a contrast is the point, with no tree characters.**
- **Draw a tree where containment is what the reader has to see, and a path list where the answer is about the paths themselves.**
- **Never draw a single path as a one-branch tree.**

## Show the Error the Reader Will Hit
- **Show the report where a rule exists because the compiler or the linter reports something.**

## What Always Warrants a Block
- **Give a block to a syntactic form that is required or forbidden.**
- **Give a block to a type-level construct**: a generic, a conditional or mapped type, a `satisfies` clause, a type predicate, an assertion signature
- **Give a block to a naming convention**, shown on a declaration rather than described
- **Give a block to a configuration snippet**, quoted from the actual config file
- **Give a block to a file or folder layout**, drawn as a tree in a `text` block
- **Give a block to a command to run**, in a `bash` block

## Anti-Patterns
- **Lead a block with the point, then show it.**
- **Keep the clearest of several blocks demonstrating the same point, and delete the rest.**

## Wiki Pages and Rule Files Both Need Examples
- **A wiki page describing a pattern carries concrete examples, never prose only on the grounds that the rule file has them.**

Full rule: .rule-library/documentation/code-examples.md
