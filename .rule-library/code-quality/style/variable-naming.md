---
description:
  'Module-scope constants are PascalCase or CAPITALIZED_SNAKE_CASE, and a module-scope const bound
  to a function takes the function convention'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'model'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['simplicity.naming']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/variable-naming.md -->

# Variable Naming

A `const` declared at module scope (top level of a file, outside every function and block) and bound
to a **value** is named in **PascalCase** or **`CAPITALIZED_SNAKE_CASE`**, exported or not. Neither
is preferred; every other casing is excluded, above all `camelCase`, which reads as a local.

```typescript
// Correct: both casings are sanctioned.
const DefaultPageSize = 25;
export const SupportedLocales = ['en-US', 'en-GB'];
const MAX_RETRY_COUNT = 3;

// Disallowed: camelCase reads as a local binding.
const defaultPageSize = 25;
export const supportedLocales = ['en-US', 'en-GB'];
```

Pick one form and hold it for the file; mixing both among neighboring constants implies a
distinction that does not exist.

The kind of value does not matter: primitives, arrays, object literals, regular expressions, `Map`s
and `Set`s, lookup tables and configuration objects all take one of the two capitalized forms.

```typescript
const ChromePrintFlags = ['--headless=new', '--disable-gpu'];

const MimeTypes: Record<string, string | undefined> = {
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const RootAbsoluteStylesheetUrl = /url\((["']?)(\/[^"')]+)\1\)/g;
```

## A `const` Bound to a Function Is a Function

- **A module-scope `const` bound to a function takes the function convention instead: camelCase, or
  PascalCase when it is a React component.**
- **Never rename a function to PascalCase merely because it is a module-scope `const`.** This case
  covers most module-scope `const` declarations in this repository, since every function is a
  `const` bound to an arrow.

```typescript
// Correct: a function, so camelCase, even though it is a module-scope const.
const resolveAssetPath = (reference: string): string => path.join(PublicDir, reference);

// Correct: a React component, so PascalCase for that reason, not this one.
const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;

// Disallowed: a function renamed to PascalCase reads as a value.
const ResolveAssetPath = (reference: string): string => path.join(PublicDir, reference);
```

## Declarations Outside the Module-Scope Casing

- **A local, a parameter and any other binding declared inside a function or a block are governed by
  `.rule-library/code-quality/style/local-binding-names.md`.**
- **This rule keys on module scope, not on the `const` keyword.**
- **Types, interfaces and enums are outside this rule**: they are PascalCase for their own reasons,
  and enum members keep whatever casing their domain requires.

## No Linter Enforces This

No linter enforces the module-scope requirements of this rule: `@tooling/eslint` sets `camelcase` to
`off` and enables `@typescript-eslint/naming-convention` nowhere. The casing of a local is enforced
by `larder/local-binding-case`, per `.rule-library/code-quality/style/local-binding-names.md`.

- **Apply the module-scope convention while writing the declaration.**
- **Renaming an exported constant updates every reference in the same change.** The function
  declaration form is `docs/wiki/practices/code-quality/style/function-declarations.md`.
