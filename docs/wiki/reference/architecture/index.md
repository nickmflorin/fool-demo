# Architecture

This module describes how the repository's tooling workspaces are layered.

## Sections

1. [Tooling Layers](./tooling-layers.md): Every tooling package, the tooling packages its manifest
   allows to depend on it, and the ones it depends on, generated from the manifests

## Content

A page in this module describes how the parts of the repository fit together as a whole, rather than
how one workspace works.

### What Belongs Here

This module describes the structure the workspaces form together, as the manifests declare it.

### What Does Not

Neighboring subjects have homes of their own:

- **How one workspace works**: the workspace's page under [Workspaces](../workspaces/index.md)
- **How the monorepo is organized and operated**: [Monorepo](../monorepo/index.md)
- **What the dependency rules require**: [Practices](../../practices/index.md)
