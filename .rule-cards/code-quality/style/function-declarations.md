<!-- Generated from .rule-library/code-quality/style/function-declarations.md by `yarn rules:build` — edit the library file, never this one. Rule body: 630d9b0cfd40 -->

# Function Declarations

Declare every function as a `const` bound to an arrow function. Do not use the `function` keyword
for a normal declaration (exported or not, at module scope or inside a body).

React components take the same form, typed with `FC` imported by name (`import type { FC }`), never
`React.FC`, per `docs/wiki/practices/code-quality/react/named-imports.md`:

A component whose body dispatches over a union keeps `FC` and adds a `ReactElement` return
annotation to the arrow. `FC`'s return type admits `undefined`, so under `FC` alone an unhandled
member compiles; the annotation excludes `undefined`, and it is what carries the exhaustiveness, per
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`:

## The `FC` Generic Already Types the Parameters
- **`FC<Props>` types the component's parameter, so the destructure takes no second annotation.**
- **The ban on annotating the destructure governs a test component too.**
- **A generic component is an arrow like any other.**
- **In a `.tsx` file a lone type parameter is written `<T,>`**; a parameter with a constraint, or a `.ts` file, needs no comma.

## Destructure an Argument in the Signature
- **A parameter is destructured in the signature or not at all.**

## A Function-Bound `const` Is Named as a Function
- **A `const` bound to a function is a function, so it is camelCase, or PascalCase when it is a React component; `const` never makes it a PascalCase constant**, per `docs/wiki/practices/code-quality/style/variable-naming.md`.

## The Two Exceptions
- **Only an overload set and a generator justify `function`, because an arrow cannot express either.**

### Overload Sets
- **A function with more than one call signature is written with `function` for its signatures and its implementation alike.**
- **The exception is the overload set, not the file**: a helper beside it is still an arrow `const`.
- **The core JSDoc block goes on the implementation signature**; `docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/functions.md`, under _Overloads_, governs what an individual signature may add.
- **An interface-typed `const` carrying multiple call signatures is a legitimate alternative when the signatures are already worth naming as a type.**
- **Do not contort a two-signature helper into one to avoid `function`.**

### Generators
- **`function*` has no arrow equivalent.**

## Not Governed
- **Class methods and object-literal methods are method definitions, not function declarations, and keep their own syntax.**
- **A class method needing a lexically bound `this` for a callback may still be a class property bound to an arrow.**

## Applying the Convention
- **Convert a `function` declaration when a change already edits it.**
- **A conversion is a same-file change with no call-site impact; check only that nothing calls the function above its new declaration.**

Full rule: .rule-library/code-quality/style/function-declarations.md
