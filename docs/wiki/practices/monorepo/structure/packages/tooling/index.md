# Tooling Packages

A tooling package holds configuration consumed while developing, and ships as what is committed.

## Sections

1. [Tooling Package Contract](./contract.md): Why a tooling package roots at `src/` with no build,
   why it has no producing task, and why every consumer takes it as a devDependency
2. [Tooling Modules](./modules.md): Why a file in the four tooling workspaces sits in the module of
   its subject, why every entry point is a folder whose `exec.mts` only runs, and why a file run
   before an install imports only Node's built-ins

## Content

Every page in this module binds the tooling sub-type alone, in the module shape
[packages/](../index.md) states for each sub-type.

### What Belongs Here

This module sets what a tooling package carries beyond what every package does.

### What Does Not

A requirement that holds for a second sub-type as well belongs one level up, in
[packages/](../index.md).
