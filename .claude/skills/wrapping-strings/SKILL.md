---
name: wrapping-strings
description:
  Fix every code line past 100 columns that a string carries, across a scope, mostly by script, in
  two steps that each switch on or off. The split step turns a long string, template or template
  expression into a `+` chain of pieces packed to 100 columns, and the pack step re-flows a `+`
  chain that was wrapped early; the script proves each runtime value unchanged byte for byte, and
  what it cannot split is queued and worked by hand. Use when the developer says "fix the long
  lines", "wrap the strings", "split the long strings", "max-len", "lines over 100", or invokes
  /wrapping-strings. Wrapping comments and JSDoc blocks is the normalizing-comments skill's.
argument-hint: '--scope <paths…> | --branch <base> | --all | --list <file>  [--steps split,pack]'
---

# Wrapping Strings

Every `@stylistic/max-len` violation in the repository is fixed, and a line is packed out to 100
columns before it breaks, whatever construct carries it: a test title, a test case, a string
literal, a template, a concatenation chain or a multi-line string. This skill brings the strings of
a scope onto that rule by script, so a session reads only what the script could not split.

A long string becomes a `+` chain of packed literal operands, because that is the one shape that
keeps the value and survives the next format. A string continued with a backslash, or a template
broken across lines, carries the line break or the next line's indentation into its value, and
Prettier puts a test call whose title is a single string back onto one line. Where the text falls
into several sentences, a `[...].join(' ')` of one sentence per element reads better, and the
session writes that by hand: the script never produces one.

## 1. Read the Arguments

Settle two things before running anything:

- **The scope**: `--scope <paths…>`, `--branch <base>`, `--all` or `--list <file>`, taken as
  `comments:reflow` takes them. Name one, and spell `--all` out rather than assuming it.
- **The steps**: `split`, `pack`, or both. With no step named, run both, in that order.

Never include a generated, vendored or gitignored file, or a migration: a generated file is
rewritten by its generator, and a migration is applied history. The three Tailwind class-name lines
under `ui/base/src/shadcn/` stay past 100 columns by the developer's decision, so restore them after
the apply wherever the scope reaches them.

## 2. Run the Script, Dry Then Applied

Run the script as a dry run first, which is its default, read what it would change, then run it
again with `--apply`:

```bash
yarn workspace @tooling/agents strings:reflow --steps split,pack --scope <paths…> \
  --queue-out <dir>
```

1. **Split**: rewrites every string, no-substitution template or template expression that pushes a
   line past 100 columns into a `+` chain of pieces broken at spaces, each piece packed to 100
   columns. Prettier decides where a chain's operands sit (after an `=`, one indent deeper inside a
   call, in parentheses after `return`), so the script formats its provisional split with the file's
   Prettier configuration, measures the columns Prettier gave each piece, re-cuts the pieces against
   them and formats again until nothing moves. The quotes follow Prettier, and the script proves
   each file's runtime string values and syntax unchanged before it writes.
2. **Pack**: re-flows an existing `+` chain of literals that was wrapped early to the same packing,
   through the same loop. A second run changes nothing.

The script never touches a tagged template, a template holding a newline, a JSX attribute or JSX
text, a regex, a directive, an import or export string, an enum initializer, a literal type, a
property key, a value under `as const` or a line a `max-len` disable comment opts out. It writes
each of those, every single token longer than the room on its line, and a chain whose layout never
settles, to `<dir>/unsplittable.jsonl` as `{path, line, reason}`. A file Prettier would reformat
before any split is excluded, so the diff carries string changes alone.

## 3. Read the Proof the Script Ran

The script formats what it writes and proves every file before writing it: the string stream of the
file is identical and the syntax tree, with each `+` chain flattened, is the same. There is nothing
to format or prove again, and the engine's `sweeps:prove` is not run here: its syntax proof reads an
unparenthesized `prefix + 'a' + 'b'` as a change, which the script's own proof accepts because
concatenation keeps its value. A file the script's proof refused is counted as `failed` and left as
it was.

A split turns a literal's type from the literal to `string`, so a value typed against a literal
union or read through `typeof` can stop compiling. The branch's one typecheck, at the end of the
whole run, is where those surface, and each is repaired by hand (an `as const` or a declared type).

## 4. Re-Lint the Changed Files and Work the Queue

Lint the changed files with `mcp__eslint__lint-files` and read only the `@stylistic/max-len`
reports, then work each line still reported and each entry in `unsplittable.jsonl` by hand:

- **A `cn()` class list** splits across the function's arguments, one group of classes each.
- **A JSX attribute** takes an expression container holding the chain, as `{'a' + 'b'}`.
- **A tagged template** is restructured by the session, which reads the tag first, because a tag
  receives the literal's pieces and a split it cannot see changes what it returns.
- **A single token longer than the room**, such as a URL, a path or a hash, stays as it is and is
  reported.

Every other reason in the queue is reported as it stands. A file edited by hand goes through
Prettier and the proof once more, and no further.

## 5. Hand Off

The report names the files the script and the session changed, each queue entry left with its path,
line and reason, and every file the proof restored. No local verification runs inside the sweep: the
proof establishes that every value is unchanged, and the branch's one verification run is the
developer's to ask for by name, per `docs/wiki/practices/workflow/verification-commands.md`.
