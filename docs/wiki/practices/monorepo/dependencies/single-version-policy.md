<!-- Rule-sync: 94635bffae17 -->

# Single Version Policy

<!-- illustrative-names: @larder/recipes -->

<!-- illustrative-paths: packages/cms -->

The monorepo enforces a **Single Version Policy (SVP)** for shared dependencies: every workspace
uses the same version of an external package, declared exactly once. The repository runs one React
per supported major and one Vitest, each updated in one place and resolved identically in every
workspace. It installs TypeScript 7 and TypeScript 6 side by side, through
[two compiler aliases](../../../reference/monorepo/compiler-toolchain.md#the-two-compiler-aliases)
that the catalog declares once each.

## How the Catalog Holds One Version

Every version of an external dependency two or more workspaces share is declared in one of three
places, each read by `yarn constraints`:

1. **The Default Catalog**: the one version of every external dependency two or more workspaces
   share
2. **Named Catalogs**: a group of packages pinned together on a version other than the default
3. **Documented Exceptions**: a direct version a workspace keeps, listed where the constraint reads
   it

### The Default Catalog

Yarn (≥ 4.10) resolves the `catalog:` protocol against the `catalog:` section of
[`.yarnrc.yml`](../../../../../.yarnrc.yml), which is the **source of truth** for every external
dependency shared by two or more workspaces:

```yaml
catalog:
  '@typescript/native': npm:typescript@~7.0.2
  typescript: npm:@typescript/typescript6@^6.0.2
  react: ^19.3.1
  vitest: ^3.0.0
  # ... every shared external package
```

Workspace `package.json` files reference the catalog instead of repeating a version, and internal
packages always use `workspace:*`:

```json
{
  "dependencies": {
    "@larder/recipes": "workspace:*",
    "react": "catalog:"
  },
  "devDependencies": {
    "@typescript/native": "catalog:",
    "typescript": "catalog:",
    "@tooling/tsconfig": "workspace:*"
  }
}
```

### Named Catalogs

Packages that must stay grouped on a different version than the default catalog live in a named
catalog and are referenced as `catalog:<name>`. `react18` is one, existing solely for the Themekit
`auth` theme (Themekit supports React 18):

```yaml
catalogs:
  react18:
    react: ^18.2.0
    react-dom: ^18.2.0
```

```json
{ "dependencies": { "react": "catalog:react18" } }
```

### Documented Exceptions

The `auth` workspace also keeps a direct version for vite 5, which themekit 11 pins and which stays
while the theme's plugin set does not support the repo-wide major; its ESLint stack takes the
catalog's versions like every other workspace's. The exception list lives in
[`yarn.config.cjs`](../../../../../yarn.config.cjs), and an exception that is not listed there fails
CI. Add to it only with a reason, and treat every entry as debt to burn down.

## `yarn constraints` Enforces the Policy on Every Install

`yarn constraints` (Yarn's built-in constraints engine, configured in
[`yarn.config.cjs`](../../../../../yarn.config.cjs)) verifies on every run that:

1. internal packages are referenced as `workspace:*` (and an internal-looking name that matches no
   workspace, such as a typo or a non-workspace package, is an error rather than a baffling
   resolution failure later)
2. packages in the default catalog are referenced as `catalog:`, and any external package used by 2+
   workspaces with direct versions is flagged for promotion into the catalog
3. named-catalog packages use `catalog:<name>` in the workspaces that opt in
4. a manifest that declares `typescript` outside its peer dependencies declares `@typescript/native`
   too, and a missing declaration belongs in the same dependency block, as `catalog:`, since the two
   names are
   [the aliases of two compilers](../../../reference/monorepo/compiler-toolchain.md#the-two-compiler-aliases)

`yarn constraints --fix` rewrites non-compliant `package.json` entries in place.

Enforcement is wired into installs: `.yarnrc.yml` sets `enableConstraintsChecks: true`, so every
`yarn install`, including the immutable installs every CI job performs, runs the constraints and
fails on violations. A developer hitting this locally runs `yarn constraints --fix` (or, for the
shared-by-2+ rule, promotes the version into the catalog) and installs again.

Install-time enforcement reaches a hand edit only when something next installs, and nothing has to
install between an edit to a dependency block and the commit that records it. `yarn constraints`
reads a dependency block on demand, without an install. Whether a session runs it after an edit is
decided by [Verification Commands](../../workflow/verification-commands.md), which governs every
check an agent runs.

### Packages Outside the Workspace Toolchain Are Not Policed

`yarn constraints` walks the yarn workspaces and nothing else. `packages/cms` and the Python and Go
packages sit outside the yarn workspace toolchain, each with a lockfile of its own, so no constraint
reads what they declare. A dependency duplicated into one of them is a second version nothing
compares with the catalog's: it drifts silently on the first upgrade either side makes, and the two
copies then disagree in a way no check reports.

Where the dependency is a JavaScript tool the root already installs, the package reaches the root's
binary by path rather than declaring a second copy, so the version the catalog pins is the one that
runs:

```json
// Correct, in the manifest of a package outside the workspace toolchain, two directories below the
// root: the script reaches the root's formatting bin by path, so the catalog's Prettier runs.
{
  "scripts": {
    "prettier": "../../node_modules/.bin/prettier-all"
  }
}
```

```json
// Disallowed, in the same manifest: a second Prettier resolves against the package's own lockfile,
// which `yarn constraints` never reads, so its version drifts from the catalog's.
{
  "devDependencies": {
    "prettier": "^3.3.3"
  },
  "scripts": {
    "prettier": "prettier . --check"
  }
}
```

A Python or Go dependency has no root binary to reach. Its lockfile sits outside `yarn constraints`
all the same, so a version it shares with another package drifts without a report.

## The Release-Age Gate

Yarn quarantines fresh publishes: `npmMinimalAgeGate` (a duration in minutes, default one day) keeps
any version whose npm publish date is younger than the gate out of resolution entirely, so a release
compromised at publish time cannot enter the tree on its first day. A range that would match a
same-day release instead resolves to the newest version old enough to pass, or fails to resolve when
nothing passes. The repository does not set the option, so the default applies (verified against the
pinned `yarn@4.19.0`):

```bash
$ yarn config get npmMinimalAgeGate
1440
```

A dependency added on the day its newest release is published shows both outcomes. A range whose
floor is that release, such as `^2.4.0` for a 2.4.0 published that morning, matches nothing old
enough and will not install; widened to `^2.0.0`, it resolves to 2.3.0, the newest release at least
a day old. A catalog bump that targets a version published within the last day hits the same wall;
treat it as the gate working, not as a registry defect.

When a fresh version cannot wait a day, two escape hatches exist: `npmPreapprovedPackages` in
`.yarnrc.yml` exempts named packages (or name globs) from the check, and `yarn add --no-time-gate`
(also on `yarn up`) disables it for that one command. Prefer waiting out the gate, because both
hatches give up exactly the protection the gate exists to provide.

## `yarn up` Rewrites a Catalog Reference

`yarn up <package>` is the command a contributor reaches for to upgrade a dependency, and against a
`catalog:` reference it is the policy's own failure mode. Yarn resolves the new version and writes
it back as a literal into every `package.json` that carried the reference (`"motion": "catalog:"`
becomes `"motion": "^13.0.0"` in each of them) and rewrites the lockfile to match. That is a Single
Version Policy violation in as many workspaces as shared the package, and because
`enableConstraintsChecks` runs the constraints on every install, the command ends in
`YN0084: Constraint check failed` rather than in an upgraded tree.

The catalog way is the edit the command was standing in for: change the entry in `.yarnrc.yml` and
run `yarn install`, which moves every consumer together and leaves nothing for the constraints to
object to.

```bash
# Correct: the catalog entry moves, and every consumer moves with it.
#   .yarnrc.yml, catalog: motion: ^13.0.0
yarn install

# Disallowed: every `"motion": "catalog:"` becomes a literal, and the install fails on constraints.
yarn up motion
```

The release-age gate is the other place an upgrade stalls. A range quietly resolves to the newest
version old enough to pass, which can be older than the one asked for; only a bump nothing old
enough satisfies, such as an exact pin to a same-day release, fails, and that failure message names
neither the gate nor the wait. Either outcome is the gate the repository inherits from Yarn's
default rather than a registry defect.

## Applying the Policy to a Dependency Change

Four changes to a dependency each have one answer under the policy:

- **Adding a dependency a second workspace already uses**: move the version into the catalog, switch
  both declarations to `catalog:`.
- **Adding a genuinely workspace-specific dependency**: declare it with a normal version range in
  that workspace; it enters the catalog the day a second workspace needs it.
- **Upgrading a shared dependency**: change the catalog entry, run `yarn install`, and let CI
  exercise every consumer at once. Never `yarn up`, which rewrites every `catalog:` reference to the
  package into a literal version.
- **Diverging from the catalog**: do not diverge. If a workspace truly cannot follow the shared
  version, add it to the exceptions in `yarn.config.cjs` with a comment explaining why and what
  unblocks convergence.

## Shared TypeScript Configuration

The same single-version idea applies to compiler settings: shared tsconfigs live in the
`tooling/tsconfig` workspace (`@tooling/tsconfig`) and every package extends one of them. See
[Shared TypeScript Configurations](../../../reference/monorepo/structure/typescript.md).
