# @tooling/docs

`@tooling/docs` holds the generators and validators whose subject is the documentation tree: the
codebase index, the tooling graph and the generated-page writer, the docs-structure,
transitional-region and code-example checks, the checks that hold a page restating a declaration to
it, and the architecture diagram and design-token exports.

## Content

`@tooling/docs` lives at `tooling/docs` and is a yarn workspace of the `tooling` sub-type, so it
roots at `src/`, ships what it holds rather than a build, and is consumed only while developing.

### What Belongs Here

This module describes what the package is, how it is structured, and how its pieces fit together.

### What Does Not

Five neighboring subjects are covered elsewhere:

| Not this                                   | It goes here instead                                                                      |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- |
| The rule about where a tooling module goes | [Tooling Packages](../../../../practices/monorepo/structure/packages/tooling/contract.md) |
| The transitional-content convention itself | [Transitional Content](../../../../practices/documentation/transitional-content.md)       |
| The workspace graph readers                | [@tooling/monorepo](../monorepo/index.md)                                                 |
| The page the codebase index writes         | [Codebase Index](../../../codebase-index.md)                                              |
| The design tokens' own values              | `ui/base/src/styles/theme/`, the module this package reads from                           |

## Commands

There is no build script: the package ships what it holds, and Node runs each entry folder's
`exec.mts` directly.

```bash
yarn workspace @tooling/docs docs:trees:check         # every Structure tree draws existing folders and leaves none out
yarn workspace @tooling/docs docs:paths:check         # every repository path resolves, and every workspace name the wiki and the rule library cite is declared
yarn workspace @tooling/docs docs:boundaries:check    # every directory under docs/ carries an index.md or README.md
yarn workspace @tooling/docs docs:axes:check          # every index parenting child modules names their axis
yarn workspace @tooling/docs docs:links:check         # every relative link resolves, to its heading where it names one
yarn workspace @tooling/docs symlinks:check           # every symlink in the working tree resolves
yarn workspace @tooling/docs docs:transitional:check  # every <!-- transitional --> region, repo-wide
yarn workspace @tooling/docs docs:examples:check      # every ruled-in code example has a disallowed pair, and every label is in the set
yarn workspace @tooling/docs docs:references:check    # no tracked markdown outside the engineering journal names an issue or pull request
yarn workspace @tooling/docs docs:structure:check     # no section the branch changed adds or worsens a section-structure finding
yarn workspace @tooling/docs docs:journal:check       # every engineering-journal entry is named and sequenced by the convention
yarn workspace @tooling/docs docs:zones:check         # nothing outside the engineering journal references it, and every wiki diagram is embedded
yarn workspace @tooling/docs docs:index               # regenerates the codebase index; --check fails on drift
yarn workspace @tooling/docs docs:layers              # regenerates the tooling graph; --check fails on drift
yarn workspace @tooling/docs docs:scripts:check       # every workspace page against its manifest's scripts
yarn workspace @tooling/docs docs:inventories         # regenerates the script tables and holds the hooks page to .husky/; --check fails on drift
yarn workspace @tooling/docs docs:exports             # regenerates the exports-map tables; --check fails on drift
yarn workspace @tooling/docs docs:external-sources    # regenerates the external sources ledger; --check fails on drift
yarn workspace @tooling/docs docs:feature-map         # regenerates each frontend's feature dependency map; --check fails on drift
yarn workspace @tooling/docs docs:services            # regenerates the compose-services table; --check fails on drift
yarn workspace @tooling/docs docs:skills-index        # regenerates the committed skills index; --check fails on drift
yarn workspace @tooling/docs docs:plugins-index       # regenerates the committed plugins index; --check fails on drift
yarn workspace @tooling/docs docs:plugins-cli         # regenerates the improve CLI reference page; --check fails on drift
yarn workspace @tooling/docs docs:vocabulary          # regenerates the review vocabulary tables; --check fails on drift
yarn workspace @tooling/docs docs:touchpoints:check   # every file naming several workspace directories has a row in the add-a-workspace checklist
yarn workspace @tooling/docs docs:cli-libraries:check # the larder CLI's library list against its manifest
yarn workspace @tooling/docs workspaces:table         # the sub-type comparison table against the declaration
yarn workspace @tooling/docs disable-catalog:check    # the ESLint disable catalog against its prose copies
yarn workspace @tooling/docs components:check         # the component-bucket tables against the declaration
yarn workspace @tooling/docs docs:diagram:architecture             # regenerates the system map page
yarn workspace @tooling/docs docs:diagram:architecture:check       # fails when the committed system map is stale
yarn workspace @tooling/docs docs:diagram:overview            # regenerates the architecture overview SVG and PDF
yarn workspace @tooling/docs docs:diagram:flows               # regenerates the flow web SVGs and the workflow pages' flow regions; --check also fails a stale region or a claim finding
yarn workspace @tooling/docs test                     # vitest; also: test:cov, test:integration
yarn workspace @tooling/docs lint
yarn workspace @tooling/docs typecheck
```

The first six run one check each of `src/wiki/validation/validate-docs-structure/exec.mts`, and each
takes `--verbose` to list the notes its check made.

The root manifest delegates `docs:trees:check`, `docs:paths:check`, `docs:boundaries:check`,
`docs:axes:check`, `docs:links:check`, `symlinks:check`, `docs:transitional:check`,
`docs:examples:check`, `docs:references:check`, `docs:structure:check`, `docs:journal:check`,
`docs:zones:check`, `docs:index`, `docs:layers`, `docs:diagram:overview`, `docs:diagram:flows`,
`docs:scripts:check`, `docs:inventories`, `docs:exports`, `docs:external-sources`,
`docs:feature-map`, `docs:services`, `docs:skills-index`, `docs:plugins-index`, `docs:plugins-cli`,
`docs:vocabulary`, `docs:touchpoints:check`, `docs:cli-libraries:check`, `workspaces:table` and
`components:check` to these by name, so the same names from the repository root run the same
commands, and each generator's root `:check` script runs it with `--check`. `disable-catalog:check`
has no root script; CI's static job runs it through the workspace. `lint` is the everyday entry
point into a surface every workspace declares identically, with `format`, `lint:errors` and the
`prettier` and `eslint` scripts alongside it. What each one costs and when to reach for it is
[Workspace Scripts](../../../monorepo/structure/scripts.md).

`disable-catalog:check` holds the catalog `@tooling/eslint/disable-catalog` exports to the three
prose copies of the ESLint guardrail rule that render it. `components:check` holds the rule pages'
component-bucket tables to `@tooling/monorepo`'s `config/component-buckets.mts`. Each spec runs the
same comparison against the repository, so `test:cov` fails on drift as well.
`docs:diagram:overview` prints the PDF through Playwright's Chromium, which
`yarn exec playwright install chromium` installs where the e2e suite has never run; its `--check`
renders the SVG in memory and launches no browser.

## Public Surface

The `exports` map lists the four entries another workspace imports, each key naming one file and
none carrying a wildcard:

```json
{
  "exports": {
    "./journal": "./src/journal/design-documents.mts",
    "./regions": "./src/regions/index.mts",
    "./wiki": "./src/wiki/index.mts",
    "./wiki/hooks/docs-additions": "./src/wiki/hooks/docs-additions/hook.mts"
  }
}
```

The four entries are:

1. **`@tooling/docs/journal`**: names each design-document directory that holds no tracked file
   (`designDocumentDirectoryErrors`), over the directories `@tooling/monorepo/journal` names;
   `rules:check` in `@tooling/agents` reads it
2. **`@tooling/docs/regions`**: the entry `@tooling/agents`'s generators write their pages and
   regions through, as the codebase index does
3. **`@tooling/docs/wiki`**: the entry `rules:check` reads the paths a local rule names through, as
   `docs:paths:check` does for every `CLAUDE.md`, `SKILL.md` and wiki page, so the two checks agree
   on which paths a page names and which of them dangle
4. **`@tooling/docs/wiki/hooks/docs-additions`**: the hook the hook runner loads by its identifier

Which repository paths are design documents and design records, and the file trees and paths a
markdown page draws and names, are read in `@tooling/monorepo`, through its `journal` and `markdown`
entries, which the docs validators and the design-document reader in `@tooling/agents` share.

Which paths count and which are exempt is stated on `parsePathReferences` and `isDanglingReference`,
and how a page is written or compared is stated on `syncGeneratedPage`.

## Source Layout

The package is organized by subject. The modules under `src/` each hold the logic of one subject:
`diagrams/` holds one folder per generated diagram, and `diagram-engine/` holds the shared layer
every one of them is drawn on. A command or a check is an entry folder, `scripts/<name>/` or
`validation/<name>/`, inside the module of its subject, and the diagram commands and the
design-tokens command sit under `src/scripts/`. An entry folder's `exec.mts` only runs, and the
suite mirrors `src/`:

```text
tooling/docs/
├── src/
│   ├── diagram-engine/  # the shared layer: graph, layout, theme, emitters and generated files
│   ├── diagrams/      # a folder per generated diagram, holding its data and its flow
│   ├── journal/       # the design-document directories that hold no tracked file
│   ├── regions/       # the marked regions and whole pages a generator writes, synced or checked
│   ├── scripts/       # the commands that sit outside the module of their subject
│   ├── wiki/          # the docs tree's structure and conventions
│   │   ├── hooks/          # the hook that guards a page's closed content
│   │   ├── scripts/        # the generators whose output is a wiki page
│   │   └── validation/     # the checks of the wiki's structure, examples and regions
│   └── workspaces/    # the pages that document the workspaces
│       ├── codebase-index/ # discovers every package for the codebase index
│       ├── scripts/        # the generators whose output is a workspace page
│       └── validation/     # the checks of the workspace pages
└── tests/
```

A module's `index.mts` is the one file another module imports, except in `journal/`, which holds the
single file `design-documents.mts`. `journal/`, `regions/` and `wiki/` are also imported from
outside the workspace, through the entries the exports map lists.

`src/workspaces/codebase-index/` and `src/workspaces/scripts/codebase-index/` sit outside the
coverage the suite gates on: their specs run, and holding them to the 100% bar is a change of its
own.

## Boundary

The package answers one question: does a document or a design export need checking against the
repository, or regenerating from it? A module belongs here when it validates or generates something
under `docs/`, whatever it reads to do so, and it moves elsewhere the moment its subject becomes
something else. Two neighbors bound it:

| Not this                                                            | It goes here instead |
| ------------------------------------------------------------------- | -------------------- |
| A reader of the workspace graph that writes and checks no page      | `@tooling/monorepo`  |
| A generator or validator whose subject is a rule, a skill or a hook | `@tooling/agents`    |

The codebase index, the workspace-page script check and the sub-type table check all read the
manifests, and they sit here rather than beside the manifest reader because what each produces or
holds is a page. The script check imports `@tooling/monorepo/workspaces` and the sub-type table
check imports `@tooling/monorepo/config/workspaces` by name. The codebase index takes the taxonomy
from `@tooling/monorepo/config/workspaces` too, and reads the root manifest's `workspaces` array
through the `Repository` model, refusing a glob it cannot expand. The rule-scope and hook-override
pages are generated in `@tooling/agents`, because their subject is the agent corpus, and they reach
this package only for `regions/`.

## Build State in a Diagram

A node in a diagram's declaration takes an optional `state`, which says whether the part it draws
exists. `BuildState` in `src/diagram-engine/constants.mts` holds the values, and each one draws as
follows:

| State            | How the node draws                                                          |
| ---------------- | --------------------------------------------------------------------------- |
| `built`, or none | As its kind does                                                            |
| `planned`        | Faded and dashed, as is every edge touching it; Mermaid appends `(planned)` |

Mermaid draws an edge touching a planned node dotted. The SVG emitter appends a legend entry for the
planned state when a graph holds a planned node. It reads a placed node's `id` and a placed edge's
`from` and `to` to find the edges touching a planned node, so those edges draw dotted only in a
placed graph that carries them.

## Transitional Conditions Are Read, Never Guessed

Every `<!-- transitional: <name>` marker's name resolves against `TransitionalConditionId` in
`@tooling/monorepo`'s `config/wiki.mts`, which holds each condition's statement, and
`conditions.mts` holds the check that decides each one has arrived, keyed by the same name. A
condition with no check cannot be named, because a region whose expiry nothing evaluates outlives
the transition it describes with nothing to report it.
[Transitional Content](../../../../practices/documentation/transitional-content.md) holds the marker
format itself. Adding a condition means adding its name and statement there and its check here in
the same change that writes the region naming it.
