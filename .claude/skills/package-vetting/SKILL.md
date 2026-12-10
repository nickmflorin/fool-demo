---
name: package-vetting
description: >-
  Vet an npm package before it is added to this monorepo: gather weekly downloads, last publish,
  maintainer count, open advisories, transitive dependency count, install and bundle size, license
  and TypeScript support, score them against the repository's reputable/maintained/safe thresholds,
  and return an add-or-hand-roll verdict with its catalog placement. Use whenever a dependency is
  being considered, compared or justified: when someone asks whether to install a package, which of
  several candidates to pick, whether a package is safe, maintained or reputable, or whether to
  hand-roll a utility instead, and whenever a change would add an entry to a package.json or to the
  catalog in .yarnrc.yml.
---

# Vetting an npm Package

This skill is the measured half of `docs/wiki/practices/code-quality/dependency-decisions.md`. That
rule decides **whether** a dependency is worth its price; this skill decides whether a specific
candidate clears the bar of reputable, maintained and safe, and produces the figures the decision is
recorded with.

Run it once a real candidate is named. Do not run it on a hypothetical.

## Step 0: Confirm the Comparison Was Made

Before gathering anything, state the case for the dependency in one line, as breadth or as depth:

- **Breadth**: it applies across the codebase, not only at the call site that prompted it.
- **Depth**: the logic it replaces is too large or complex to maintain and test by hand.

If neither is true, stop and say so: the answer is to hand-roll it, and no amount of vetting changes
that. Three or four trivial helpers never justify a dependency.

## Step 1: Gather the Numbers

Use yarn only: `npm` and `npx` are never used in this repository
(`docs/wiki/practices/workflow/tool-selection.md`).

```bash
# Manifest, maintainers, license, dependencies, published versions.
yarn npm info <package> --json

# Advisories across the whole resolved tree, including transitives.
yarn npm audit --all --recursive
```

Two figures are not available from yarn and are fetched from the web:

- **Weekly downloads**: fetched from `https://api.npmjs.org/downloads/point/last-week/<package>`.
- **Minified + gzipped bundle size**, for anything reaching the browser: taken from bundlephobia, or
  the package's own published numbers.

Read the repository too, not only the registry: open issues answered in the last year, whether the
README documents the version being installed, and whether the source repository named in the
manifest actually exists.

## Step 2: Score Against the Thresholds

**Reputable**

| Signal           | Bar                                                                              |
| ---------------- | -------------------------------------------------------------------------------- |
| Weekly downloads | 50,000 for a general-purpose package; 5,000 for one narrow to a framework in use |
| Dependents       | Named public dependents, or use by something this repository already installs    |

**Maintained**

| Signal        | Bar                                                                                   |
| ------------- | ------------------------------------------------------------------------------------- |
| Last publish  | Within 12 months, or a stated "stable and complete" posture with issues triaged in 12 |
| Maintainers   | 2 or more, or 1 backed by an organization or foundation                               |
| Issue posture | Recent issues answered, and open majors of its own dependencies acknowledged          |

**Safe**

| Signal           | Bar                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------ |
| Advisories       | Zero unfixed advisories at the version that would resolve                            |
| Transitive count | 5 or fewer for a utility; more than 20 needs the depth argument restated             |
| License          | MIT, ISC, Apache-2.0 or BSD. GPL, AGPL, BSL and SSPL stop the process; escalate them |
| Types            | Ships its own, or a `@types/*` package meeting the same maintenance bar              |
| Install scripts  | No `postinstall`, unless the package exists to compile something native              |

**Weight**, for anything that reaches the browser

| Signal       | Bar                                                                              |
| ------------ | -------------------------------------------------------------------------------- |
| Bundle       | 15 KB min+gzip or less for a single-purpose package; larger needs the depth case |
| Tree-shaking | ESM entry point, and `sideEffects: false` where the package claims shakeability  |

Server-only packages are not judged on bundle size; report the install size anyway, because it is
paid in every CI run and every image build.

A single miss is not an automatic rejection. It is reported with the argument for accepting it: a
2,000-download package with one maintainer may still be right when it is the only implementation of
something the repository genuinely needs, and that trade is the developer's to make, not the
session's.

## Step 3: Report the Verdict

Present the figures and the recommendation together, never a bare yes or no:

```text
zod — 24.1M weekly, published 3 weeks ago, 4 maintainers, MIT, 0 dependencies, 0 advisories,
13.7 KB min+gzip, ships its own types.
Verdict: add. Breadth — every controller boundary needs the same validation.
Catalog: shared by api and kitchen/web, so it lands in `catalog:` in .yarnrc.yml.
```

## Step 4: Land It

- Two or more workspaces sharing it means one `catalog:` entry in `.yarnrc.yml`, referenced as
  `"<package>": "catalog:"` from each `package.json`
  (`docs/wiki/practices/monorepo/dependencies/single-version-policy.md`).
- Add with `yarn workspace <name> add <package>`, then run `yarn constraints`: CI fails on a
  violation and `yarn constraints --fix` rewrites one.
- A version published in the last day is quarantined by yarn's `npmMinimalAgeGate`, so the range
  resolves to the newest version old enough to pass. That is the gate working: wait it out rather
  than pinning the fresh version.
- Record the verdict in the pull request body, so the comparison survives the session that made it.
