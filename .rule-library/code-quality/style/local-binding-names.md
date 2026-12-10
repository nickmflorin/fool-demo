---
description:
  'A binding declared inside a function or a block, such as a variable, a parameter, a catch
  parameter or the name of a nested function, is camelCase'
paths:
  - '**/*.<js-ts>'
select:
  acts: ['design-document']
enforcement:
  - type: 'tool'
    by: ['eslint:larder/local-binding-case']
    covers: 'complete'
  - type: 'review'
    reviewers: []
    classifications: ['simplicity.naming']
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/style/variable-naming.md -->

# Local Binding Names

A binding declared inside a function or a block (a variable, a parameter, a catch parameter or the
name of a nested function) is camelCase, however it is declared, apart from the bindings that keep
their names, which the last section lists. The rule keys on module scope, not on the `const`
keyword.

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

- **A local name may open with `_` or `$`, and a name made of those characters alone is allowed.**
- `larder/local-binding-case` enforces the rule at `error`. It renames the binding and every
  reference where the new name is free, and reports without a fix otherwise.

## Bindings Outside the Local Binding Rule

The rule does not reach the following declarations, and the lint does not read them:

- A module-scope binding, which `.rule-library/code-quality/style/variable-naming.md` governs
- A type, an interface, an enum or an enum member
- A class name
- An import
- A TypeScript parameter property
- A parameter of a signature with no body
- The own name of a named function expression
- A binding declared directly in a namespace or module block

## Local Bindings That Keep Their Names

The lint exempts each binding below, whose name stays as it is:

- **A binding that keeps a destructured property's own name through a shorthand property, defaulted
  or not, keeps its name.**
- **A binding whose initializer is a class expression keeps its name.**
- **A binding used as the callee of `new` keeps its name.**
- **A binding whose name is rendered as a JSX element anywhere in the file keeps its name.**
- **A function that renders JSX or calls a hook keeps its name.**
- **A binding whose name the camelCase conversion leaves unchanged keeps its name**, such as one
  holding a `$` after its first letter.
- **A PascalCase binding passed as a value under a key that React Router or Testing Library reads as
  a component keeps its name**, whether the key is a JSX attribute or an object property.
- **A PascalCase binding that is the first argument of `createElement` keeps its name.**
- **A PascalCase binding that is the superclass of a class, or the right side of `instanceof`, keeps
  its name.**
- **A PascalCase binding that React's `memo`, `forwardRef` or `lazy` wraps or initializes keeps its
  name.**
- **A PascalCase function whose body is only `null` or `return null` keeps its name.**
