<!-- Rule-sync: 1a7fb325df82 -->

# The File (code = `file`, path = `file`)

This leaf is the file as a whole: a block at the top, above the first import, attached to no
declaration. It is a leaf on its own, because a file has no children in the taxonomy (everything
inside it is one of the other kinds), and it is the one application whose block annotates nothing
the compiler checks. The rule does not reach a test file: a `*.test.*` or `*.spec.*` file is outside
it.

A file gets no module-level block by default. Its name says what it is, its exports say what it
offers, and a block summarizing either is a banner in JSDoc clothing, which
[Comments and Deferred Work](../../comments.md) bans on the same reasoning. The block exists for
context that is about the file as a whole and visible nowhere inside it, and the common legitimate
case is a configuration module (a Vite, ESLint or Playwright config) whose shape is dictated by a
tool and whose deviations from the tool's defaults are the only thing worth recording. A file that
runs as a command is the exception, and a leaf of its own: [The Script](./script.md) is met by a
reader who has not opened it, so its block is required rather than earned.

The what threshold this leaf states (`why-bound`) and the why radius (`repository`) are defined in
[Two Thresholds, Not One](./index.md#two-thresholds-not-one), and the vantage an opening is written
from in [The Opening Follows the Vantage](./index.md#the-opening-follows-the-vantage).

- **What**: `why-bound`. A file's name and path say what it is, and its exports say what it offers,
  so a sentence summarizing either is a banner in JSDoc clothing. The what is written only to
  introduce a why.
- **Why**: `repository`, and it has to apply to the file **as a whole**: the constraint that shaped
  it, the tool default it deliberately overrides, the reason it exists apart from a neighbor that
  looks like it should have held its contents. Context belonging to one declaration is documented
  there, never hoisted to the top.
- **Reader**: someone opening the file, who has its name, its path and everything in it
- **Opening**: the **agent** vantage, a predicate saying what the file does as a unit: `Configures`,
  `Registers`, `Wires`. A barrel file, whose only job is re-export, gets nothing.
- **Tags**: none. `@file` and `@module` are outside the closed tag vocabulary in
  [Format](../format.md); the block is a plain description in the JSDoc shape.
- **Never**: an index of the file's contents (that is a banner) and a history of the file (what it
  replaced, when it was split, who asked for it)

```typescript
// Disallowed: an index of the file's contents, which the file itself is.
/**
 * Contains the renderer build config for the capture console: the React Router plugin, the path
 * aliases and the dev server port.
 */
import { reactRouter } from '@react-router/dev/vite';
```

```typescript
// Correct: a constraint on the whole file that nothing inside it states.
/**
 * Configures the renderer build for the capture console.
 *
 * The renderer is built by React Router's Vite plugin and the main process by electron-vite, and
 * the two cannot share a config: electron-vite's `renderer` entry expects an index.html the router
 * plugin does not produce.
 */
import { reactRouter } from '@react-router/dev/vite';
```
