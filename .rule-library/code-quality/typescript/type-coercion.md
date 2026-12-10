---
description: 'No type assertions; validate rather than assert at every trust boundary'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'tool'
    by:
      - 'eslint:@typescript-eslint/no-explicit-any'
      - 'eslint:@typescript-eslint/no-non-null-assertion'
      - 'eslint:@typescript-eslint/no-unsafe-assignment'
      - 'eslint:larder/no-unknown-downcasting'
      - 'eslint:larder/no-unknown-downcasting-in-specs'
    covers: 'partial'
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing', 'security.input']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/type-coercion.md -->

# Type Coercion

Validate everything; assume nothing. Every value whose type the compiler did not derive from code in
this repository (an API response, parsed JSON, a caught error, a route parameter, an environment
variable, a fixture file) is untrusted until a runtime check has established its shape.

Three requirements, in order:

1. A value of unknown shape is typed **`unknown`**, never `any`.
2. It is narrowed by a real runtime check (a type guard, an assertion function, or a schema) before
   a single property is read from it.
3. A type assertion (`as`) is **never** used to skip step 2.

- **The third requirement is absolute: never "just this once", never behind a comment promising the
  author checked, and never as `as unknown as T` outside the one boundary cast the
  `larder/no-unknown-downcasting` entry in `docs/wiki/practices/code-quality/guardrails/eslint.md`
  catalogues.**

```typescript
declare const payload: unknown;

// Disallowed: nothing verified any of this. The program is now typed as though it had.
const skill = payload as Skill;
const label = (payload as { readonly label: string }).label;
const client = undefined as unknown as DataSource;

// Correct: the schema performs the check, and the type comes out of the check rather than around
// it.
const parsed = SkillSchema.safeParse(payload);
if (!parsed.success) {
  throw new TypeError(`The skill payload is invalid: ${parsed.error.message}`);
}
const label = parsed.data.label;
```

## `unknown`, Never `any`

- **Type an untrusted value `unknown`, never `any`.**
- **Never write `any`, and never disable the rule against it, outside an inference position.**

```typescript
// Disallowed: `any` propagates. `crated_at` is a typo for `created_at`, and it compiles anyway.
const data: any = await response.json();
const startDate = new Date(data[0].crated_at);

// Correct: `unknown` permits no operations until the value has been narrowed, so the typo is
// impossible to write.
const data: unknown = await response.json();
const parsed = z.array(ItemSchema).safeParse(data);
```

- **Type a type-guard parameter, a caught error and a generic default `unknown`.**
- **Use `any` only for type inference over function argument or return types.**

```typescript
// Correct: an inference position, where `any[]` only widens what the conditional may match and the
// return type is inferred.
type ReturnTypeOf<T> = T extends (...args: any[]) => infer R ? R : never;

// Disallowed: the return is written `any` rather than inferred, so every caller's result is
// unchecked.
type ReturnTypeOf<T> = T extends (...args: any[]) => any ? any : never;
```

## Double and Non-Null Assertions

- **Never write `expr as any as T`, `expr as unknown as T`, `expr as unknown` or an assertion
  applied to another assertion (`expr as Person as T`).**
- **The one exception is the boundary cast the `larder/no-unknown-downcasting` entry in
  `docs/wiki/practices/code-quality/guardrails/eslint.md` catalogues: one library's export presented
  as another library's type for the same runtime value, in the one module that presents it, with an
  inline directive.**

```typescript
// Disallowed: this lies about a value that is genuinely absent, so every dereference is unchecked.
return undefined as unknown as DataSource;

// Correct: the value really may be absent, so the type says so and the caller handles it.
const resolveDataSource = (): DataSource | null =>
  typeof window === 'undefined' ? initialize() : null;
```

- **When a double assertion looks necessary, the problem is one of three:**
  - **The value was not validated: validate it.**
  - **The declared type is wrong: fix it.**
  - **The value is optional and the type refuses to say so: add `| null`.**
- **Never write `value!`; narrow with an assertion function instead.**

```typescript
declare const record: Item | undefined;

// Disallowed: it advertises that the author considered the absence case and dismissed it.
return record!.id;

// Correct: the check exists, and it throws with a message when it fails.
assertDefined(record);
return record.id;
```

## A Type Argument the Callee Never Checks

- **A type argument passed to a generic whose implementation does not validate it is an assertion
  written without `as`, and is held to the same requirement.** `ctx.getType<T>()`,
  `switchToHttp().getRequest<T>()` and `GqlExecutionContext.create(ctx).getContext<T>()` return
  whatever the runtime holds, typed as whatever the caller named.
- **Call the generic without the type argument, annotate the result with the widest type the value
  can really have, and narrow it with a guard or a schema.**

```typescript
// Disallowed: the type argument tells the compiler what `getType` returns and checks nothing, so an
// unexpected context type reaches the dispatch as though it were a member.
const type = ctx.getType<GqlContextType>();

// Correct: the raw string is narrowed by a guard, and anything else is refused at the boundary.
const type: string = ctx.getType();
if (!isRequestTransport(type)) {
  throw new ForbiddenException(`A ${type} execution context is not supported`);
}
```

- **A type argument the compiler infers asserts nothing, and neither does one the callee verifies
  against a schema it is given.**

## Where an Assertion Is Legitimate

- **Write an assertion only where the compiler cannot verify the claim but a reader can, and only
  with a comment saying why the claim is sound, in the `-- ` form every escape carries
  (`docs/wiki/practices/code-quality/guardrails/escape-hatches.md`).**
- **Move the coercion into a named function where it can move, so the explanation becomes a doc on
  that declaration and no inline comment is written.**
  `docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md` shows
  `parseUnitlessSize` in that form. The inline comment is the last resort, and the examples below
  are that form.
- **Write the guard-argument cast, `PipelineStages.includes(value as PipelineStage)`, with no
  comment, because the expression discharges it.**
  `docs/wiki/practices/code-quality/typescript/type-guards.md` fixes its placement, and the
  `enumGuard` factory keeps it inside one helper.
- **Every legitimate assertion is a type-level limitation, and none is about runtime data.**

```typescript
// Disallowed: a comment does not make an unvalidated coercion sound. The claim is about runtime
// data, which is a claim only a runtime check can make.
/* The larder API always returns this shape. */
return data as Item[];
```

The three type-level cases:

- **An assertion is legitimate on a generic return the compiler cannot prove.** The type parameter
  is unresolved inside the body, so a concrete value cannot be shown to satisfy it, even when a
  check the body ran has settled which branch of a conditional return type applies.

  ```typescript
  type ParsedUnitlessSize<O extends { strict?: boolean }> = O extends { strict: false }
    ? null | number
    : number;

  export const parseUnitlessSize = <O extends { strict?: boolean }>(
    value: string,
    opts?: O,
  ): ParsedUnitlessSize<O> => {
    if (opts?.strict !== false) {
      throw new TypeError(`The provided size, '${value}', is invalid!`);
    }
    /* Safe type coercion -- reaching this return means `strict` was passed as `false`, which
       resolves the conditional return type to `null | number`. `O` is still unresolved here, so the
       checker cannot make that connection on its own. */
    return null as ParsedUnitlessSize<O>;
  };
  ```

- **An assertion is legitimate on a conditional return type correlated with a parameter, where
  narrowing the parameter ought to narrow the return type but does not.**
  - **Check first whether an overload set expresses the correlation instead, because overloads are
    preferred when the argument shapes are a small enumerable set.**
- **An assertion is legitimate at a type inference boundary, where a class or function body cannot
  see the types inferred at its call sites, so an assertion restates something the surrounding
  declaration already guarantees.**

### An Assertion Crosses the Smallest Distance It Can

Where one of the three cases applies:

- **Assert from the closest type the compiler can still verify, never from a wide one.**
- **Bind the value to an intermediate with a concrete type (the branch of the conditional the body
  has already established, with no type parameter in it) and assert from that binding to the generic
  form.**

```typescript
type RoutePath<O extends { localized?: boolean }> = O extends { localized: true }
  ? `/${string}/${string}`
  : `/${string}`;

// Disallowed: `join` returns `string`, so the assertion vouches for the whole shape, and a
// segment dropped from the array still compiles.
const localize = <O extends { localized: true }>(
  path: `/${string}`,
  locale: string,
): RoutePath<O> => ['', locale, path.slice(1)].join('/') as RoutePath<O>;

// Correct: the compiler verifies the shape at the intermediate, and the assertion claims only that
// the shape is the branch `O` selects.
const localize = <O extends { localized: true }>(
  path: `/${string}`,
  locale: string,
): RoutePath<O> => {
  const localized: `/${string}/${string}` = `/${locale}${path}`;
  /* Safe type coercion -- `O` extends `{ localized: true }`, which resolves `RoutePath<O>` to the
     shape `localized` already has. `O` is unresolved here, so the checker cannot relate the two. */
  return localized as RoutePath<O>;
};
```

- **The measure of closeness is how much of the target the source type already guarantees.**
  `` `/${string}` `` to `` `/${string}-${string}` `` asserts one separator; `string` to the same
  target asserts the leading slash as well, and `unknown` asserts that the value is a string at all.
- **`as const` is a const assertion and is always fine, because it asserts nothing about a value.**

```typescript
// Correct: inferred as a `readonly` tuple of the four stages, so the derived union is exact.
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'] as const;
export type PipelineStage = (typeof PipelineStages)[number];

// Disallowed: inferred as `string[]`, so `PipelineStage` is `string`.
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'];
export type PipelineStage = (typeof PipelineStages)[number];
```

## Prefer `satisfies` Wherever It Compiles

- **Use `satisfies` over `as` wherever both would compile.**

```typescript
type FilterValue = string | string[];

// Disallowed: the assertion widens every value, so nothing downstream knows `search` is a string —
// and the object was never really checked, only compared for overlap.
const Filters = { search: 'react', skills: ['typescript'] } as Record<string, FilterValue>;

// Correct: every value is verified and inference is untouched.
const Filters = { search: 'react', skills: ['typescript'] } satisfies Record<string, FilterValue>;
```

| Form                                     | What it does                                         |
| ---------------------------------------- | ---------------------------------------------------- |
| `const x: T = value`                     | Checks, and widens `x` to `T`.                       |
| `const x = value satisfies T`            | Checks, and leaves `x` at its inferred type.         |
| `const x = value as T` **(last resort)** | Checks nothing beyond overlap; forces `x` to be `T`. |

- **Write a lookup table whose literal values matter as `as const satisfies T`.**

## Validating Unknown Data

- **Write a hand-written guard only for a one- or two-property shape whose check reads as one
  expression.**
- **Use a Zod schema for anything larger: nested shapes, many fields, or any trust boundary, which
  is the network, the file system, the database, a form submission or a URL.**
- **Add `zod`, a catalog dependency, to a workspace crossing a trust boundary that has not declared
  it, rather than hand-rolling the checks.**
- **A guard that cannot typecheck without an assertion needs a schema, whatever the field count.**
  Reaching for `as Record<string, unknown>` so an `unknown` can be destructured is the signal.

```typescript
// Disallowed: the assertion exists only so the destructure compiles, and the predicate then
// promises a shape whose fields were checked for type but never for value.
const isSubjectSpeechDetectedEvent = (value: unknown): value is SubjectSpeechDetectedEvent => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { kind, promptId, startMs } = value as Record<string, unknown>;
  return (
    kind === 'subjectSpeechDetected' && typeof promptId === 'string' && typeof startMs === 'number'
  );
};

// Correct: no coercion, and the constraints the hand-rolled form omitted are part of the schema.
const SubjectSpeechDetectedEventSchema = z.object({
  kind: z.literal('subjectSpeechDetected'),
  promptId: z.string().nonempty(),
  startMs: z.number().nonnegative().int(),
});
```

```typescript
// Disallowed: one of twelve fields is checked, and only for presence rather than for type. The
// predicate promises the whole shape anyway, and nothing will ever report that it does not hold.
const isJsonSkill = (value: unknown): value is JsonSkill =>
  typeof value === 'object' && value !== null && 'label' in value;
```

- **Use `safeParse` whenever the failure is a case the caller handles (a bad request body, an
  invalid filter, a malformed response), so the failure path is written out and type-checked.**
- **Use `parse` only where an invalid value is a programming or deployment error with no sensible
  way to continue: a shipped fixture, or configuration read at boot.**
- **Never use `parse` inside a request handler.**
- **Never discard the failure: `safeParse(value).success` as a bare boolean is correct inside a type
  guard, where the boolean is the answer, and anywhere else `parsed.error` carries the field-level
  detail the user or the log needs.**

- **Derive the type from the schema with `z.infer`, never declare it alongside.**

```typescript
export const ItemSchema = z.object({
  slug: z.string(),
  displayName: z.string(),
  bio: z.string().nullable(),
});

// Correct: one declaration, so a field added to the schema reaches the type.
export type Item = z.infer<typeof ItemSchema>;

// Disallowed: a second declaration that nothing keeps in step with the schema.
export interface Item {
  readonly slug: string;
  readonly displayName: string;
  readonly bio: null | string;
}
```

- **Where the validation and parsing of a boundary's value live is
  `.rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md`.**

## HTTP Responses

```typescript
// Disallowed: `user` is an `any` wearing a `User` annotation. Nothing was checked.
const user: User = await res.json();

// Disallowed, and worse: the assertion makes the expression's type `User`, so the only signal that
// this value was never validated is gone.
const user = (await res.json()) as User;
```

- **Annotate the awaited `res.json()` result `unknown`, then validate it.** That annotation is the
  one place an `any` may be absorbed.
- **Check `res.ok` first, because `fetch` rejects only on network failure and a non-2xx body is an
  error payload rather than the success shape.**
- **Wrap the parse in a `try`, because `json()` rejects with a `SyntaxError` on any body that is not
  JSON.**

```typescript
// Correct: status first, then a guarded parse, then validation.
const res = await fetch(url);
if (!res.ok) {
  return { error: await processErrorResponse(res) };
}

let body: unknown;
try {
  body = await res.json();
} catch {
  return { error: new SerializationError({ method: 'GET', status: res.status, url }) };
}

const parsed = UserSchema.safeParse(body);

// Disallowed: a 500's error body is typed as a `User`, a non-JSON body throws out of the function
// uncaught, and the assertion means none of it is noticed.
return (await res.json()) as User;
```

## What the Linter Does and Does Not Catch

- `tooling/eslint/src/configs/base/typescript.mjs` sets each of the following rules at `error` for
  every workspace, with the type-aware program the `no-unsafe-*` family needs:
  `@typescript-eslint/no-explicit-any` (with `ignoreRestArgs` set),
  `@typescript-eslint/no-unsafe-assignment`, `@typescript-eslint/no-unsafe-argument`,
  `@typescript-eslint/no-unsafe-member-access`, `@typescript-eslint/no-unsafe-call`,
  `@typescript-eslint/no-unsafe-return` and `@typescript-eslint/no-non-null-assertion`.
- `larder/no-unknown-downcasting` reports an assertion to `unknown` and an assertion applied to
  another assertion in production code, and `larder/no-unknown-downcasting-in-specs` reports them in
  specs, each at `error`.
- The `no-unsafe-*` five are one perimeter, and disabling any one reopens it.
- No rule reports a plain `as`, or a type argument the callee never checks.

## Applying the Convention

Guard signatures and totality are `docs/wiki/practices/code-quality/typescript/type-guards.md`; how
an untrusted value meant to be a member of a finite set is validated and dispatched is
`docs/wiki/practices/code-quality/typescript/exhaustiveness.md`. Which api client calls return a
payload typed from the committed schema, and so need no runtime check, is
`docs/wiki/practices/code-quality/api-client-calls.md`.
