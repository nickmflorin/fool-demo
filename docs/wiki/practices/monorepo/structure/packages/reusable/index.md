# Reusable Packages

A reusable package holds logic other workspaces import, is just-in-time or compiled, and exports
from wherever its delivery model reads.

## Sections

1. [Reusable Package Contract](./contract.md): What a reusable package declares (whether it is
   just-in-time or compiled, the `compile` task a compiled one emits through, and why its exports
   point at whichever of `dist/` or `src/` its consumers read)

## Content

Every page in this module binds the reusable sub-type alone, in the module shape
[packages/](../index.md) states for each sub-type.

### What Belongs Here

This module sets what a reusable package carries beyond what every package does.

### What Does Not

A requirement that holds for a second sub-type as well belongs one level up, in
[packages/](../index.md).
