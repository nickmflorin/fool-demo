---
name: rewriting-jsdoc
description:
  Rewrite the content and shape of a branch's JSDoc blocks, and the comments beside them, against
  the repository's commenting corpus, block by block. Use when the developer asks to sweep, audit,
  clean up or fix the JSDoc, the doc blocks or the comments on a branch, a PR or a set of files,
  when the check runner's jsdoc check reports more than a handful of findings at Stop, or when a
  review finds blocks written in the register of the files beside them rather than the corpus's. It
  inventories every block the change added or touched, classifies each by the declaration beneath
  it, decides per block whether it exists at all, and rewrites or deletes it on the leaf's terms. A
  run names its fixes, among them `extract`, which turns a comment explaining a literal or a span of
  logic into a same-file named declaration, `durable`, which generalizes a specific nothing checks,
  and `link`, which links a backticked construct. Layout and hygiene, such as wrapping and tracker
  references, is the normalizing-comments skill's.
---

# Rewriting JSDoc

A block written from the files beside it copies their register, and a branch of them drifts
together. This skill reads each block against the leaf that governs its declaration and brings it
onto the corpus, deleting what should not exist rather than rewording it.

## Fixes

A run names the fixes it applies with `--fix`, and a fix the run does not name is never applied. The
list is the same in branch mode and in sweep mode. Ten fixes exist:

1. **`existence`**: deletes a block that restates its declaration or carries no why
2. **`vantage`**: rewrites an opening to the vantage of its declaration
3. **`tags`**: removes the `@param`, `@returns` and `@default` tags the block should not carry
4. **`shape`**: makes a block multi-line, with one blank line before its first tag, wrapped at 100
5. **`sentences`**: rewrites a fragment or a run-on into complete sentences
6. **`lists`**: turns a discrete set written as prose into a numbered or bulleted list
7. **`how`**: deletes the sentences that narrate the body, another file or the history of the change
8. **`extract`**: turns a comment explaining a literal or a span of logic into a same-file named
   declaration whose block holds the why
9. **`durable`**: replaces a specific nothing generates or checks (a count, an enumeration, a
   version, a date, a line number, a figure, `currently`) with the general statement, in every
   sentence of the block, and keeps one that carries the sentence's point
10. **`link`**: replaces a backticked name of a concrete construct, which the symbol index of the
    repository's exports knows, with `{@link Name}`, and adds no import

## Modes

Branch mode is the default: steps 1 to 5 below run in the session that invoked the skill, over the
blocks a branch added or touched. Sweep mode runs the same fixes over a named scope through the
sweep engine, which cuts the scope's blocks into shards for `jsdoc-rewriter` agents:

```bash
yarn workspace @tooling/agents jsdoc:sweep --fix existence,vantage,tags,shape,sentences,lists,how,extract \
  --scope packages/pantry --split 2 --out "$CLAUDE_JOB_DIR/tmp/jsdoc-sweep"
```

- **The scope is always named.** `--scope <paths…>`, `--branch <base>` or `--all` selects the files,
  `--exclude <paths…>` narrows the selection, and `--split <n>` lands a large scope area by area.
  Each area gets a `brief.json` and shards of about `--shard-size` blocks (230 by default), cheap
  files apart from hard ones.
- **Bulk mode is on for the shards and off after them.** Before the first shard the session runs
  `yarn workspace @tooling/agents bulk-edit prose`, and after the last one `bulk-edit off`. Under
  the `prose` profile the write gate, the prose deferral, the per-write check runner and the
  doc-debt ledger are skipped for this checkout alone, because the shard agents are the prose
  authors and nothing is deferred to a parent. Every report says the run used bulk mode.
- **A shard is one `jsdoc-rewriter` agent**, on Sonnet at medium effort, briefed with the shard's
  `items.jsonl`, the brief's fixes and its own `ledger` path, for what it cannot settle. Agents on
  disjoint shards run at once, each appending to a ledger no other agent writes. After the last
  shard reports, the session runs `yarn workspace @tooling/agents sweeps:ledger-merge <out>`, which
  combines every shard's ledger into `<out>/ledger.tsv`. The sweep shards source files only: a
  spec's blocks answer to the testing rules, which the agent's digest does not carry, so its
  definition forbids it a spec.
- **The engine's proofs run after each shard.** The syntax tree outside blocks and comments is
  unchanged, and an `extract` inlines back to the same tree. A file that fails is restored and
  ledgered.
- **An area is checked once and committed once.** After its last shard: `sweeps:prove` over the
  area's files, one Prettier pass, one `jsdoc:changed` run whose findings, filtered to the area's
  own files, go to a fixer agent, and one `style(jsdoc)` commit, with the ledger's unsettled lines
  named in the report.
- **No area and no shard runs `local-verifying`, a typecheck, a suite or a lint.** The proofs
  establish that the code is untouched, and a prose-only change runs none of those, per
  `docs/wiki/practices/workflow/verification-commands.md`. The one check past the proofs is a
  typecheck, once at the end of the whole run, of each workspace that gained an `extract`; the
  branch's verification run is the developer's to ask for by name.
- **A pilot precedes a fan-out.** The first area runs alone, and a sample of 40 of its blocks is
  audited on a stronger model than the shards before the remaining areas run.

## Step 1: Read What Each Denial Lists

The leaves attach on write, so none of them is in context until a write is held. Read none of them
before the first edit: make the first edit to each file, and the write gate denies it and lists the
rules that edit is held on. Read every rule under the WRITE GATE heading in full, as direct `Read`
calls issued together in one message so they run in parallel, and make the same edit again. Each
read records its rule for the write gate, where a delegated read returns the same text only after
regenerating it. The denial is the gate's own selection, so it carries the leaves that apply to the
declaration being written, among them `jsdoc/content.md` (the what, the why, the banned how, the
vantage table, staleness and exactness) and `jsdoc/format.md` (the shape, the tags, the single-line
ban and the line length), with `commenting/comments.md` added only where the edit touches a comment
that is not a block, and with no list of leaves kept here.

Where the sweep is priced or scoped before it starts, `yarn rules:governing --held <files>` prints
what a whole-file write to each file is held on, as the estimate.

## Step 2: Inventory the Blocks

List every block the change added or touched, with its kind and what the shape check reports:

```bash
yarn workspace @tooling/agents jsdoc:inventory --base <the pull request's base ref>
```

The base is the pull request's base branch, never `origin/main` by assumption
(`.rule-library/workflow/change-scope.md`). Blocks the branch inherited in the files it touched are
not in the listing and are not swept: a legacy block is left as it is, per the
applying-the-convention clause every leaf carries. Report the count by kind before editing.

## Step 3: Decide Per Block, in This Order

Ask four questions of each block, in order, and stop at the first that settles it:

1. **Does the block exist at all?** A component, an internal function, a module-local constant, a
   props interface, a local variable and a framework export are `why-bound`: the block exists only
   for a why from outside the repository that a reader would otherwise get wrong. Delete the block
   where none survives the two tests: delete the repository and ask what is still true, then ask
   what a competent reader would do wrong without it. A styling why survives only where the
   construction is nonstandard or its loss is a critical defect; a visual regression never counts. A
   block that restates its declaration is deleted, not reworded.
2. **Does the opening follow the vantage?** A component opens on `Renders…` or
   `A component that renders…`; a function, a hook, a method and a class open on a predicate
   (`Loads…`, `Resolves…`, `Owns…`); a constant, a type, an enum and a record this code owns open on
   `Defines…`, and a shape mirroring something outside the code on `Describes…`; a member opens on a
   noun phrase, `Whether…` for a boolean and `The instant…` for a timestamp. A caption, an
   interrogative, a pronoun and a classifier naming the declaration form are all out.
3. **Do the tags and the shape hold?** A component and a member take no `@param` or `@returns`. A
   `@param` that restates its parameter's name comes out, and if one parameter is documented all of
   them are. A `@returns` stays where it says what the type does not, such as what `null` means.
   `@default` goes where a body applies one. Every block is multi-line, has one blank line before
   its first tag, and is wrapped by hand at 100.
4. **Does a comment beside the declaration, or inside its body, explain something an extraction
   would name?** Under the `extract` fix, a comment that explains a literal or a span of logic
   becomes a declaration, per the extraction leaves:
   - A literal with an explanation becomes a constant holding exactly the value the explanation is
     about.
   - A span of logic carrying an explanation becomes a function whose name says the intent and whose
     block says the why.
   - A class list with an explanation becomes a constant holding only the class the explanation is
     about.

   Three limits bind every extraction. The extracted piece stays in the same file. The comment's why
   becomes the new declaration's block, never a second comment. A change that cannot be proved
   behavior-identical is not made: the engine inlines the extracted declaration back at its one use
   and compares syntax trees, and in branch mode the author reads the diff with that same test in
   mind.

Every surviving paragraph after the opening is a why. A sentence that narrates the body, another
file, a framework mechanism or the history of the change is deleted whatever its subject. Every
sentence that survives opens on a capital letter, and one that would open on a code reference (an
identifier, a path, a package name, a flag) opens on a noun phrase naming what the reference is,
with the reference inside it. Under the `durable` fix, every sentence of the block states its fact
only as specifically as its purpose needs, per `.rule-library/documentation/durable-statements.md`:
a specific that carries the sentence's point stays. Under the `link` fix, a concrete construct the
block names in backticks (a type, an interface, a class, a component, a function, a method, an enum
or a constant, declared in the file, imported or neither) becomes `{@link Name}`, per
`.rule-library/code-quality/style/commenting/jsdoc/content.md`, and a literal, a primitive or a
shape stays in backticks. The inventory's `link` finding lists the names the symbol index knows in
each block. In sweep mode a run whose one fix is `link` queues only the blocks with such a name, and
every item that has one lists the names to link.

## Step 4: Apply, and Let the Checks Verify

Edit file by file. The check runner's `jsdoc` cell reports every changed block whose opening, tags
or shape break at `Stop` and holds the turn, and ESLint's `jsdoc/informative-docs` reports a block
that restates its name. Resolve what they report on the leaf's terms, never by rewording toward the
checker. Re-run the inventory once the edits land; it lists findings on no block the sweep touched.

## Step 5: Commit as One Change, and Say What Was Left

Make one `style(...)` commit per sweep, whose body names the shapes it changed, the whys that
survived and what it deliberately left: the inherited blocks, and any class-list constant whose
existence is the extraction rule's question rather than the sweep's. A sweep restructures code only
through the `extract` fix, which stays in the same file and is proved behavior-identical, and the
commit body names each extraction. Where a block belongs on a component that does not exist yet, the
constant keeps its name and loses its block, and the report names it.
