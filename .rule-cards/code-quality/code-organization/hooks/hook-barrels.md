<!-- Generated from .rule-library/code-quality/code-organization/hooks/hook-barrels.md by `yarn rules:build` — edit the library file, never this one. Rule body: 673d8881ce4c -->

# Hook Barrels

`hooks/`, or a folder under it, carries an `index.ts` only where its hooks need exposing outside
that folder and one of two cases holds:

The rest of the rule decides what is heavy and what sits outside the index:

- **What the index exports is light**, which is the usual case.
- **Every hook the index exports imports the same heavy dependency**, which is the rare case.
- **Heavy means a third-party UI library, or a similar dependency, that is not already in the bundle.**
- **A hook's weight includes what it imports in turn.**
- **A hook with a heavy dependency stays out of an index of light hooks**, and is imported by its concrete path.
- **A mixed folder is correct**: the light hooks sit in the index, and the heavy ones sit beside it.
- **A consumer imports a hook through the index that exports it**, and an excluded hook by its concrete path.
- **In a package, an excluded heavy hook needs its own entry in the `exports` map**, since a wildcard is refused, per `docs/wiki/practices/monorepo/structure/explicit-exports.md`.

Full rule: .rule-library/code-quality/code-organization/hooks/hook-barrels.md
