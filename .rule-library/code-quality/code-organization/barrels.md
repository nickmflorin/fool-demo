---
description:
  'Declaring an `index.ts` barrel is how a module states its public API, and the barrel still exists
  whichever path a consumer imports; a spec imports the module under test through the barrel'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.modules']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/barrels.md -->

# Barrels

This rule sets what an `index.ts` barrel is and that it stays the module's declared API. Which
import path a module writes where a barrel exists is
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md`, and what a folder or
file is named is `docs/wiki/practices/code-quality/code-organization/file-names.md`.

## A Barrel Declares a Module's API

Declaring an `index.ts` barrel is how a module states its public API. Importing _through_ a barrel
is a separate question, decided by whether the importing module reaches the browser.

- **Which folders may declare a barrel inside a tree of components** is
  `docs/wiki/practices/code-quality/code-organization/component-files.md`.
- **Whether a hooks folder declares a barrel** is
  `docs/wiki/practices/code-quality/code-organization/hooks/hook-barrels.md`.
- **The barrel still exists and is still the module's declared API.** The concrete-path requirement
  governs the import path a consumer writes, not whether the `index.ts` is created.

## Applying the Convention

- **A spec reaches no bundle, so it imports the module under test through the barrel** like any
  outside consumer.
