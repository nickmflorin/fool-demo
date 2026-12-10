<!-- Generated from .rule-library/code-quality/style/local-binding-names.md by `yarn rules:build` — edit the library file, never this one. Rule body: dcb0f657ab6c -->

# Local Binding Names

A binding declared inside a function or a block (a variable, a parameter, a catch parameter or the
name of a nested function) is camelCase, however it is declared, apart from the bindings that keep
their names, which the last section lists. The rule keys on module scope, not on the `const`
keyword.

- **A local name may open with `_` or `$`, and a name made of those characters alone is allowed.**

## Local Bindings That Keep Their Names
- **A binding that keeps a destructured property's own name through a shorthand property, defaulted or not, keeps its name.**
- **A binding whose initializer is a class expression keeps its name.**
- **A binding used as the callee of `new` keeps its name.**
- **A binding whose name is rendered as a JSX element anywhere in the file keeps its name.**
- **A function that renders JSX or calls a hook keeps its name.**
- **A binding whose name the camelCase conversion leaves unchanged keeps its name**, such as one holding a `$` after its first letter.
- **A PascalCase binding passed as a value under a key that React Router or Testing Library reads as a component keeps its name**, whether the key is a JSX attribute or an object property.
- **A PascalCase binding that is the first argument of `createElement` keeps its name.**
- **A PascalCase binding that is the superclass of a class, or the right side of `instanceof`, keeps its name.**
- **A PascalCase binding that React's `memo`, `forwardRef` or `lazy` wraps or initializes keeps its name.**
- **A PascalCase function whose body is only `null` or `return null` keeps its name.**

Full rule: .rule-library/code-quality/style/local-binding-names.md
