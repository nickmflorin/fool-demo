<!-- Rule-sync: dc87286390f6 -->

# Cross-References in Mirrored Pages

This page sets how a page under `practices/` refers to another document, given that its body has to
read correctly from three different locations at once.

## Content

A practices page and its two rule-tree counterparts cover one subject at three different depths, and
the two rule files share one body byte for byte outside their agent-only regions. The two rule trees
sit at the same depth, `.rule-library/<path>.md` beside
`.github/instructions/<path>.instructions.md`, so a link that climbs to the repository root resolves
from both of them. That is the only relative link the shared body can carry correctly, and it holds
only until the link is copied or the rule is moved:

- **A link to another rule is wrong in one tree.** The other rule's file is `x.md` in the library
  and `x.instructions.md` in the mirror, so no relative link to it names a file that exists in both.
- **A link carried between the page and the rule is off by one.** The wiki page sits one segment
  deeper than its rule: `../../reference/monorepo/structure/scripts.md` is correct from
  `docs/wiki/practices/monorepo/`, but from `.claude/rules/monorepo/` the same bytes climb only to
  `.claude/` and name a `reference/` directory that does not exist there.
- **A move to another depth breaks every outward link.** The number of `../` segments is fixed by
  where the rule sits, so a rule moved up or down a directory takes links that no longer reach the
  root.

Rule-tree bodies therefore name one location rather than a direction: a repo-root path in plain text
is correct from every tree, at every depth and after every move, because it does not depend on where
the reader is standing.

The wiki page is exempt. It exists at exactly one path, so a relative markdown link resolves there,
and the wiki's own conventions depend on relative links, from `## Sections` navigation to inline
citations. Substance synced from a rule body keeps its repo-root plain-text paths as-is rather than
converting them to links; both forms are correct in wiki prose.

### What Belongs Here

This page sets the two rules that govern a reference out of a mirrored body: how its path is
written, and what the reference is allowed to carry.

### What Does Not

How the mirror itself works belongs to [Practices](../index.md). A reference out of a page under
`reference/` is outside this page altogether, because such a page exists at exactly one path and its
references are unconstrained.

## Write Repo-Root Paths, Not Relative Links

A rule-tree body writes every cross-reference as a repo-root path in plain text, never as a relative
markdown link:

```markdown
<!-- Correct: the path names one location, so it reads the same from every tree. -->

The glossary is at `docs/wiki/reference/monorepo/structure/scripts.md`.

<!-- Disallowed: the link counts its climb from the wiki page's depth, so it is wrong in both rule
     trees. -->

See [the glossary](../../reference/monorepo/structure/scripts.md).
```

The parity markers already name repo-root paths, which is why they survive being copied between
trees unchanged.

## Cite, Never Depend

An agent applying a rule from `.claude/rules/` may never open the wiki. The rule therefore states
its requirement completely: it names the scripts, lists the values and spells out the shape. The
reference link points a human to the fuller argument.

> "See `docs/wiki/reference/...` for what to declare" is a rule with a hole in it.
>
> "Declare these three, defined thus; the full glossary is at `docs/wiki/reference/...`" is a rule
> with a citation.

The practical consequence is that a subject with both a prescriptive and a descriptive face becomes
**two pages, not one shared page with a pointer**: a rule in `practices/` that stands alone, and a
glossary in `reference/` that explains and costs it out. Take a convention for workspace scripts:
its practices page states what every `package.json` must declare, and its reference page is the
glossary that explains each script. The failure mode to watch is the practices page degenerating
into a pointer, which ships the rule trees a rule with no content.
