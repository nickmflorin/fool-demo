---
name: normalizing-comments
description:
  Normalize the layout and hygiene of every comment and JSDoc block across many files, mostly by
  script, and never change what a JSDoc block says, in steps that each switch on or off so a run can
  repeat on a subset. The steps wrap every comment and JSDoc block to 100 columns, expand
  single-line JSDoc blocks, strip tracker and plan references, queue sentences that open on a
  lowercase letter and comments carrying a count, a version or a date nothing checks, judge inline
  comments, history wording and those queues through the comment-judge agent, hand code lines past
  100 columns to wrapping-strings, and verify the result. Use when the developer says "sweep the
  comments", "re-wrap the comments", "wrap comments to 100", "strip the issue references from
  comments", "clean up the inline comments", or invokes /normalizing-comments. Rewriting what a
  block says is the rewriting-jsdoc skill's, and a long string is the wrapping-strings skill's.
argument-hint:
  '[--steps wrap,expand,refs,case,durable,judge,long-lines,verify] [--list <file>|--area <prefix>]'
---

# Normalizing Comments

A comment written by hand drifts from the rules in the same direction across a branch: wrapped
early, citing a tracker, narrating the code beside it. This skill brings a set of files onto the
corpus in steps, each a separate switch, so a later run repeats only the step that needs it, such as
re-filling comments to 100 columns after an edit. It changes comments, JSDoc wrapping and the long
lines that code carries, and never behavior. A block's wording beyond wrapping and reference removal
is `rewriting-jsdoc`'s, and this skill only appends the candidates to a ledger for it.

## 1. Read the Arguments

Settle two things before running anything:

- **The steps**: any subset of `wrap`, `expand`, `refs`, `case`, `durable`, `judge`, `long-lines`
  and `verify`. With no step named, run all of them in this order. A re-wrap alone is
  `--steps wrap`.
- **The files**: a list file (`--list <file>`, one path per line) or a path prefix
  (`--area <prefix>`). With neither, and no `--scope`, `--branch` or `--all`, the files the branch
  changed against the base its pull request targets, which the command resolves as the default of
  `--branch`.

Never include a generated, vendored or gitignored file, a migration, `.github/instructions/` or
`docs/engineering-journal/`. A generated file is rewritten by its generator, a migration is applied
history, and the journal is superseded rather than edited.

## 2. Run the Deterministic Steps

The script owns every step that has one right answer. Run it as a dry run first, then again with
`--apply`:

```bash
yarn workspace @tooling/agents comments:reflow \
  --steps wrap,expand,refs-auto,case,durable,queues --dry-run --list <file> --queue-out <dir>
```

Swap `--list <file>` for `--area <prefix>` to sweep a folder, and drop a step from `--steps` to
leave it off.

1. **Wrap**: reflows every comment and JSDoc block greedily to 100 columns and never exceeds it. It
   re-fills a block wrapped early too, so the result does not depend on how the block was wrapped
   before. As it reflows a bare block comment, it realigns the continuation lines with the first
   line's text (the opener column plus three), so a block left at another indent is a defect the run
   removes, never a block it skips.
2. **Expand**: turns a single-line JSDoc block into a multi-line one, because the format ban on
   single-line blocks makes the one-line form a defect whatever its content.
3. **Refs**: strips a tracker or plan reference from a comment automatically where removing it is
   unambiguous, and queues every reference whose sentence needs recasting. A test title is a string,
   so this step never touches one; step 3 covers the titles.
4. **Case**: queues every comment with a sentence opening on a lowercase letter, a backtick, a quote
   or a digit, or carrying a `--` stand-in for an em dash outside a directive.
5. **Durable**: queues every comment and JSDoc block carrying a specific nothing generates or
   checks, to `durable.jsonl`, with a reason per kind: `count`, `enumeration`, `version`, `date`,
   `location`, `temporal` or `measure`. A directive, a `cspell:` list, fenced code, a tag line, a
   list item that is data, a URL and a figure inside backticks are skipped.
6. **Queues**: writes the inline-comment, reference, history, case, durable and TODO queues to
   `--queue-out`, one entry per comment.

## 3. Judge the Queues Through Agents

The judgment steps need reading, so agents do them, on queues the script wrote. The main session
shards and dispatches and does not judge.

- **Arm bulk mode before dispatching.** Run `yarn workspace @tooling/agents bulk-edit prose` before
  the first `comment-judge` shard goes out, and `yarn workspace @tooling/agents bulk-edit off` once
  the last has reported. The scoped run prints a `ProseNote` saying so, and the session relays it to
  the developer as the command printed it.
- **Shard by file**, about 230 inline entries per shard, so no file is split across agents. A
  comment in more than one queue appears in one shard and is handled once. Spec files form shards of
  their own, apart from source.
- **Dispatch `comment-judge`**, Sonnet at medium for a source shard and Haiku at medium for a spec
  shard, a bounded number at once. The harness caps concurrent subagents at 20, so a larger queue
  runs in waves under that cap.
- **Brief each agent with what it owns and nothing more**: its shard directory, the files in its
  queues, the ledger file it appends to, and the run's active steps, copied verbatim from its
  `--steps`, since the agent makes only the judgments those steps name. The agent definition carries
  the judgment rules, so the brief restates none. It adds one instruction the agents drop otherwise:
  a deleted comment loses its whole line, indentation included, because a leftover indented line
  breaks the formatting of the next one.
- **Dispatch the `comment-judge` type and no other.** The write gate refuses a comment written from
  outside the prose audience, and a general worker agent would be refused on every entry.
- **The judge works the case queue too.** In a comment, it recasts each flagged sentence to open on
  a capital or on a noun phrase naming the reference, and replaces a `--` stand-in with a colon, a
  new sentence or parentheses, as the prose-style rule gives for an em dash. A flagged JSDoc block
  goes to the ledger, because its wording is `rewriting-jsdoc`'s.
- **The judge works the durable queue too.** In a comment, it replaces each flagged specific with
  the general statement, or keeps it where it carries the sentence's point, per
  `.rule-library/documentation/durable-statements.md`. A flagged JSDoc block goes to the ledger as a
  `durable:` line, for `rewriting-jsdoc`'s `durable` fix.
- **Give two agents no file in common.** Ask each for the short report its definition describes.
- **The judge never edits a test title.** The engine's proof treats every string as code, so one
  changed title discards every comment fix in its file, and loosening the proof would pass any title
  change, including one a test runner selects by.

### Removing Tracker References From Test Titles

A test title ending in a tracker reference is listed in a queue of its own, `titles.jsonl`, apart
from the shards. A deterministic script removes only the trailing reference and leaves the rest of
the string byte for byte. The first command writes the queue from the same file list as step 2, and
the second removes the listed references (`--dry-run` reports without writing):

```bash
yarn workspace @tooling/agents comments:title-refs --list <file> --queue-out <dir>
yarn workspace @tooling/agents comments:title-refs --queue <dir>/titles.jsonl
```

Run the second command after the proof in step 5 has passed, because the proof reads a changed title
as a code change and restores its file. A title whose reference is not trailing, or whose last
segment would be left with no words, is not queued and is edited by hand.

The ledger lines the agents append are JSDoc candidates, and the judge never extracts: it ledgers
each extraction candidate as an `extract:` line for `rewriting-jsdoc`'s `extract` fix. They wait for
the hand-off in step 7, which names the extraction candidates, and this skill does not act on them.

## 4. Fix the Long Code Lines

Run `long-lines` when code lines past 100 columns remain after the earlier steps. The step runs the
`wrapping-strings` skill over the same files, which splits a long string or test title into a `+`
chain of packed pieces by script, re-packs a chain wrapped early, and leaves a `cn()` class list to
be split across its arguments by hand.

- **A split title uses `+`, never a template or a bare multi-line string.** Prettier collapses a
  test call whose title is a single string back onto one line, which undoes the fix at the next
  format.
- **Prove string content is unchanged.** Each affected string's concatenated value is compared
  before and after, by the script as it writes and by the engine's proof after it, and any file
  whose value differs is reverted.

## 5. Verify, Once, at the End

Run `verify` after every other step has finished, over the combined result:

1. **The engine's proofs**:
   `yarn workspace @tooling/agents sweeps:prove --kind comments --scope <paths…>` compares each
   changed file against the base, ignoring comments (the syntax tree and the string literals of a
   script, the code outside the comments of a YAML or other hash-comment file, the invariants of a
   markdown file), and a file that fails is restored. A script's directive comments, such as an
   `eslint-disable` or `@ts-expect-error`, are not ignored: adding, removing or changing one fails
   the file. Run it on every changed file, never a sample, because a script that edited titles once
   dropped `it(` from 17 files and nothing else caught it.
2. **Prettier**: format the changed files with `yarn exec prettier-write <files>`.

Fix everything the two report, then run each once more at most. The sweep runs nothing else: no
`local-verifying`, typecheck, suite or lint, per area or at the end. A comment sweep changes no
code, the proofs are what establish that, and the one verification run of the branch is the
developer's to ask for by name once the whole sweep is committed, per
`docs/wiki/practices/workflow/verification-commands.md`.

## 6. Search With Portable Patterns

A step that needs a pattern search through the shell uses `git grep -E` with `[[:space:]]` and never
`\s`. The extended expressions `git grep -E` reads have no `\s`, and a pattern written with it
matches nothing and reports a clean tree. Find a title that still carries a reference with:

```bash
git grep -nE "(it|test|describe)(\.each)?\(.*#[0-9]+" -- <files>
```

## 7. Hand Off and Commit

Make one `style(...)` commit per sweep. Its body names the steps that ran, the files they covered,
the TODOs the judgment deleted, so each can become an issue, the number of ledger lines handed to
`rewriting-jsdoc`, and the extraction candidates among them, which its `extract` fix takes. Run
`rewriting-jsdoc` over the ledger before the final push when the ledger is not empty.
