---
description:
  'An exported name carries the subject an importer in another module needs, while a module-local
  one may lean on its file, in every language'
paths:
  - '**/*.<js-ts>'
  - '**/*.sh'
select:
  acts: ['design-document']
  exclude: ['<spec-file>', '**/tests/**']
  anticipates: ['**/*.py', '**/*.rs', '**/*.cpp', '**/*.h']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/code-organization/name-specificity.md -->

# Name Specificity

A name is as specific as the furthest place it is read. Whether a declaration is exposed outside its
module decides how much of its subject the name carries itself. The rule binds every language that
imports and exports code; casing is each language's own, and the rule governs what a name says.

## Specificity Follows Exposure

- **A module-local name leans on its file.** Inside `pages.mts`, a local `isListed` reads as a check
  on a page, because the file supplies the subject, and the name restates none of it.
- **An exposed name carries its subject.** An importer reads it in a file about something else, so
  the name says what kind of thing it holds and which subject it belongs to: the domain, the
  workspace or the tree it describes.
- What counts as exposed is the language's own line, and every row is read the same way:

  | Language       | Exposed                                                             |
  | -------------- | ------------------------------------------------------------------- |
  | TypeScript, JS | An `export`, and most of all one re-exported from a package's entry |
  | Python         | A name with no leading underscore, and every name in `__all__`      |
  | Rust           | A `pub` item, not a `pub(crate)` one                                |
  | Go             | An identifier that starts with a capital letter                     |
  | C, C++, C#     | A declaration in a header, or a `public` member                     |

- **Specificity is the subject, never the location.** The name says what the value is about
  (`DocsPage`, `ReviewRule`), never which file or folder declares it (`ConfigPages`, `SrcRules`).
- **A name that would collide is too vague.** A second declaration in another module that could
  fairly take the same exposed name means neither is specific enough.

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

```python
# Correct: the helper is underscored, so the file supplies the subject.
def _is_listed(page: DocsPage) -> bool: ...

# Disallowed: the subject restated in a name nobody outside the file reads.
def _is_docs_page_listed(page: DocsPage) -> bool: ...
```

## Applying the Convention

- Whether a set, a list or a record keyed by a set is named in the singular or the plural is
  `docs/wiki/practices/code-quality/style/set-naming.md`. Which form a TypeScript set takes is
  `docs/wiki/practices/code-quality/typescript/identifier-sets.md`. How a module-scope constant is
  cased is `docs/wiki/practices/code-quality/style/variable-naming.md`.
- This rule governs an exported declaration's name by its exposure, and
  `docs/wiki/practices/code-quality/code-organization/modularization.md` governs a module folder's
  name by its place, read from the module around it.
- **An existing name converts in a change that already edits its declaration, per
  `docs/wiki/practices/workflow/change-scope.md`, and every importer is repointed in that change.**
