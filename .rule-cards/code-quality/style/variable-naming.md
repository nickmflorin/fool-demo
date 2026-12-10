<!-- Generated from .rule-library/code-quality/style/variable-naming.md by `yarn rules:build` — edit the library file, never this one. Rule body: 23ffb4a81a42 -->

# Variable Naming

A `const` declared at module scope (top level of a file, outside every function and block) and bound
to a **value** is named in **PascalCase** or **`CAPITALIZED_SNAKE_CASE`**, exported or not. Neither
is preferred; every other casing is excluded, above all `camelCase`, which reads as a local.

Pick one form and hold it for the file; mixing both among neighboring constants implies a
distinction that does not exist.

The kind of value does not matter: primitives, arrays, object literals, regular expressions, `Map`s
and `Set`s, lookup tables and configuration objects all take one of the two capitalized forms.

## A `const` Bound to a Function Is a Function
- **A module-scope `const` bound to a function takes the function convention instead: camelCase, or PascalCase when it is a React component.**
- **Never rename a function to PascalCase merely because it is a module-scope `const`.**

## Declarations Outside the Module-Scope Casing
- **A local, a parameter and any other binding declared inside a function or a block are governed by `.rule-library/code-quality/style/local-binding-names.md`.**
- **This rule keys on module scope, not on the `const` keyword.**
- **Types, interfaces and enums are outside this rule**: they are PascalCase for their own reasons, and enum members keep whatever casing their domain requires.

## No Linter Enforces This
- **Apply the module-scope convention while writing the declaration.**
- **Renaming an exported constant updates every reference in the same change.**

Full rule: .rule-library/code-quality/style/variable-naming.md
