<!-- Generated from .rule-library/documentation/mirrored-cross-references.md by `yarn rules:build` — edit the library file, never this one. Rule body: dc87286390f6 -->

# Cross-References in Mirrored Pages

The two rule files share one body byte for byte outside their agent-only regions, and the wiki page
sits one segment deeper than the rule files do.

- **Write every cross-reference in a rule-tree body as a repo-root path in plain text**, never as a relative markdown link.
- **The wiki page is exempt.**
- **Pages under `docs/wiki/reference/` carry no such constraint.**
- **A rule stands alone.**

Full rule: .rule-library/documentation/mirrored-cross-references.md
