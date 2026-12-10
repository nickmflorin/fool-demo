<!-- Rule-sync: bae8319b1dfe -->

# Prettier

<!-- Parity: keep in sync with .rule-library/monorepo/guardrails/prettier.md and
.github/instructions/monorepo/guardrails/prettier.instructions.md -->

Formatting configuration is defined once, at the repository root, and nowhere else. There are
exactly two committed files, and a workspace never adds a third:

```text
.prettierrc.yaml     The formatting parameters, for every file in the repository
.prettierignore      The committed ignore file; entries are root-anchored
```

One more may sit at the root, and is never committed:

```text
.prettierignore.local    Gitignored. Means "never format this, on this machine."
```

A workspace declaring its own `.prettierrc`, `.prettierrc.json`, `.prettierrc.yaml`,
`prettier.config.*`, a `prettier` key in its `package.json`, or an ignore file of either kind is a
defect, regardless of what it sets.

## Why the Root Is the Only Place

Prettier resolves the _nearest_ config to the file being formatted, so a per-workspace override
works mechanically. That is precisely what makes the rule worth stating: nothing stops it, so
nothing catches it either.

What a per-workspace override costs is uniformity, which is the entire reason a formatter exists:

1. **Output that differs by location**: the same component, formatted in two workspaces, comes out
   differently.
2. **Diffs that reformat on a move**: lifting a component into a shared UI package rewrites every
   line of it, and the real change disappears into the churn.
3. **An editor that behaves by directory**: format-on-save produces one result in one pane and
   another in the next, and neither is wrong.
4. **A second place to update**: every parameter change becomes an n-file change that will be done
   incompletely at least once.

The single config is the source of formatting truth for both pipelines (Prettier directly for
non-code files, and the ESLint integration for code), so divergence from it is a config-review
conversation, never a local file.

## One Root Config, Never a Workspace Override

```yaml
# Correct: .prettierrc.yaml at the repository root, the only formatting config in the repo.
printWidth: 100
tabWidth: 2
proseWrap: always
```

```json
// Disallowed: packages/auth/.prettierrc.json. Prettier resolves the nearest config, so every
// file in this workspace silently formats at a different width from the rest of the repo.
{
  "printWidth": 150
}
```

A width exception for a handful of generated-looking files is the most tempting version of a
workspace override and still not an exception. If a file genuinely should not be formatted, it
belongs in the root `.prettierignore`; if it should be formatted, it is formatted at the same
parameters as everything else.

A stray workspace config that already exists is deleted, never kept because it predates the rule:
for as long as it stays, its workspace formats differently from the rest. Deleting it can still
withdraw a protection that was real, because a workspace ignore file can be the only thing keeping
Prettier off a tree the workspace generates. So whatever the stray file carried that is load-bearing
moves into the root files in the same change, as an entry anchored at the root:

```text
Correct: the stray file is deleted, and its one load-bearing entry moves into the root file.
  packages/e2e/.prettierignore    deleted
  .prettierignore                 gains packages/e2e/test-results/

Disallowed: the stray file is deleted with its entry, so the next `prettier:format` rewrites a
generated tree nobody wants formatted.
  packages/e2e/.prettierignore    deleted
```

## Ignore Entries Are Root-Anchored, and Must Be Load-Bearing

The committed `.prettierignore` is the only ignore file in source control, so its entries are
written relative to the repository root:

```bash
# Correct: root-anchored, and resolved against the ignore file's own directory, so this still
# matches when the command runs from inside packages/e2e.
packages/e2e/test-results/

# Disallowed: a bare entry in packages/e2e/.prettierignore. The file should not exist.
test-results/
```

Every entry must suppress something Prettier would otherwise reformat, and the surrounding comment
must name what. Because every invocation passes `--ignore-unknown`, files Prettier has no parser for
are already skipped, so entries for `.env`, `*.log`, `.DS_Store` or binary assets are no-ops that
imply a protection they do not provide. `node_modules/` is a no-op for the same reason: Prettier
skips it by default.

## An Ignore Entry Withdraws Formatting, Not Just Checking

That an ignore entry withdraws formatting is the fact the rest of the page turns on, and the name
`--ignore-path` does not suggest it. Prettier leaves an ignored file untouched even when the file is
named explicitly on the command line:

```bash
# With `vendor/charts/` listed in .prettierignore, the file is named on the command line and still
# comes back unmodified, exit 0.
prettier --write --ignore-path .prettierignore vendor/charts/styles.css
```

So an entry added to stop a tree being _reported_ also stops it being _formatted_, permanently. That
is the right trade for a vendored or generated tree, which nobody wants rewritten. It is the wrong
trade for a scratch directory a developer does want to format on demand, which is why scratch work
is never answered with an ignore entry.

## A Full Run Covers Every File, and a Local File Never Fails It

Two different questions get asked about a file, and only one of them is answered by an ignore entry:

| The claim                | Where it goes                       | Result                                        |
| ------------------------ | ----------------------------------- | --------------------------------------------- |
| "Never format this"      | An ignore file                      | Every run skips it                            |
| "Do not hold me to this" | A local file, named with the marker | A full run covers it; its findings never fail |

The second claim is answered by the file's **standing** rather than by scope. A local file is one
git ignores and does not track whose name, or the name of a directory above it, holds `.local.` or
ends in `.local`, or that sits under a directory named `local`. It is on no branch, so nothing in it
can fail a pull request: a full Prettier run prints its findings under a heading of their own and
leaves them out of the exit status, and a `:changed` run never lists it, because git's list of
untracked files leaves out every file git ignores.

Because a file's standing answers the second question, the scope is free to mean what the name says,
and [Workspace Script Requirements](../structure/scripts.md) states what each name covers.

The failure the standing answers is a local run and a CI run that disagree. A walk of the working
tree meets files a fresh CI checkout never has, and a check that fails on a clean tree is one its
reader learns to skip, so the real finding arrives in a list nobody reads. So the full run takes its
file list from git rather than from a walk: what git would carry, which is what CI checks, plus the
local files, which are the one kind of gitignored file that is somebody's work. A gitignored file
that is not a local file (a scratch tree named without the marker, a generated tree) is never read,
because it is on no branch and nothing marks it as work, and a run has nothing to say about it.

`.prettierignore.local` is read by every run, and never by the commit's Prettier pass. It is
per-machine and the commit boundary is shared, so one developer's local ignores must not decide what
is formatted on the way into a commit; `writeInCheckout` in
`tooling/prettier/src/prettier-write.mts` records that carve-out where it would otherwise look like
an oversight.

## Every Workspace Declares the Same Formatting Scripts

[Workspace Script Requirements](../structure/scripts.md) states the formatting scripts every
`package.json` declares and the path-based form a package outside the workspace toolchain takes.
What this page adds is why that form is a **script** exception and not a config exception: the
package still reads the one root `.prettierrc.yaml`, and it is deliberately not solved by adding
Prettier to that package's dependencies. A second copy resolves against a second lockfile that
`yarn constraints` never inspects, because that check only walks real workspaces. The two versions
drift, and two Prettier versions reading one config produce two different formattings, which
reintroduces exactly the divergence the single config exists to prevent. The rule is one binary and
one config.
