<!-- Rule-sync: f0325cfedb06 -->

# Name Specificity

A name is as specific as the furthest place it is read. A declaration nobody imports is read beside
the file that explains it, and an exposed one is read in a file about something else, so the second
has to carry the subject the first borrows from its surroundings. The rule belongs to code
organization rather than to style because it decides what a module's surface says about its subject,
and it binds every language that imports and exports code.

## Specificity Follows Exposure

An exposed name is read at its import, in a file whose own subject is something else. A hook that
imports a page registry, a rule registry and a skill registry reads all three side by side, and a
name like `PageId` tells that reader nothing the import line did not: which pages, belonging to
what. The cost lands twice, once on every reader of the importing file, and again when a second
workspace declares pages of its own and the obvious name is already taken, so one of the two is
renamed under pressure and the other keeps a name that was never specific enough.

The name therefore carries its subject: the domain, the workspace or the tree it describes. The
subject is what the value is about, never where it is declared, because a file moves and its subject
does not:

```typescript
// tooling/monorepo/src/config/pages.mts

// Disallowed: imported into a hook beside its rules and its skills, `PageId` says nothing about
// which pages, and the next workspace to declare pages takes the same name.
export const PageId = Object.freeze({ Overview: 'overview', Layout: 'layout' });

// Correct: the name carries the subject an importer elsewhere needs.
export const DocsPageId = Object.freeze({ Overview: 'overview', Layout: 'layout' });
```

```python
# clis/label_pipeline/pages.py

# Disallowed: importable, so every importer reads "Page" with no subject, and the next module to
# declare pages takes the same name.
class Page(Enum):
    OVERVIEW = "overview"

# Correct: the class carries the subject an importer elsewhere needs.
class DocsPage(Enum):
    OVERVIEW = "overview"
```

### What Counts as Exposed

Each language draws the line between a module's inside and its surface in its own way, and the rule
follows that line rather than inventing one:

| Language       | Exposed                                                             |
| -------------- | ------------------------------------------------------------------- |
| TypeScript, JS | An `export`, and most of all one re-exported from a package's entry |
| Python         | A name with no leading underscore, and every name in `__all__`      |
| Rust           | A `pub` item, not a `pub(crate)` one                                |
| Go             | An identifier that starts with a capital letter                     |
| C, C++, C#     | A declaration in a header, or a `public` member                     |

A package's public entry is the widest exposure there is: a name re-exported from its `exports` map
or its `__init__.py` is read across workspaces, so it carries the subject it would need there.

### A Local Name Leans on Its File

The same reasoning runs the other way. A declaration that is not exposed is read only inside its
file, where the file name, the surrounding declarations and the exposed names already state the
subject. Restating it in every local name lengthens each line without telling the reader anything
new:

```python
# Correct: the helper is underscored, so the file supplies the subject.
def _is_listed(page: DocsPage) -> bool: ...

# Disallowed: the subject restated in a name nobody outside the file reads.
def _is_docs_page_listed(page: DocsPage) -> bool: ...
```

The test for an exposed name is a collision: if a declaration in another module could fairly take
the same name, neither is specific enough.

## Applying the Convention

Whether a set, a list or a record keyed by a set is named in the singular or the plural is
[Naming Sets, Lists and Models](../style/set-naming.md); which form a TypeScript set takes is
[Identifier Sets and Their Models](../typescript/identifier-sets.md); how a module-scope constant is
cased is [Variable Naming](../style/variable-naming.md). This page governs an exported declaration's
name by its exposure, and [Modularization](./modularization.md) governs a module folder's name by
its place, read from the module around it. Nothing lints a name's specificity, so the Claude review
holds it. An existing name converts in a change that already edits its declaration, per
[Change Scope](../../workflow/change-scope.md), and that change repoints every importer.
