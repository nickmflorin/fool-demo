---
description:
  'Cross-references inside rule-tree bodies are repo-root paths, not relative links; the wiki page
  links relatively; a rule cites a reference page but never depends on one'
paths:
  - '.rule-library/**/*.md'
  - '.claude/rules/**/*.md'
  - '.github/instructions/**/*.md'
  - 'docs/wiki/practices/**/*.md'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ai.context']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/documentation/mirrored-cross-references.md -->

# Cross-References in Mirrored Pages

The two rule files share one body byte for byte outside their agent-only regions, and the wiki page
sits one segment deeper than the rule files do.

- **Write every cross-reference in a rule-tree body as a repo-root path in plain text**, never as a
  relative markdown link. The rule trees are the library, `.claude/rules/` and
  `.github/instructions/`. This covers the parity markers and every reference to another document.
- **The wiki page is exempt.** It exists at one path, so a relative link resolves there, and its
  `## Sections` navigation depends on them. Repo-root plain-text paths synced from a rule body stay
  as they are.
- **Pages under `docs/wiki/reference/` carry no such constraint.** They mirror nowhere and may link
  relatively into `practices/` or anywhere else.
- **A rule stands alone.** It cites a reference page and never depends on one: it names the scripts,
  lists the values and spells out the shape, because an agent applying it may never open the wiki.
  The reference link points a human to the fuller argument.

```markdown
<!-- Correct: the path names one location, so it reads the same from every tree. -->

The glossary is at `docs/wiki/reference/monorepo/structure/scripts.md`.

<!-- Disallowed: the link counts its climb from the wiki page's depth, so it is wrong in both rule
     trees. -->

See [the glossary](../../reference/monorepo/structure/scripts.md).
```

```text
Disallowed: the requirement is a pointer, so an agent that never opens the wiki has no rule.
  "See `docs/wiki/reference/...` for what to declare."

Correct: the requirement is complete, and the reference is a citation.
  "Declare these three, defined thus; the full glossary is at `docs/wiki/reference/...`."
```
