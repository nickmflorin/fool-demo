<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/file.md by `yarn rules:build` — edit the library file, never this one. Rule body: 1a7fb325df82 -->

# The File (code = `file`, path = `file`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This leaf covers the file as a whole: a block at the top, above the first import, attached to no
declaration. A file gets no module-level block by default, and a block summarizing its name or
exports is the banner `docs/wiki/practices/code-quality/style/commenting/comments.md` bans. The
block exists only for context about the file as a whole that is visible nowhere inside it; the
common case is a configuration module (a Vite, ESLint or Playwright config) whose deviations from a
tool's defaults are the only thing worth recording. A file that runs as a command is `script`,
`code-quality/style/commenting/jsdoc/applications/script`, which requires a block.

- **A file gets no module-level block by default.**
- **A block summarizing a file's name or exports is the banner `docs/wiki/practices/code-quality/style/commenting/comments.md` bans.**
- **The block exists only for context about the file as a whole that is visible nowhere inside it.**
- **The what threshold is `why-bound`.**
- **The why radius is `repository`, and it has to apply to the file as a whole: the constraint that shaped it, the tool default it deliberately overrides, the reason it exists apart from a neighbor that looks like it should have held its contents.**
- **The opening is the agent vantage, a predicate saying what the file does as a unit: `Configures`, `Registers`, `Wires`.**
- **A barrel file, whose only job is re-export, gets nothing.**
- **The block takes no tags.**
- **`@file` and `@module` are outside the closed tag vocabulary in `docs/wiki/practices/code-quality/style/commenting/jsdoc/format.md`; the block is a plain description in the JSDoc shape.**
- **Never write an index of the file's contents (that is a banner) or a history of the file (what it replaced, when it was split, who asked for it).**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/file.md
