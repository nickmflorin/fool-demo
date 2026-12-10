<!-- Generated from .rule-library/code-quality/collections.md by `yarn rules:build` — edit the library file, never this one. Rule body: e5313d365560 -->

# Collections

This rule covers reordering an array, searching one repeatedly, and holding a regular expression.
Nothing lints any of them: `unicorn/no-array-sort`, `unicorn/no-array-reverse` and
`unicorn/prefer-set-has` are installed and not enabled in
`tooling/eslint/src/configs/base/unicorn.mjs`.

## Reordering an Array Copies It
- **An array the function did not create (a parameter, a prop, state, loader data, a cached or module-scope array) is never reordered with `sort`, `reverse` or `splice`, and never written through an index.**
- **The copying methods replace them: `toSorted`, `toReversed`, `toSpliced`, and `with` for one element.**
- **An in-place `sort` or `reverse` stays correct on an array the same function built, written as a statement of its own.**

## A Repeated Lookup Goes Through a Set or a Map
- **A membership test repeated for each element of another collection goes through a `Set` built once, before the iteration, and is tested with `has`, never with `includes` on an array.**
- **A lookup by key repeated for each element of another collection goes through a `Map` built once, before the iteration, keyed on what is looked up, and is read with `get`, never with `find`.**
- **Building the `Set` or the `Map` inside the callback is the same defect.**
- **The `Set` or the `Map` is declared as one expression: `new Set(ids)`, `new Map(larder.map(item => [item.id, item]))`.**
- **A single test or lookup stays `includes` or `find`, and so does a test against a fixed literal of a few members, such as a tuple of units declared `as const`.**
- **A `get` that misses is handled as `docs/wiki/practices/code-quality/style/lookup-misses.md` requires: thrown, logged with the dropped ids, or a documented silent fallback.**

## A Constant Pattern Is Declared Once and Holds No State
- **A regular expression built from no runtime value is a module-scope constant, named for what it matches (`style/variable-naming.md`), never a literal inside a function body or a callback, where it is built again on every call.**
- **A module-scope pattern carrying the `g` or `y` flag is never passed to `test` or `exec`, which advance its `lastIndex` on a match, so the next call from any caller, `matchAll` included, starts searching from there.**
- **A module-scope pattern that needs `g` is used only through the `String` methods: `replace`, `replaceAll`, `match`, `matchAll`, `split` and `search`.**

Full rule: .rule-library/code-quality/collections.md
