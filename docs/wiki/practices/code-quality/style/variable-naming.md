<!-- Rule-sync: 23ffb4a81a42 -->

# Variable Naming

This page argues what each kind of binding is named, by the scope it is declared in and the kind of
value it holds.

## Content

Two questions decide the casing, asked in this order: where is the binding declared, and does it
hold a value or a function. A module-scope `const`, one declared at the top level of a file outside
every function and block, is capitalized when it is bound to a value: PascalCase or
`CAPITALIZED_SNAKE_CASE`, either one. A `const` bound to a function, a local and a parameter are
camelCase, apart from the exceptions [Local Bindings](#local-bindings) covers, and the PascalCase a
React component carries is there because it is a component, not because it is a constant.

The distinction the convention exists to protect is **constant against local**, and both capitalized
forms carry it equally. What neither tolerates is a module-scope constant in camelCase, which is
indistinguishable at a glance from a binding declared three lines into a function.

### Choosing Between the Capitalized Forms

The argument for PascalCase is also why most of this codebase already uses it: the form keeps a
module's exported surface visually uniform. A reader scanning an import list sees `DefaultPageSize`,
`MimeTypes` and `SizeUnits` in the same shape as `RosterIntent` and `SkillSummary`, and the shape
that stands out is camelCase, which is exactly the distinction worth seeing, because camelCase at
module scope means the binding is callable.

The case against making PascalCase the only form is that `CAPITALIZED_SNAKE_CASE` remains the most
legible shape for a multi-word scalar whose words run together badly in PascalCase, and it is what
most readers arrive already expecting for a true constant. The historical objection to
`CAPITALIZED_SNAKE_CASE` (that it is a C-era marker for a preprocessor macro, inherited when `var`
was the only declaration form and "this one does not change" was worth shouting) argues that it
carries no _extra_ information in a codebase where every module-scope binding is already `const`. It
does not argue that the form is wrong, and the repository permits both rather than spending churn on
a rename that changes nothing a reader needs.

Consistency is held per file, not across the repository: pick one form and hold it for the file. Two
neighboring constants in different casings imply a distinction that does not exist, and the reader
loses time looking for the rule that separates them.

### What Enforces the Casing

No linter enforces the module-scope requirements. `@tooling/eslint` sets `camelcase` to `off` and
enables `@typescript-eslint/naming-convention` nowhere, so both forms pass `yarn lint` silently. The
module-scope convention is applied while the declaration is being written; there is no checker to
defer it to. The casing of a local is the exception, which a lint rule enforces, as
[Local Bindings](#local-bindings) describes.

### What Belongs Here

This page sets what a binding is named by its scope and the kind of value it holds: module-scope
constants, the exception for a `const` bound to a function, locals and parameters, and the
type-level declarations the convention deliberately leaves alone.

### What Does Not

Two neighboring subjects have pages of their own:

- **What a file is named**: [File Names](../code-organization/file-names.md)
- **Which declaration form a function takes**: [Function Declarations](./function-declarations.md),
  which governs the syntax of the declaration while this page governs the name it binds

## Module-Scope Constants

A `const` declared at the top level of a file, outside every function and block, and bound to a
value, is capitalized, exported or not, in either sanctioned form.

```typescript
// Correct: PascalCase, the form most of this codebase already uses.
const DefaultPageSize = 25;
export const SupportedLocales = ['en-US', 'en-GB'];

// Correct: CAPITALIZED_SNAKE_CASE, equally sanctioned.
const MAX_RETRY_COUNT = 3;
export const SUPPORTED_LOCALES = ['en-US', 'en-GB'];

// Disallowed: camelCase at module scope reads as a local binding.
const defaultPageSize = 25;
export const supportedLocales = ['en-US', 'en-GB'];
```

The kind of value is irrelevant. Primitives, arrays, object literals, regular expressions, `Map`s
and `Set`s, lookup tables and configuration objects are all named the same way.

```typescript
const ChromePrintFlags = ['--headless=new', '--disable-gpu'];

const MimeTypes: Record<string, string | undefined> = {
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

const RootAbsoluteStylesheetUrl = /url\((["']?)(\/[^"')]+)\1\)/g;
```

## What Module-Scope Capitalization Does Not Govern

Module-scope capitalization reaches a `const` declared at the top level of a file and bound to a
value, and nothing else. Three cases outside it each take a convention of their own:

1. **A `const` Bound to a Function**: camelCase, or PascalCase for a React component
2. **Local Bindings**: camelCase, however they are declared, apart from listed exceptions
3. **Types, Interfaces and Enums**: PascalCase for their own reasons, with enum members cased by
   their domain

### A `const` Bound to a Function

A module-scope `const` bound to a function is a **function**, and takes the function convention:
camelCase, or PascalCase when it is a React component. Because every function in this repository is
declared as a `const` bound to an arrow, the function exception is not a corner case: it applies to
most module-scope `const` declarations in the codebase, and getting it wrong renames every helper in
sight.

```tsx
// Correct: a function, so camelCase, even though it is a module-scope const.
const resolveAssetPath = (reference: string): string => path.join(PublicDir, reference);

// Correct: a React component, so PascalCase for that reason, not this one.
const TabButton: FC<TabButtonProps> = ({ label }) => <button>{label}</button>;

// Disallowed: a function renamed to PascalCase for being a module-scope const reads as a value.
const ResolveAssetPath = (reference: string): string => path.join(PublicDir, reference);
```

### Local Bindings

<!-- Rule-sync: dcb0f657ab6c code-quality/style/local-binding-names -->

The Local Binding Names rule (`.rule-library/code-quality/style/local-binding-names.md`) has a
binding declared inside a function or a block stay camelCase. The requirement keys on module scope,
not on the `const` keyword, because the casing tells a reader where a binding comes from, and a
`const` inside a callback is as local as a parameter:

```typescript
// Correct: the callback declares the constant, so the constant is camelCase.
describe('listOrders', () => {
  const pageSize = 2;
});

// Disallowed: the callback declares the constant, and the name is PascalCase.
describe('listOrders', () => {
  const PageSize = 2;
});
```

The `larder/local-binding-case` lint rule decides the casing. A model that judges it reports a
PascalCase local on some runs and not on others, while a syntax rule decides the same local the same
way on every run.

#### Why Some Local Bindings Keep Their Names

The exemptions that the Local Binding Names rule lists cover bindings whose casing carries meaning
or follows from another convention. React resolves a lower-case JSX name as a host element, and a
lower-case callee of `new` reads as a function, so a rename in either place changes what the code
does or how it reads. Each group of exemptions has a reason of its own:

| The exempt binding                                 | Why it keeps its name                                                       |
| -------------------------------------------------- | --------------------------------------------------------------------------- |
| A shorthand destructured property                  | A new name needs an alias, which [Destructuring Renames][renames] restricts |
| A class, held, constructed or compared against     | PascalCase marks a class                                                    |
| A component, rendered, declared or passed by value | PascalCase marks a component to React and to the tools that read it         |

[renames]: ./destructuring/destructuring-renames.md

### Types, Interfaces and Enums

Type-level declarations are outside this rule. Types, interfaces and enums are PascalCase already,
for their own reasons. Enum **members** keep whatever casing their domain requires: members that
mirror an upstream API's error codes keep the casing the API spells them in,
`CAPITALIZED_SNAKE_CASE` included.

## Applying the Convention

The module-scope requirements govern new declarations and deliberate restructures. Parts of this
repository predate them; do not mass-rename existing constants as a side effect of unrelated work.
When a declaration is already being added, moved or rewritten, bring its name into conformance as
part of that change.

Renaming an **exported** constant is a breaking change for every module that imports it, so the
rename and every reference update land in the same change.
