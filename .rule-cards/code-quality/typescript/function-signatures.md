<!-- Generated from .rule-library/code-quality/typescript/function-signatures.md by `yarn rules:build` — edit the library file, never this one. Rule body: 7b8022293879 -->

# Function Signatures

No two positional parameters share a type. The parameters the function's name implies are
positional, first and few; everything else arrives in one options object, last.

Which syntactic form declares the function and how a parameter object is destructured is
`docs/wiki/practices/code-quality/style/function-declarations.md`. How a parameter is documented is
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/functions.md`.

## Two Positional Parameters Never Share a Type
- **No two positional parameters share a type, whatever the names say.**
- **Where two values of one type are genuinely a pair (a range, a coordinate), make them one object with named members.**
- **A rest parameter is not two parameters.**

## The Name Implies the Positional Parameters
- **The parameters a function's name implies are positional, come first, and number one or two.**
- **Everything the name does not imply arrives in one options interface named `<Function>Options`, last.**
- **The options object is itself optional when every member is.**
- **A trailing positional the name does not explain is refused, and a positional boolean is a flag argument by any name.**

## Patterns That Follow From the Two Rules
- **A primary argument and a callback: the callback is what the name implies, so it is positional, as in `onEach(items, visit)`.**
- **A callback that is one of several configurable behaviors is a member of the options object instead, as in `dispatch(reminders, { onFailure })`.**
- **A constructor with several values of one type takes them as one options object**: `new Rect(0, 0, 100, 100)` is four numbers in an order the reader has to remember, and `new Rect({ x: 0, y: 0, width: 100, height: 100 })` is the same information, named.
- **A NestJS provider's constructor is exempt from the options rule (the container injects positionally by type) and still bound by the same-type rule, which the container resolves with an injection token where two dependencies share one.**
- **A function that takes only supplementary arguments, one whose name implies no primary argument, takes a single options object and nothing positional**, as in `listSessions({ itemId, limit })`.
- **A primary argument that is a pair becomes one positional of a named shape**: two positionals of one type that are one thing (the `between(start, end)` above), and the shape is the type the rest of the code passes around.
- **In an overload set, every overload keeps the same positional parameters in the same positions, and varies the options object or the return type.**
- **An overload that reorders positionals defeats the point of a positional.**

## Applying the Convention
- **A signature that breaks either rule is reshaped when its function is already being changed, and every caller moves with it.**
- **A signature is never reshaped as a side effect of unrelated work.**

Full rule: .rule-library/code-quality/typescript/function-signatures.md
