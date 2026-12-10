<!-- Generated from .rule-library/ui/design/layout-stability/refetch-continuity.md by `yarn rules:build` — edit the library file, never this one. Rule body: 63ec4c14c44c -->

# Refetch Continuity

Content the reader already has stays on screen while it is fetched again. A refetch changes how the
content looks while it waits, never whether it is there.

## A Refetch Never Replaces Content
- **Stale content stays on screen and indicates that it is reloading.**
- **Dropping back to a skeleton on revalidation is disallowed.**
- **In a React Router route, the indication is the dim treatment in `docs/wiki/practices/code-quality/react-router/search-param-writes.md`.**

Full rule: .rule-library/ui/design/layout-stability/refetch-continuity.md
