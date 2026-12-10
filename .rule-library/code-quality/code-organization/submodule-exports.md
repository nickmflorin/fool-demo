---
description:
  "An index re-exports a submodule through the submodule's own index, as a wildcard where the two
  expose the same names and as a named subset where they do not, and never reaches past an existing
  index into the submodule's files"
paths:
  - '**/index.<js-ts>'
select:
  acts: ['design-document']
  anticipates: ['**/__init__.py']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.modules']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/submodule-exports.md -->

# Submodule Exports

A submodule is a folder with its own index inside a folder that has one. A module's index re-exports
a submodule only through the submodule's own index, and never from a file inside it.

- **Use a wildcard where the audiences coincide.** `export * from` in JavaScript and TypeScript, and
  `from .submodule import *` in Python, are for a submodule whose index exposes exactly what the
  parent exposes outside itself. The parent then takes the submodule's decision whole, so an export
  a consumer needs is listed in one index.
- **Name a subset where they differ.** Where the submodule's index also carries exports that only
  the parent's own files use, the parent names the ones it exposes, still through the submodule's
  index: `export { A, B } from './submodule'`. A wildcard there would make those exports public.
- **Never reach past a submodule's index into its files.** Where a folder has an index, a parent
  re-exports from that index, never from a file the folder holds.
- **A folder with no index is not a submodule.** The parent may name files through it, as in
  `export { ItemCard } from './components/cards/ItemCard'` where neither `components/` nor `cards/`
  carries an index.
- **Whether a parent re-exports a submodule at all stays the module's choice.** A submodule a
  consumer reaches by a subpath of its own is left out of the parent; this governs how one the
  parent does expose is re-exported.
- **The specifier reaches the submodule the way its resolver reaches a folder.** It is `./submodule`
  under bundler resolution and CommonJS, `.submodule` in a Python package, and
  `./submodule/index.mts`, extension included, under Node's ES module resolution
  (`moduleResolution: nodenext` on an ES module), which refuses a directory import.
- **The `./submodule/index.mts` specifier needs a disable in most workspaces.** The base ESLint
  configuration enables `import-x/no-useless-path-segments` with `noUselessIndex: true`; only the
  `nodeRun` configuration turns that off. In a workspace that does not spread `nodeRun`, the rule
  reports the specifier, and it takes the catalogued `import-x/no-useless-path-segments` disable.
- **A Python wildcard needs a `noqa`.** `ruff` reports every `from x import *` as `F403`, so the
  line carries `# noqa: F403` in a workspace that selects the `F` family.
- **A Python package re-exported this way declares `__all__`**, which is what `import *` brings. A
  parent package that is itself re-exported builds its `__all__` from its subpackages' rather than
  listing the names again, and binds the names as well, because `import *` reads each name in
  `__all__` from the parent: `from .rules import *  # noqa: F403`, `from . import rules`, then
  `__all__ = [*rules.__all__]`.

```typescript
// Correct: sessions/index.mts exposes exactly what the parent exposes, so the parent takes it whole.
export * from './sessions/index.mts';

// Disallowed: the parent names the exports again, so a new one is added in two indexes.
export { Session, SessionStatus } from './sessions/index.mts';
```

```typescript
// rules/index.mts also exports RuleParser, which only the parent's own files use.
// Correct: the parent names the subset it exposes, through the submodule's index.
export { RuleFile, RuleFrontMatter } from './rules/index.mts';

// Disallowed: the wildcard makes RuleParser public as well.
export * from './rules/index.mts';
```

```typescript
// rules/ has an index.
// Correct: the parent reaches the submodule through its index.
export { RuleFile } from './rules/index.mts';

// Disallowed: the parent reaches past the submodule's index into one of its files.
export { RuleFile } from './rules/rule-file.mts';
```

```typescript
// Correct: under bundler resolution, the specifier names the folder.
export * from './controllers';

// Disallowed: under Node's ES module resolution, a directory import fails with
// ERR_UNSUPPORTED_DIR_IMPORT.
export * from './rules';
```

```python
# Correct: rules/__init__.py lists in __all__ exactly what the parent exposes.
from .rules import *  # noqa: F403

# Disallowed: the parent names the subpackage's exports again, so a new one is added in two places.
from .rules import RuleFile, RuleFrontMatter
```

```python
# rules/__init__.py also lists RuleParser in __all__, which only the parent's own modules use.
# Correct: the parent names the subset it exposes.
from .rules import RuleFile, RuleFrontMatter

# Disallowed: the wildcard brings everything the subpackage's __all__ lists, RuleParser included.
from .rules import *  # noqa: F403
```
