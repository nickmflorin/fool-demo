<!-- Generated from .rule-library/code-quality/typescript/type-coercion.md by `yarn rules:build` — edit the library file, never this one. Rule body: d4cfc27f7e71 -->

# Type Coercion

Validate everything; assume nothing. Every value whose type the compiler did not derive from code in
this repository (an API response, parsed JSON, a caught error, a route parameter, an environment
variable, a fixture file) is untrusted until a runtime check has established its shape.

Three requirements, in order:

- **The third requirement is absolute: never "just this once", never behind a comment promising the author checked, and never as `as unknown as T` outside the one boundary cast the `larder/no-unknown-downcasting` entry in `docs/wiki/practices/code-quality/guardrails/eslint.md` catalogues.**

## `unknown`, Never `any`
- **Type an untrusted value `unknown`, never `any`.**
- **Never write `any`, and never disable the rule against it, outside an inference position.**
- **Type a type-guard parameter, a caught error and a generic default `unknown`.**
- **Use `any` only for type inference over function argument or return types.**

## Double and Non-Null Assertions
- **Never write `expr as any as T`, `expr as unknown as T`, `expr as unknown` or an assertion applied to another assertion (`expr as Person as T`).**
- **The one exception is the boundary cast the `larder/no-unknown-downcasting` entry in `docs/wiki/practices/code-quality/guardrails/eslint.md` catalogues: one library's export presented as another library's type for the same runtime value, in the one module that presents it, with an inline directive.**
- **When a double assertion looks necessary, the problem is one of three:**
- **The value was not validated: validate it.**
- **The declared type is wrong: fix it.**
- **The value is optional and the type refuses to say so: add `| null`.**
- **Never write `value!`; narrow with an assertion function instead.**

## A Type Argument the Callee Never Checks
- **A type argument passed to a generic whose implementation does not validate it is an assertion written without `as`, and is held to the same requirement.**
- **Call the generic without the type argument, annotate the result with the widest type the value can really have, and narrow it with a guard or a schema.**
- **A type argument the compiler infers asserts nothing, and neither does one the callee verifies against a schema it is given.**

## Where an Assertion Is Legitimate
- **Write an assertion only where the compiler cannot verify the claim but a reader can, and only with a comment saying why the claim is sound, in the `-- ` form every escape carries (`docs/wiki/practices/code-quality/guardrails/escape-hatches.md`).**
- **Move the coercion into a named function where it can move, so the explanation becomes a doc on that declaration and no inline comment is written.**
- **Write the guard-argument cast, `PipelineStages.includes(value as PipelineStage)`, with no comment, because the expression discharges it.**
- **Every legitimate assertion is a type-level limitation, and none is about runtime data.**
- **An assertion is legitimate on a generic return the compiler cannot prove.**
- **An assertion is legitimate on a conditional return type correlated with a parameter, where narrowing the parameter ought to narrow the return type but does not.**
- **Check first whether an overload set expresses the correlation instead, because overloads are preferred when the argument shapes are a small enumerable set.**
- **An assertion is legitimate at a type inference boundary, where a class or function body cannot see the types inferred at its call sites, so an assertion restates something the surrounding declaration already guarantees.**

### An Assertion Crosses the Smallest Distance It Can
- **Assert from the closest type the compiler can still verify, never from a wide one.**
- **Bind the value to an intermediate with a concrete type (the branch of the conditional the body has already established, with no type parameter in it) and assert from that binding to the generic form.**
- **The measure of closeness is how much of the target the source type already guarantees.**
- **`as const` is a const assertion and is always fine, because it asserts nothing about a value.**

## Prefer `satisfies` Wherever It Compiles
- **Use `satisfies` over `as` wherever both would compile.**
- **Write a lookup table whose literal values matter as `as const satisfies T`.**

## Validating Unknown Data
- **Write a hand-written guard only for a one- or two-property shape whose check reads as one expression.**
- **Use a Zod schema for anything larger: nested shapes, many fields, or any trust boundary, which is the network, the file system, the database, a form submission or a URL.**
- **Add `zod`, a catalog dependency, to a workspace crossing a trust boundary that has not declared it, rather than hand-rolling the checks.**
- **A guard that cannot typecheck without an assertion needs a schema, whatever the field count.**
- **Use `safeParse` whenever the failure is a case the caller handles (a bad request body, an invalid filter, a malformed response), so the failure path is written out and type-checked.**
- **Use `parse` only where an invalid value is a programming or deployment error with no sensible way to continue: a shipped fixture, or configuration read at boot.**
- **Never use `parse` inside a request handler.**
- **Never discard the failure: `safeParse(value).success` as a bare boolean is correct inside a type guard, where the boolean is the answer, and anywhere else `parsed.error` carries the field-level detail the user or the log needs.**
- **Derive the type from the schema with `z.infer`, never declare it alongside.**
- **Where the validation and parsing of a boundary's value live is `.rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md`.**

## HTTP Responses
- **Annotate the awaited `res.json()` result `unknown`, then validate it.**
- **Check `res.ok` first, because `fetch` rejects only on network failure and a non-2xx body is an error payload rather than the success shape.**
- **Wrap the parse in a `try`, because `json()` rejects with a `SyntaxError` on any body that is not JSON.**

Full rule: .rule-library/code-quality/typescript/type-coercion.md
