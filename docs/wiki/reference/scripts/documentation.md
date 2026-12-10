# Documentation Scripts

Three families of root scripts keep documentation true to its source: the one that renders the
architecture overview from the manifests, the one that renders the pull request and issue flow web
and the flow diagrams of the workflow pages from its data file, and the ones that regenerate a
reference page from code. Each writer has a `:check` twin that fails CI when the committed output is
stale.

## The Architecture Overview

The architecture overview is one diagram and one document, both rendered from the manifests and the
spec in `tooling/docs/src/diagrams/architecture-overview/`. This section describes the script that
writes them, `docs:diagram:overview`, and its `:check` twin, which fails CI when the committed SVG
no longer matches the manifests.

### `docs:diagram:overview`

The script regenerates the architecture overview under `docs/wiki/reference/architecture/`: the
diagram as `larder-architecture-overview.svg`, and the whole document (the diagram, a component
table per section with each component's tech stack, the flows and the notes) as
`larder-architecture-overview.pdf`.

```bash
yarn docs:diagram:overview
```

It delegates to `@tooling/docs`, which renders both from the spec in
`tooling/docs/src/diagrams/architecture-overview/` and reads every version the tables print from the
manifest it names at the moment the script runs: a `package.json` and the `.yarnrc.yml` catalog
behind it, a `pyproject.toml` or the embeddings image tag. A dependency bump reaches the document on
its next run with no prose to edit, and an entry pointing at a dependency its manifest no longer
declares fails the run rather than printing a blank. The PDF is printed by Playwright's Chromium; on
a machine that has never run the e2e suite, install it once with
`yarn exec playwright install chromium`.

### `docs:diagram:overview:check`

The script holds the committed overview SVG to the manifests without launching a browser or writing
a file.

```bash
yarn docs:diagram:overview:check
```

It runs `docs:diagram:overview` with `--check`, which resolves every catalog entry's version against
the repository, renders the SVG in memory, and fails naming `yarn docs:diagram:overview` when the
committed SVG differs. CI's `static` job runs it on every pull request, so a manifest bump that
moves a version the diagram prints fails there, as does a catalog entry pointing at a dependency its
manifest no longer declares. The check compares no PDF, because Chromium stamps a creation date into
every print and two prints of one document never match byte for byte; a stale SVG is the signal that
the PDF needs regenerating too.

## The Pull Request and Issue Flow Web

The flow web draws every pull request, issue and milestone flow, from one data file,
`docs/wiki/reference/workflows/flow-web/flow.yaml`. Each SVG is written to the `diagrams/` folder of
the flows it draws: `workflows/issues/diagrams/`, `workflows/pull-requests/diagrams/`, or
`workflows/diagrams/` for the overview and the shared services. Each flow and each cluster is also
drawn as a Mermaid diagram in the region of the workflow page that claims it, as
[The Diagrams on the Workflow Pages](../workflows/flow-web/index.md#the-diagrams-on-the-workflow-pages)
describes.

### `docs:diagram:flows`

The script validates `flow.yaml` and regenerates its SVG views and every generated region a page
under `docs/wiki/reference/workflows/` claims. The views are an overview of every flow, named
`workflow-overview.svg`, and one detail view per view the file declares, named for the view's id.
The regions are each claimed flow's and cluster's Mermaid diagram with its link lines, and the table
of clusters and the legend on the flow web page.

```bash
yarn docs:diagram:flows
```

It delegates to `@tooling/docs`, which lays each view out with the shared diagram layer under
`tooling/docs/src/diagram-engine/` and links each node to the plan page it cites. A file that names
an unknown flow, view, node, cluster or page, gives a flow, node or view an unknown key, declares a
view with the overview's id, or breaks a rule of a node's kind, fails the run with every problem
listed and writes nothing.

### `docs:diagram:flows:check`

The script holds the committed flow SVGs and page regions to `flow.yaml`, the build states in
`flow.yaml` to the skills, agents and hooks the repository commits, and the region markers to the
flows and clusters `flow.yaml` declares, without writing a file.

```bash
yarn docs:diagram:flows:check
```

It runs `docs:diagram:flows` with `--check`, which renders every view and region in memory and fails
naming `yarn docs:diagram:flows` when a committed SVG or region differs. It also fails with one line
for each build state or owner that disagrees with the checkout, as
[The Build States](../workflows/flow-web/index.md#the-build-states) lists, and for each flow or
cluster no page claims, two pages claim, or a marker names without `flow.yaml` declaring it, as
[The Claim Findings](../workflows/flow-web/index.md#the-claim-findings) lists. CI's `static` job
runs it on every pull request.

## Generated Reference Pages

Several reference pages are rendered from code, each by a script that writes it and a `:check` twin
that fails when the committed page is stale, and the index of root scripts lists every one. Two of
them, both under `docs/wiki/reference/ai/`, are described on this page.

### `docs:hook-overrides`

The script regenerates [Hook Overrides](../ai/settings/hooks/overrides.md) from the override
registry in `tooling/monorepo/src/config/settings.mts`, laid out by Prettier so the committed page
is byte-identical to a formatting run.

```bash
yarn docs:hook-overrides
```

A variable added to the registry, renamed or re-defaulted shows up in the page on the next run, and
nowhere else: the prose around the tables lives in the generator and the tables are the registry
rendered.

### `docs:hook-overrides:check`

The script makes the same render and compares it against the committed page instead of writing it.

```bash
yarn docs:hook-overrides:check
```

It fails CI when the page is stale, exactly as `docs:index:check` does for the codebase index, so
the registry and the page cannot disagree on `main`.

### `docs:rule-scope`

The script regenerates [Rule Scope](../ai/rule-scope.md), which lists every ESLint rule some
workspace enables, grouped by whether an agent satisfies it while writing, leaves it to the fixer,
or meets it only on request.

```bash
yarn docs:rule-scope
```

It imports the `eslint.config.mjs` of the root and of every workspace, takes the union of the rules
each enables, and classifies each through the rule-scope catalog in
`tooling/eslint/src/agents/rule-scope.mts`, so enabling a rule anywhere, or reclassifying one in the
catalog, changes the page on the next run. Loading the configurations is what it costs: a few
seconds, since every plugin loads once per workspace. The rule `docs/wiki/practices/write-scope.md`
is the pointer to the page.

### `docs:rule-scope:check`

The script makes the same render and compares it against the committed page instead of writing it.

```bash
yarn docs:rule-scope:check
```

It fails CI when the page is stale, so the list an agent writes against never describes a rule set
that no longer exists.
