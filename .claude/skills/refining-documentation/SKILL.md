---
name: refining-documentation
description:
  Run a complete documentation pass over one scope by running four skills in order,
  normalizing-comments, then wrapping-strings, then rewriting-jsdoc, then rewriting-prose, each step
  switchable and each landing on its own, with one report naming what each child did and what its
  ledger holds. Use when the developer asks for a documentation pass, a full comment and docs sweep,
  or to bring a package, a directory or the whole repository's comments, JSDoc and markdown onto the
  rules together, or invokes /refining-documentation. A single kind of fix is its child skill alone.
argument-hint:
  '--scope <paths…> | --branch <base> | --all  [--steps comments,strings,jsdoc,prose] [--fix
  <child>=<list>]'
---

# Refining Documentation

Four skills bring four kinds of text onto the same corpus through one engine: `normalizing-comments`
for the layout and hygiene of comments, `wrapping-strings` for the code lines a string pushes past
100 columns, `rewriting-jsdoc` for what a JSDoc block says, and `rewriting-prose` for markdown
pages. Run alone, each leaves the other kinds as they were. This skill runs them in order over one
scope, so a package or the whole repository comes onto the rules in one pass, and each child still
lands on its own.

## Arguments

- `--scope <paths…>`, `--branch <base>` or `--all` names the scope, and `--split <n>` and
  `--exclude <paths…>` pass through to every child unchanged, so the four sweeps land area by area
  over the same areas.
- `--steps comments,strings,jsdoc,prose` names the children to run, in the order they always run; a
  step left out is skipped. The default is all four.
- `--fix <child>=<list>` names a child's fix list, as `--fix jsdoc=existence,vantage`,
  `--fix prose=sentences,lists` or `--fix strings=pack`, which `wrapping-strings` takes as its
  `--steps`. A child with no list runs every fix it has, except that `rewriting-prose` never applies
  its `durable` fix to a page under `docs/engineering-journal/`.

## The Order, and Why

1. **`normalizing-comments`** first: it wraps, expands and strips comments by script and judges the
   inline comments, so the JSDoc step reads blocks in their final layout and the extraction
   candidates the judge ledgered are already known. Its `case` and `durable` steps queue the
   sentences the judge recasts and the specifics it generalizes. It runs without its `long-lines`
   step, which is the next child run on its own.
2. **`wrapping-strings`** second: it splits and re-packs the strings that push a code line past 100
   columns once the comment layout around them has settled, and its proof reads a `+` chain as the
   one string it evaluates to, so no value the JSDoc step reads has changed.
3. **`rewriting-jsdoc`** third: it rewrites what each block says, generalizes a block's brittle
   specifics under its `durable` fix and makes the `extract` fixes, so the prose step's reference
   pages are held to declarations whose blocks are already on the corpus.
4. **`rewriting-prose`** last: it rewrites the pages, its `durable` fix reaching wiki pages and
   library rules alone, and any reference statement a JSDoc change made false is drift the prose
   step ledgers rather than a page edited before its subject settled.

## Procedure

1. State the scope, the steps and each child's fix list before anything runs.
2. Run each step as its own skill, in order, following that skill's page in full: its scope
   resolution, bulk mode on and off around its shards, its proofs and checks once per area, its
   commits by area, and its ledger. The next step starts only once the one before has committed its
   last area, so each child's proof reads a tree the one before left committed.
3. Bulk mode is turned on by each child for its own shards and off after them, never once for the
   whole pass: the comment and JSDoc steps run their shard agents under the `prose` profile, and the
   gap between steps is where the session's own writes, such as a fix the diff review called for,
   are held by the gate again.
4. Nothing in the pass runs `local-verifying`, a typecheck, a suite or a lint; the two checks past
   each child's proofs are `wrapping-strings`' re-lint of the files it changed, read for
   `@stylistic/max-len` alone, and `rewriting-jsdoc`'s end-of-run typecheck of the workspaces that
   gained an `extract`, which that child runs once when its last area is committed.

## Report

One report covers the pass, and states for each child, in order: the areas and shards it ran, its
counts per fix, the proof's result, the commits it made, and every line its ledger holds, as
`path:line | reason`, with the queue of strings `wrapping-strings` could not split in the same form.
A step that was skipped is named as skipped. The report then lists what the ledgers and the queue
hand to the developer: each drift, each extraction candidate the inline-back proof could not clear,
each `move:` and `structure:` line, each page past 400 lines, and each queued string the session
left long.
