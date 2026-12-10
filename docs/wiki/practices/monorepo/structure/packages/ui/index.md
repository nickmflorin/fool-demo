# UI Packages

A UI package is a component library, just-in-time or compiled, that sizes itself against a container
rather than the window.

## Sections

1. [UI Package Contract](./contract.md): What a UI package declares under each delivery model, what
   follows from the just-in-time one, and why a UI package cannot size itself against the window
2. [Style Modules](./style-modules.md) — Styling that more than one module of a UI package reads
   lives in a style.ts or style/ module beside its readers, or in src/style/, never in lib/

## Content

Every page in this module binds the UI sub-type alone, in the module shape [packages/](../index.md)
states for each sub-type.

### What Belongs Here

This module sets what a UI package carries beyond what every package does.

### What Does Not

A requirement that holds for a second sub-type as well belongs one level up, in
[packages/](../index.md).
