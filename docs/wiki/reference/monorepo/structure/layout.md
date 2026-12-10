# Workspace Layout

This page describes which root directory holds which kind of workspace, why the layout is organized
that way, and how a workspace outside its folder group is read. The vocabulary it uses — project,
workspace, app, package, sub-type — is defined in [The Workspace Model](./taxonomy.md).

## The Folder Groups

Every workspace's sub-type names one directory at the repository root, and `yarn constraints` holds
each workspace's target path to its sub-type's directory:

```text
./
├── apps/        # frontends and harnesses
├── services/    # APIs, workers and agents
├── clis/        # command-line tools
├── packages/    # reusable packages
├── ui/          # UI packages
└── tooling/     # tooling packages
```

A path in this layout answers the questions a reader brings to it. A workspace under `services/` is
deployed and never imported, one under `clis/` is run on demand and neither deployed nor imported,
and one under `packages/` is imported and never deployed. A script, a CI filter or an agent can
derive what a directory is from where it sits, rather than consulting a list somebody maintains.

App directories are flat and named for the app: `apps/insights-console`, never
`apps/insights/console`. The name and the directory then read the same, which lets a reader go from
one to the other without a lookup. Why the layout is grouped and fixed at one layer, rather than a
single namespace or a nested one, is argued in
[Practices → Folder Groups](../../../practices/monorepo/structure/folder-groups.md).

## Deliberate Exceptions to the Pattern

One path breaks the pattern by decision: `@larder/node-lib` lives at `packages/node-library`.
[Practices → Folder Groups](../../../practices/monorepo/structure/folder-groups.md) records it as a
decision that stays.
