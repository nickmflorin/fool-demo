---
description:
  'Prettier configuration is root-only; a workspace never declares its own config or ignore file'
paths:
  - '**/.prettierrc*'
  - '**/.prettierignore'
  - '**/package.json'
select:
  acts: ['design-document']
  anticipates: ['**/prettier.config.*']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['build.guardrails']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/guardrails/prettier.md -->

# Prettier Configuration Is Root-Only

The repository has exactly two committed formatting configuration files, both at the root:

```text
.prettierrc.yaml     The formatting parameters, for every file in the repository
.prettierignore      The committed ignore file; entries are root-anchored
```

A third may sit beside them and is never committed:

```text
.prettierignore.local    Gitignored. Means "never format this, on this machine."
```

Never create any of the three inside a workspace. A workspace never declares a `.prettierrc`,
`.prettierrc.json`, `.prettierrc.yaml`, `prettier.config.*`, a `prettier` key in its `package.json`,
or an ignore file of either kind, whatever it would set. A stray one is deleted and anything
load-bearing in it folded into the root files.

```yaml
# Correct: .prettierrc.yaml at the repository root, the only formatting config in the repository.
printWidth: 100
```

```json
// Disallowed: packages/auth/.prettierrc.json. Every file in this workspace silently formats at a
// different width from the rest of the repository.
{
  "printWidth": 150
}
```

A width exception for a few awkward files is still not allowed. A file that should not be formatted
belongs in the root `.prettierignore`; a file that should be formatted is formatted at the same
parameters as everything else.

## Ignore entries

- **Write entries in the root `.prettierignore`, anchored at the repository root.** Prettier
  resolves the patterns against the ignore file's own directory, so a root-anchored entry still
  matches when a command runs from inside a workspace.
- **Every entry suppresses something Prettier would otherwise reformat, and a comment names what.**
- **Never add an entry for a file Prettier has no parser for, such as `.env`, `*.log`, `.DS_Store`
  or a binary asset, or for `node_modules/`.**
- Every invocation passes `--ignore-unknown`, so files Prettier has no parser for are already
  skipped: entries for `.env`, `*.log`, `.DS_Store` or binary assets are no-ops that imply a
  protection they do not provide. `node_modules/` is a no-op too, since Prettier skips it by
  default.
- An entry suppresses **formatting**, not merely checking: Prettier leaves an ignored file untouched
  even when it is named explicitly on the command line, so an entry added to stop a tree being
  reported also stops it being formatted on demand, permanently. Both ignore files carry that
  consequence.

```bash
# Correct: root-anchored, matches even when run from inside packages/e2e.
packages/e2e/test-results/

# Disallowed: a bare entry in packages/e2e/.prettierignore. The file should not exist.
test-results/
```

## A Full Run Covers Every File, and a Local File Never Fails It

Two different questions get asked about a file, and only one of them is an ignore entry:

| The claim                | Where it goes                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| "Never format this"      | An ignore file, for a vendored or generated tree. Every run skips it.                      |
| "Do not hold me to this" | Neither ignore file, which would lock the file out of `prettier:format`. Name it as local. |

- **A file that is never to be formatted, such as a vendored or generated tree, goes in an ignore
  file.**
- **A file a run should not hold to account goes in neither ignore file, and is named as local.**
- A local file is one git ignores and does not track whose name, or the name of a directory above
  it, holds `.local.` or ends in `.local`, or that sits under a directory named `local`.
- A full Prettier run covers it, prints its findings under a heading of their own, and leaves them
  out of the exit status. A `:changed` run never lists it, because git's list of untracked files
  leaves out every file git ignores.
- A gitignored file that is not a local file, such as a scratch tree named without the marker, is
  never read by any run.
- **Name the work as local to have a full run report it.**
- `.prettierignore.local` is read by every run, and never by the commit's Prettier pass: it is
  per-machine and the commit boundary is shared, so one developer's local ignores must not decide
  what is formatted on the way into a commit.
- What a full-scope and a `:changed` script cover is
  `docs/wiki/practices/monorepo/structure/scripts.md`.
- **A package's bare `prettier` script covers every file the package owns, and the narrow run takes
  a name of its own, `prettier:changed`.**

```json
// Correct: the bare name covers the whole package, and the narrow run has a name of its own.
{
  "scripts": {
    "prettier": "prettier-all",
    "prettier:changed": "prettier-changed"
  }
}
```

```json
// Disallowed: `git ls-files` with no `--others` lists tracked files alone, so the bare name quietly
// means a narrower run, and an untracked new file is never checked until it is committed.
{
  "scripts": {
    "prettier": "git ls-files | xargs prettier --check"
  }
}
```

## Workspace scripts

The formatting scripts every `package.json` declares, and the path-based form a package outside the
workspace toolchain takes in place of a Prettier of its own, are
`docs/wiki/practices/monorepo/structure/scripts.md`.

- **The path-based form is a script exception, never a config exception: such a package still reads
  the one root `.prettierrc.yaml`.**
