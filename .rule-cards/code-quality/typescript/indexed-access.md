<!-- Generated from .rule-library/code-quality/typescript/indexed-access.md by `yarn rules:build` — edit the library file, never this one. Rule body: d4f03d7882d4 -->

# Indexed Access

Every workspace extends `tooling/tsconfig/src/tsconfig.base.json`, which sets `strict: true`.
`strict` does **not** include `noUncheckedIndexedAccess`, so an index access into an array or a
string-index signature is typed `T`, not `T | undefined`:

A few workspaces turn it on for themselves, each in its own `tsconfig.json`, and inside those the
compiler does this rule's work; `git grep -l noUncheckedIndexedAccess -- '*tsconfig*.json'` lists
them. Everywhere else an index access is an unchecked assertion that the index is in bounds, as
unsafe as `as Row` and less visible. Write one **only** where the index is guaranteed to exist by
the structure of the code around it, visibly:

A loop bounded by the length is the third case that qualifies, and it is the one to stop writing:
`for...of` iterates without an index, and `entries()` supplies one where the body needs the
position.

An access is **not** justified when the collection comes from a query, a parse, a `filter`, a
`split`, a regular expression, or any other source whose size is not established at the access site,
and the forms it takes are more varied than `rows[0]`:

The destructuring form is an index access in pattern syntax: `itemId` and `sessionId` are `parts[0]`
and `parts[1]`, typed `string` in any workspace that does not opt into `noUncheckedIndexedAccess`.
For each of these, produce a value that is explicitly `T | undefined` and handle the absence.

## Preferred Forms
- **Prefer `Array.prototype.at` for any access whose index is not already bounded.**
- **Destructure an array only where its type is a tuple.**
- **Take a `split` result position by position through `at()`, or validate it into a tuple first.**
- **Use `array.find(fn)` in place of `array.filter(fn)[0]`.**

### Records: `Partial<Record>` for Every Non-Finite Key
- **Declare a `Record` whose key type is not a finite union as `Partial<Record<K, V>>`, wherever it is declared (a parameter, a return type, a field, a local).**
- **Declare a `Record` keyed by a literal union, an enum or a discriminant without `Partial`.**
- **Annotate the receiving binding of a record that is not yours to declare with `(typeof record)[string] | undefined`.**
- **Where a function requires a non-empty collection, say so in the signature and let the caller narrow.**

## Widen Through the Reference Type
- **Never delete a truthiness check on an index access, because the gap is in the type.**
- **Give the value a type that includes `undefined`, derived from the collection being indexed and never restated.**

## Common Unchecked Sources
- **Never index the result of `split`, `exec`, `filter`, `Object.keys`, an awaited query or `JSON.parse` without handling the absent case.**

Full rule: .rule-library/code-quality/typescript/indexed-access.md
