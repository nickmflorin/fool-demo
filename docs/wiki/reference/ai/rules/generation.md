# Generation and Pins

Three of a rule's faces are derived from the library file or record that they match it. The Copilot
mirror is generated from the source, the index link is created for a rule that attaches on a read,
and the wiki page is pinned to the source by a digest of its body. This page describes each of them,
the requirements cards the same build writes, and the commands that write them.

## The Copilot Mirror

`yarn rules:build` writes one `.instructions.md` file for each library file that a Copilot feature
reads. Copilot's review and its cloud agent both honor an `excludeAgent` key, so a mirror is visible
to the review only where the rule's `review` entry names `copilot`, and to the agent only where the
rule loads on a read, a write or a create. The review loads every matching mirror into one prompt
under a token cap and fails when they overflow it, which is why a rule names `copilot` deliberately.

The generator translates the source's frontmatter and copies its body, as the diagram shows:

```text
                 ┌─ paths, anticipates ──▶ applyTo, comma-joined ──────┐
library file ────┼─ description ─────────▶ description ────────────────┼─▶ mirror frontmatter
(parsed)         ├─ acts, hold, review ──▶ excludeAgent, where needed ─┘
                 └─ body ─▶ agent-only regions dropped ─▶ shared body ──▶ mirror body
                                                                     both laid out by Prettier
```

Four details of the translation matter:

- **An absent `paths`** becomes the universal glob, so the mirror attaches to every file
- **`select.exclude`** is left out, because `applyTo` takes positive globs only
- **`excludeAgent`** is written only where a rule reaches one of the two Copilot features and not
  the other, and only the `read` and `design-document` acts and a `hold` entry count as loading on a
  file
- **A generated marker** names the library file the mirror was built from, so a reader never edits
  one by hand

A rule fenced whole for Claude has no shared body and gets no mirror, and neither does a rule that
no Copilot feature reads. The checks demand the absence of each such mirror. Prettier lays the file
out, so the committed mirror is what `yarn rules:build` writes byte for byte, and
`yarn rules:build:check` compares it that way and fails CI on any difference.

## Agent-Only Regions

A rule about a hook that Claude Code runs is still a rule Copilot should read the rest of, so the
paragraph that only one agent can act on is fenced in a region. The generator drops the fenced lines
from the mirror, and the check compares the two bodies without them:

```markdown
Every endpoint validates its input before it reads it.

<!-- only: claude -->

The `input-validation-reminder` hook names the rule when an endpoint is written.

<!-- /only -->
```

The text outside every region stays byte for byte the same in the source and the mirror. A region is
a paragraph that one agent cannot act on and never a second copy of a rule, and `claude` is the one
agent a region may name. The wiki page is not compared at all, since it argues where the rule
states.

## The Index Links

A rule that attaches on a read has a relative symlink at `.claude/rules/<stem>.md` that resolves
into the library at the same stem. A committed link is tracked and is written once, with its rule,
by `yarn rules:scaffold`. A local rule's link exists on one machine alone, so `yarn rules:build`
writes it, and removes it again when the rule no longer attaches on a read.

The local pass removes only what it can tell it wrote: a mirror carrying the generated marker, and a
link that resolves into the library, which is also the only link it replaces. A file kept there by
hand, such as a regular file or a link that reaches outside the library, is left alone. The
committed pass removes every committed mirror the library no longer calls for, marker or not.

## Requirements Cards and Card Bundles

`yarn rules:build` also writes the requirements card of every rule that names `design-document` in
`select.acts` or carries a `hold` entry not narrowed to `on: 'create'` (a local rule's `write`
operation), at `.rule-cards/<stem>.md`, for both corpora, and removes a card whose rule no longer
holds writes. A card is what a write-gate denial carries in place of the full rule, and
[The Write Gate](./write-gate/index.md) describes how a card releases a hold.
`yarn rules:build:check` fails on a committed card or bundle that differs from what the build would
write or that nothing generates, and on a bundle no committed agent definition lists in `skills:`.
It also fails on a bundle that leaves out a stem its kind names, which `yarn rules:build` cannot
fix.

### Card Bundles

For the committed corpus, the build also writes the card-bundle skills under `.claude/skills/`. A
bundle is computed for one kind of file or work, and
`tooling/monorepo/src/config/rule-bundle-kinds.mts` declares the kinds, `typescript`, `spec`,
`prose` and `session`, each with the paths of its files and the rules it names in `stems`. A bundle
holds two groups of rules:

- **The rules held on every tracked file of its kind**: only a rule that meets the conditions under
  [A Preloaded Card Bundle](./write-gate/loading.md#a-preloaded-card-bundle) joins the group, and a
  kind that declares no paths has an empty one.
- **The rules its kind names in `stems`**: each needs a complete card and has to attach on a file,
  on read or on create, so it may be a rule that no write is held on.

A named stem that resolves to no rule, to a rule whose card is thin or to a rule that attaches on no
file is left out of the bundle, and the bundle's `omittedStems` lists it. `yarn rules:build:check`
fails on each stem listed there until the name or the rule is corrected, because a rebuild leaves
the stem out again.

Each card in a bundle follows a marker line, which holds the rule's stem and the digest of its body:

```text
rule-card <stem> <digest>
```

An agent preloads a bundle through its definition's `skills:` list, as the `prose-writer` definition
preloads the `prose` bundle. A preloaded card releases its rule only where the agent's transcript
holds the marker with a matching digest, and the card's whole text after it.

## The Wiki Pin

A wiki page records the rule body it was last reconciled against, in a marker near its top:

```markdown
<!-- Rule-sync: 3f9a1c07be52 -->
```

The digest is the first twelve hexadecimal characters of the SHA-256 of the rule body. The body is
the text of the library file below its frontmatter, with the `Parity` comment and the generated
marker removed and the result trimmed. The agent-only region markers stay in the hashed body, so
fencing a paragraph changes the digest. The check recomputes the digest from the source and fails a
page whose marker differs, naming the digest the body now has.

A page that argues several rules carries one marker per rule, and a marker for a rule at another
stem names that stem after the digest, as [The Wiki Page](./trees.md#the-wiki-page) describes. A
marker inside a fenced code block is an example, and the check never reads it.

`yarn rules:repin <stem>` rewrites that rule's marker, on the page its `Parity` comment names, and
nothing else on the page. It records that a person read the page against the new body and corrected
what it argued falsely, and it cannot check that they did, so it is run after the reconciliation and
never to silence a failing check.

## Scaffolding a Rule

`yarn rules:scaffold add <stem>` creates every face of a new rule in one step: the library file, the
index symlink where the rule attaches on a read, the wiki page pinned to the body, and the generated
mirror. The files are stubs to be authored. What the command guarantees is that their structure
passes `yarn rules:check` unmodified, so a mirrored rule cannot start life divergent.

`yarn rules:scaffold audit` reports the same findings grouped by stem. There is no `sync`: the
mirror is generated, so a drifted pair is a mirror that has not been rebuilt.
