# The Rule Trees

A rule is one source file and up to four kitchens, and the same stem names all of them but a wiki
page that argues several rules. One face is edited by hand and the others are derived from it or
kept level with it, so the question a reader asks of any face is whether it is written, generated or
linked. The paths show the shape every rule shares:

```text
.rule-library/<stem>.md                        the source, edited by hand
.claude/rules/<stem>.md                        a symlink to the source, where the rule attaches on a read
.github/instructions/<stem>.instructions.md    the Copilot mirror, generated from the source
docs/wiki/practices/<stem>.md                  the argued page, written by hand and pinned by digest
.rule-cards/<stem>.md                          the requirements card, generated where the rule names write
```

The requirements card is not a face: it is the cut of the source's requirements that a write-gate
denial carries, and [Generation and Pins](./generation.md#requirements-cards-and-card-bundles)
describes how the build writes it.

## The Faces of a Rule

Every face of a rule but its wiki page shares its stem, so a reader finds one from another by
swapping the directory and the suffix. The wiki page shares the stem too unless the rule's `Parity`
comment names a page at another stem. Four faces exist:

1. **Library**: the source, which holds the rule's frontmatter and body and is the only face edited
   as the rule itself
2. **Index**: a symlink to the source, present only where the rule loads on a read
3. **Copilot mirror**: a generated copy of the source for Copilot, which has no hook layer
4. **Wiki page**: the argued page, which explains why the rule holds and pins the source by a
   digest, and which may argue other rules beside it

### The Library

The library at `.rule-library/` holds the source of every rule, whether or not the rule attaches on
a read. Its file opens with the frontmatter that [Frontmatter Fields](./frontmatter.md) describes,
then a `<!-- Parity: keep in sync with ... -->` comment naming the rule's wiki page, then the body.

The harness never scans the library. A rule that only matters while writing keeps its body here and
has no link elsewhere, and a hook hands the agent its requirements card, or its library path, when a
matching file is written, as [The Write Gate](./write-gate/index.md) describes.

The body may fence a paragraph that only Claude can act on in an agent-only region, which the mirror
leaves out. [Generation and Pins](./generation.md) describes the markers.

### The Index

The index at `.claude/rules/` is the one directory Claude Code scans for rules, so a rule is loaded
on a read only if the index holds a link to it. Each entry is a relative symlink that resolves into
the library at the same stem, and the checks refuse an entry that is a regular file, which is the
shape a Windows checkout without `core.symlinks` produces and which the harness would load as a
one-line rule.

A committed link is tracked and is written once, with its rule, by `yarn rules:scaffold`. The index
holds no body of its own.

### The Copilot Mirror

The mirror at `.github/instructions/` is what Copilot reads, since Copilot attaches an instruction
by its `applyTo` glob and has no hook that could hand it a pointer. `yarn rules:build` writes one
mirror file per library file that a Copilot feature reads, and CI fails when a committed mirror
differs from what the build would write. A mirror is never edited by hand, and each carries a
generated marker naming the library file it came from.

A rule fenced whole for Claude has no shared body and gets no mirror, and neither does a rule that
no Copilot feature reads.

### The Wiki Page

The wiki page at `docs/wiki/practices/` argues why a convention exists, where the rule states what
to do, so the two differ in voice and are not compared byte for byte. The page instead pins the
rule: it carries a `Rule-sync` marker holding a digest of the rule body it was last reconciled
against, and the check fails when the rule changes and the page does not.

A page may argue several rules, so that a rule split into parts keeps one argument. The rule's
`Parity` comment names the page that argues it, and that page carries one pin per rule it argues.
The pin for the rule at the page's own stem is unnamed, and the pin for any other rule names that
rule's stem and sits under the section that argues it:

```text
<!-- Rule-sync: 0123456789ab -->                               the rule at the page's own stem
<!-- Rule-sync: 0123456789ab code-quality/example/part -->     a rule at another stem
```

The diagram shows a page that argues a rule and one of its parts, with each arrow pointing from a
pin on the page to the rule it pins:

```text
docs/wiki/practices/<stem>.md
  ├── <!-- Rule-sync: … -->               ──▶ .rule-library/<stem>.md        its Parity names the page
  └── ## The Part's Section
        <!-- Rule-sync: … <stem>/part -->  ──▶ .rule-library/<stem>/part.md   its Parity names the page
```

A rule argued on another stem's page has no page at its own stem and no entry in the wiki index,
which lists pages rather than rules. A page whose convention a tool enforces may argue no rule at
all: it names the tool in an `<!-- Enforced-by: <checker> -->` comment instead, in the forms a
rule's `tool` entry takes in its `by`.

A review lens, a library file under `review-focus/`, is the one rule with no page. It lives in the
library so the review bundler can find it.

## The Edit Path

A rule is changed in the library, and the other faces follow in a fixed order. The wiki page and its
pin are the only follow-up that takes judgment, since a person reads the page against the new body
before the pin moves:

```text
edit the library file
        │
        ├──▶ yarn rules:build ──────────▶ the mirror is rewritten
        └──▶ read the wiki page against the new body, and correct what it now argues falsely
                       └──▶ yarn rules:repin <stem> ──▶ the pin takes the digest of the new body
```

A pin that moves without that reading defeats its purpose. The command rewrites the marker whenever
it is run and cannot tell whether the page was read, so the skill that changes a rule names the
reading as a step before the pin moves.
