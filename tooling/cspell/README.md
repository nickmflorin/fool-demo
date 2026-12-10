# @tooling/cspell

This workspace holds the project's own CSpell dictionaries and the driver that keeps them sorted,
deduplicated, lowercased and free of entries no finding needs any more.

The root `cspell.config.mts` reads the dictionary definitions from `@tooling/cspell/dictionaries`
rather than naming the files by path, and `yarn dictionary:check`, `yarn dictionary:fix` and
`yarn dictionary:audit` at the root run this workspace's scripts of the same names.

What it holds and how each part works is
[Reference → @tooling/cspell](../../docs/wiki/reference/workspaces/tooling/cspell/index.md).
