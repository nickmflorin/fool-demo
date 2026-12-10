<!-- Rule-sync: 9be9e6413b0c -->

# Submodule Exports

A module's index re-exports a submodule through the submodule's own index, as a wildcard where the
two expose the same names and as a named subset where they do not, and never reaches past an
existing index into the submodule's files.

## Content

A module with submodules has an index at each level: the submodule's, which says what the submodule
exposes, and the parent's, which says what the module exposes. The two can agree in one of two ways.
The parent can take the submodule's decision as it stands, or it can name the part of it that the
module exposes. The first applies where the two indexes would otherwise be the same list, and the
second where the submodule's index also carries exports that only the parent's own files use. This
page is about holding every index to whichever of the two fits.

### What Belongs Here

This page decides how a parent index re-exports a submodule, which file the re-export names, and how
the specifier is written in each resolver the repository uses, in JavaScript, TypeScript and Python.

### What Does Not

Four neighboring subjects have pages of their own:

| Not this                                          | It goes here instead                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| What an index names from its own files            | [Modularization](./modularization.md#a-module-exposes-only-what-its-consumers-need)                          |
| Whether an index adds anything at all             | [Module Depth](./module-depth.md)                                                                            |
| Whether a consumer imports through an index       | [Browser Bundle Imports](./browser-bundle-imports.md)                                                        |
| How a package's `exports` map reaches a submodule | [Explicit Exports](../../monorepo/structure/explicit-exports.md), whose parent-index route this page governs |

## A Wildcard Is for Submodules Whose Audiences Coincide

A submodule's index is where the submodule decides what it exposes: it names the exports of its own
files, and everything it leaves out stays internal. Where that index exposes exactly what the parent
exposes outside itself, the parent re-exports it with `export *` and takes the decision whole. A
parent that names the same exports again makes a second list of the same decision, and the two
drift: an export added to the submodule's index is invisible through the parent until someone
remembers the second list, and one removed from the submodule stays named in the parent until the
compiler complains.

```typescript
// Correct: sessions/index.mts exposes exactly what the parent exposes, so the parent takes it whole.
export * from './sessions/index.mts';

// Disallowed: the parent restates what sessions/index.mts already decided, so a new export is added
// in two places.
export { Session, SessionStatus } from './sessions/index.mts';
```

## A Named Subset Is for Submodules Whose Audiences Differ

A submodule's index can carry an export that only the parent's own files use. A wildcard would make
that export public through the parent, so the parent names the subset it exposes. It still names it
through the submodule's index, never through the submodule's files, so the submodule keeps the
freedom to arrange them.

```typescript
// rules/index.mts also exports RuleParser, which only the parent's own files use.
// Correct: the parent names the subset it exposes, through the submodule's index.
export { RuleFile, RuleFrontMatter } from './rules/index.mts';

// Disallowed: the wildcard makes RuleParser public as well.
export * from './rules/index.mts';
```

The wildcard is for a submodule's index alone. A module's index still names the exports of its own
files, as
[A Module Exposes Only What Its Consumers Need](./modularization.md#a-module-exposes-only-what-its-consumers-need)
requires: `export *` of a file would make everything the file declares public, where the index
exists to choose.

Whether a parent re-exports a submodule at all stays the module's own choice. Where a consumer
reaches a submodule by a subpath of its own, as a hypothetical `@acme/contracts` package reaches
each domain by `./domains/<name>`, the parent leaves it out; this rule governs how a submodule the
parent does expose is re-exported.

## A Parent Never Reaches Past a Submodule's Index

A submodule is a folder with its own index inside a folder that has one, as
[Modularization](./modularization.md) defines it. A parent never re-exports from a file inside a
folder that has an index. Reaching past the index makes the parent depend on how the submodule
arranges its files, so a file renamed or split inside the submodule breaks a module that should not
have known it existed.

```typescript
// rules/ has an index.
// Correct: the parent reaches the submodule through its index.
export { RuleFile } from './rules/index.mts';

// Disallowed: the parent reaches past the index of rules/ into one of its files.
export { RuleFile } from './rules/rule-file.mts';
```

A folder with no index is not a submodule, so nothing hides its files and the parent may name them
through it. In a feature whose `components/` and `components/cards/` folders carry no index, the
feature's index names the component file directly:

```typescript
// Correct: neither components/ nor components/cards/ carries an index, so the file is named.
export { ItemCard } from './components/cards/ItemCard';
```

## The Specifier Follows the Resolver

The specifier reaches the submodule the way its resolver reaches a folder. Under bundler resolution
and CommonJS, a folder resolves to its index, so the specifier names the folder: `./controllers`.
Node's ES module resolver does no directory-index resolution and refuses a directory import with
`ERR_UNSUPPORTED_DIR_IMPORT`, so under `moduleResolution: nodenext` on an ES module, which is how
the tooling workspaces run their `.mts` sources directly, the specifier names the index file with
its extension: `./rules/index.mts`.

```typescript
// Correct: under bundler resolution, the specifier names the folder.
export * from './controllers';

// Correct: under Node's ES module resolution, the specifier names the index file, because the
// resolver refuses a directory import.
export * from './rules/index.mts';

// Disallowed: under Node's ES module resolution, this fails with ERR_UNSUPPORTED_DIR_IMPORT.
export * from './rules';
```

The base ESLint configuration enables `import-x/no-useless-path-segments` with
`noUselessIndex: true`, and only the `nodeRun` configuration turns that option off. In a workspace
that does not spread `nodeRun`, the rule reports `./rules/index.mts` as a useless segment, and its
auto-fix would break the import outright. That specifier takes the catalogued
`import-x/no-useless-path-segments` disable, whose entry
[The Catalog](../guardrails/eslint.md#the-catalog) narrows to a module Node runs directly importing
a directory's `index` barrel.

## A Python Subpackage Is Re-Exported Through Its `__all__`

A Python package's `__init__.py` is its index, and a relative specifier names the subpackage as
`.rules`. A parent package re-exports a subpackage with `from .rules import *`, which brings exactly
the names the subpackage lists in `__all__`, so a subpackage re-exported this way declares `__all__`
in its own `__init__.py`. Without it, `import *` brings every public name the subpackage's
`__init__.py` happens to bind, which is the second, implicit list this rule exists to avoid. The
wildcard applies where those names are what the parent exposes; where the subpackage's `__all__`
also lists names only the parent's modules use, the parent names the subset.

`ruff` reports every `from x import *` as `F403`, and the `F` family is selected in `importers`,
`freshness-regressor` and `label-pipeline`, so the wildcard line carries `# noqa: F403`. A parent
package that is itself re-exported builds its `__all__` from its subpackages' rather than listing
the names again, which keeps one list per export at every level. The parent binds the names as well
as the list: `import *` reads each name in `__all__` from the parent, so a parent that binds only
the subpackage module raises `AttributeError` for every name.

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

A parent that is itself re-exported builds its list from the subpackage's:

```python
# Correct: the wildcard binds the names and __all__ is built from the subpackage's, so no name is
# listed twice.
from . import rules
from .rules import *  # noqa: F403

__all__ = [*rules.__all__]

# Disallowed: the parent lists the names again, so a new one is added in two places.
__all__ = ['RuleFile', 'RuleFrontMatter']
```
