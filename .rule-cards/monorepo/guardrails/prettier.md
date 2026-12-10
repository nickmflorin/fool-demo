<!-- Generated from .rule-library/monorepo/guardrails/prettier.md by `yarn rules:build` — edit the library file, never this one. Rule body: bae8319b1dfe -->

# Prettier Configuration Is Root-Only

The repository has exactly two committed formatting configuration files, both at the root:

A third may sit beside them and is never committed:

Never create any of the three inside a workspace. A workspace never declares a `.prettierrc`,
`.prettierrc.json`, `.prettierrc.yaml`, `prettier.config.*`, a `prettier` key in its `package.json`,
or an ignore file of either kind, whatever it would set. A stray one is deleted and anything
load-bearing in it folded into the root files.

A width exception for a few awkward files is still not allowed. A file that should not be formatted
belongs in the root `.prettierignore`; a file that should be formatted is formatted at the same
parameters as everything else.

## Ignore entries
- **Write entries in the root `.prettierignore`, anchored at the repository root.**
- **Every entry suppresses something Prettier would otherwise reformat, and a comment names what.**
- **Never add an entry for a file Prettier has no parser for, such as `.env`, `*.log`, `.DS_Store` or a binary asset, or for `node_modules/`.**

## A Full Run Covers Every File, and a Local File Never Fails It
- **A file that is never to be formatted, such as a vendored or generated tree, goes in an ignore file.**
- **A file a run should not hold to account goes in neither ignore file, and is named as local.**
- **Name the work as local to have a full run report it.**
- **A package's bare `prettier` script covers every file the package owns, and the narrow run takes a name of its own, `prettier:changed`.**

## Workspace scripts
- **The path-based form is a script exception, never a config exception: such a package still reads the one root `.prettierrc.yaml`.**

Full rule: .rule-library/monorepo/guardrails/prettier.md
