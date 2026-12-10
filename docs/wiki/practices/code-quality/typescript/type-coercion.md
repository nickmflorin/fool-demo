<!-- Rule-sync: d4cfc27f7e71 -->

# Type Coercion

This page sets how a value crosses from untrusted to typed, and which coercions are disallowed.

## Content

Validate everything. Nothing is ever assumed. Every value whose type the compiler did not derive
from code in this repository (an API response, a parsed JSON blob, a caught error, a route
parameter, an environment variable, a fixture file) is untrusted until a runtime check has
established its shape.

The rule makes three requirements, in order:

1. A value of unknown shape is typed **`unknown`**, never `any`.
2. It is narrowed by a real runtime check (a type guard, an assertion function, or a schema) before
   a single property is read from it.
3. A type assertion (`as`) is **never** used to skip step 2.

The third requirement is absolute. It admits no "just this once", no "I know it is a string here",
and no comment promising that the author checked. There is no `as unknown as T` escape hatch outside
the one boundary cast [ESLint](../guardrails/eslint.md) catalogues under
`larder/no-unknown-downcasting`, and there is no volume of confidence that substitutes for a check
the program can actually perform.

The reason the bar is this high is that an assertion is unlike every other construct in the
language: it is erased before the code runs. A wrong `as` produces no exception, no `null` and no
warning. It produces only a value that does not match its declared type, propagating until something
far away reads a property that is not there. Nothing in the toolchain reports it either. There is no
lint rule for a plain `as`, because to the linter an assertion is a well-typed expression. It is the
one place where the compiler, the linter and the runtime are all silent at once, which is exactly
why the discipline has to be a rule rather than a preference.

```typescript
declare const payload: unknown;

// Disallowed: nothing verified any of this. The program is now typed as though it had.
const skill = payload as Skill;
const label = (payload as { readonly label: string }).label;

// Correct: the schema performs the check, and the type comes out of the check rather than around
// it.
const parsed = SkillSchema.safeParse(payload);
if (!parsed.success) {
  throw new TypeError(`The skill payload is invalid: ${parsed.error.message}`);
}
const skill = parsed.data;
const label = parsed.data.label;
```

### What Belongs Here

This page explains what an assertion actually does, and from that sets the rest: a value of unknown
shape is typed `unknown` rather than `any`, an assertion is legitimate only in a few narrow
type-level positions, `satisfies` replaces an assertion wherever both compile, and unknown data is
validated by a guard or a schema, at the HTTP boundary as everywhere else.

### What Does Not

Two neighboring subjects have pages of their own:

- **Admitting a value into a finite set and dispatching on it**:
  [Exhaustiveness](./exhaustiveness.md)
- **The signature and totality rules for the guards this page requires**:
  [Type Guards](./type-guards.md)

## `unknown`, Never `any`

`any` disables type checking for the value and for everything derived from it. `unknown` keeps the
value in the type system and forces it to be narrowed before use. They are not two flavors of one
idea: one removes the checker, the other defers to it.

```typescript
// Disallowed: `any` propagates. `crated_at` is a typo for `created_at`, and it compiles anyway.
const data: any = await response.json();
const startDate = new Date(data[0].crated_at);

// Correct: `unknown` permits no operations at all until the value has been narrowed, so the typo
// is impossible to write.
const data: unknown = await response.json();
const parsed = z.array(ItemSchema).safeParse(data);
```

The rule holds for type-guard parameters, caught errors and generic defaults alike:

```typescript
// Correct: the parameter is `unknown`, so the guard body is forced to do the checking.
export const isRecordType = (value: unknown): value is Record<string, unknown> =>
  z.record(z.unknown()).safeParse(value).success;

// Disallowed: the parameter type defeats the point of the guard. The body can read anything off
// `value` without checking it, and callers can pass anything at all.
export const isRecordType = (value: any): value is Record<string, unknown> =>
  typeof value === 'object';
```

`@typescript-eslint/no-explicit-any` reports at `error`, with `ignoreRestArgs` set so a rest
parameter typed `any[]` in an inference position does not trip it. The one legitimate use is **type
inference** over function argument or return types, where no more specific type expresses the
constraint:

```typescript
// Correct: an inference position, where `any[]` only widens what the conditional may match and the
// return type is inferred.
type ReturnTypeOf<T> = T extends (...args: any[]) => infer R ? R : never;

// Disallowed: the return is written `any` rather than inferred, so every caller's result is
// unchecked, and `no-explicit-any` reports it.
type ReturnTypeOf<T> = T extends (...args: any[]) => any ? any : never;
```

Outside of inference, `any` is never written and never disabled.

## What a Type Assertion Actually Does

The only safety net an assertion has is the specificity rule, which rejects an assertion between two
types that do not overlap. That check compares the two _types_; it says nothing about the _value_,
and an assertion from `unknown` to anything at all passes it trivially:

```typescript
const status = 'active' as number;

/* Error: "Conversion of type 'string' to type 'number' may be a mistake because neither type
   sufficiently overlaps with the other. If this was intentional, convert the expression to
   'unknown' first." */
```

### The Double Assertion Is Not a Workaround

`expr as any as T` and `expr as unknown as T` exist solely to defeat that check. Both are
disallowed, apart from the one boundary cast [ESLint](../guardrails/eslint.md) catalogues under
`larder/no-unknown-downcasting`: one library's export presented as another library's type for the
same runtime value, where the two packages' declarations differ and no runtime check could tell them
apart. The error being suppressed is the compiler reporting that the two types have nothing to do
with each other, which is information rather than an obstacle.

```typescript
// Disallowed: the two-step assertion defeats an overlap check that was telling the truth.
const larder = data as unknown as Item[];

// Disallowed: this lies about a value that is genuinely absent, so every dereference is unchecked.
const resolveDataSource = (): DataSource =>
  typeof window === 'undefined' ? initialize() : (undefined as unknown as DataSource);

// Correct: the value really may be absent, so the type says so and the caller handles it.
const resolveDataSource = (): DataSource | null =>
  typeof window === 'undefined' ? initialize() : null;
```

An assertion to `unknown`, and an assertion applied to the result of another assertion, are reported
by `larder/no-unknown-downcasting` in production code and by
`larder/no-unknown-downcasting-in-specs` in specs. The two rules match the same syntax and carry
separate ids so that a workspace with a backlog of specs grandfathers the second and leaves
production code at `error`.

When a double assertion looks necessary, the actual problem is one of three things, each with a real
fix: the value has not been validated (validate it), the declared type is wrong (fix the type), or
the value is optional and the type refuses to say so (add `| null`).

### Non-Null Assertions Are the Same Mistake

`value!` is a type assertion in miniature and is equally disallowed, and for this form the linter
does report it: `@typescript-eslint/no-non-null-assertion` belongs to typescript-eslint's `strict`
preset, which no configuration in this repository loads, but the shared config sets it explicitly at
`error`, so the assertion fails lint rather than waiting on review.

```typescript
declare const record: Item | undefined;

// Disallowed: it advertises that the author considered the absence case and dismissed it.
return record!.id;

// Correct: the check exists, and it throws with a message when it fails.
assertDefined(record);
return record.id;
```

### A Type Argument the Callee Never Checks Is the Same Mistake

A generic whose return type is its type parameter, and whose implementation never checks the value
against it, turns the caller's type argument into an assertion written without `as`. Nest's
`ctx.getType<T>()`, `switchToHttp().getRequest<T>()` and
`GqlExecutionContext.create(ctx).getContext<T>()` all work this way: each returns whatever the
runtime holds, typed as whatever the caller named. The claim is the same one an `as` makes, and it
is harder to see, because there is no `as` for a reviewer to stop on and no lint rule reports it.

The requirement is the same as for any assertion. Call the generic without the type argument,
annotate the result with the widest type the value can really have, and narrow it with a guard or a
schema.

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

A type argument the compiler infers asserts nothing, and neither does one the callee verifies
against a schema it is given.

## Where an Assertion Is Legitimate

An assertion is legitimate when **the compiler cannot verify the claim but a reader can**, and it
carries a comment saying why the claim is sound, in the `-- ` form every escape carries
([Escape Hatches](../guardrails/escape-hatches.md)). The comment is the last resort rather than the
first reach: where the coercion can move into a named function, the explanation becomes a doc on
that declaration and no inline comment is written
([Extraction](../style/commenting/jsdoc/extraction/index.md) shows `parseUnitlessSize` in that
form). Justifying a coercion inline is the one case extraction cannot always reach, and the examples
in this section are the inline form for that case.

One assertion needs no comment, because the expression it sits in discharges it. The guard-argument
cast, `PipelineStages.includes(value as PipelineStage)`, is unsound for exactly the duration of the
argument and verified the moment `includes` answers; [Type Guards](./type-guards.md) fixes its
placement, and the `enumGuard` factory keeps even that cast inside one helper.

Every legitimate case is a **type-level** limitation. None is about runtime data:

```typescript
// Disallowed: a comment does not make an unvalidated coercion sound. The claim is about runtime
// data, which is a claim only a runtime check can make.
/* The larder API always returns this shape. */
return data as Item[];
```

### Generic Returns the Compiler Cannot Prove

Inside a generic function the type parameter is unresolved, so a concrete value the body produces
cannot be proven to satisfy it: the parameter could be instantiated with any subtype of its
constraint.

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
  /* Safe type coercion -- reaching this return means `strict` was passed as `false`, which resolves
     the conditional return type to `null | number`. `O` is still unresolved here, so the checker
     cannot make that connection on its own. */
  return null as ParsedUnitlessSize<O>;
};
```

Written as a bare `return null`, the compiler reports
`Type 'null' is not assignable to type 'ParsedUnitlessSize<O>'`, because it must assume `O` could be
`{ strict: true }`. That is the pattern in general: **the branch the compiler cannot pick has
already been picked by a check the compiler did run.**

### Conditional Return Types Correlated With a Parameter

The same limitation appears when narrowing a parameter ought to narrow the return type but does not.
A type guard narrows the value it is applied to, not a conditional type computed over a type
parameter:

```typescript
export function sizeToString<T extends QuantitativeSize | QualitativeSize, U extends SizeUnit>(
  size: T,
  unit?: U,
): SizeToString<T, U> {
  if (isQualitativeSize(size)) {
    /* Safe type coercion -- the guard has established that `T` falls in the branch of
       `SizeToString` that resolves to `T` itself, but the narrowing applies to `size`, not to the
       return type computed over `T`. */
    return size as SizeToString<T, U>;
  }
  /* ... */
}
```

Before reaching for the assertion, check whether an **overload set** expresses the correlation
instead. Overloads are preferred when the argument shapes are a small enumerable set; a conditional
return type with an internal assertion is for when the set is open.

### Type Inference Boundaries

A function or class body does not see the types inferred at the call site, so members computed from
a generic shape are opaque inside the body even though they are exact outside it:

```typescript
class VoiceClient<P extends ProcessorConfig> {
  /* Safe type coercion -- `P` is unresolved inside the class body, so the stored processor cannot
     be related to the response data type computed from it, even though they are the same type at
     every call site. */
  private get okProcessor(): OkResponseProcessor<ProcessedResponseData<P>> | undefined {
    return this.config.processors.okResponseProcessor as
      | OkResponseProcessor<ProcessedResponseData<P>>
      | undefined;
  }
}
```

An `error as Error` cast at the same kind of boundary (where every member of a computed error union
extends `Error`, but the members are conditional types the compiler cannot resolve there) is the
same case. Both assertions restate something the surrounding declaration already guarantees, and
neither describes a runtime value.

### An Assertion Crosses the Smallest Distance It Can

A legitimate assertion is still a claim nothing checks, so the amount it claims matters. Where one
of the cases above applies, assert from the closest type the compiler can still verify, never from a
wide one. Bind the value to an intermediate with a concrete type (the branch of the conditional the
body has already established, with no type parameter in it) and assert from that binding to the
generic form. The compiler checks everything up to the intermediate, so the assertion is left
claiming only the one step it cannot prove.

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

The measure is how much of the target the source type already guarantees. `` `/${string}` `` to
`` `/${string}-${string}` `` asserts one separator; `string` to the same target asserts the leading
slash as well, and `unknown` asserts that the value is a string at all. An assertion from a wide
type and one from a near type look identical at the `as`, and differ in how much a later edit to the
expression can break without the compiler noticing: in the first form everything, in the second only
the relation to the type parameter.

### `as const` Is a Const Assertion, Not a Type Assertion

`as const` shares the keyword and nothing else. It asserts nothing about a value; it instructs the
compiler to infer the narrowest type the literal supports and mark it `readonly`. It can never be
wrong, and it is always fine.

```typescript
// Correct: `PipelineStages` is inferred as a `readonly` tuple of the four stages rather than
// `string[]`, which is what makes the derived union exact.
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'] as const;

export type PipelineStage = (typeof PipelineStages)[number];

// Disallowed: without the const assertion, `PipelineStages` is inferred as `string[]`, so
// `PipelineStage` is `string` and admits every string at all.
export const PipelineStages = ['bootstrap', 'sample', 'merge', 'train'];

export type PipelineStage = (typeof PipelineStages)[number];
```

## Prefer `satisfies` Wherever It Can Do the Job

`satisfies` validates an expression against a type **without** widening it and without asserting
anything. Where `as` says "treat this as `T`", `satisfies` says "check that this is a `T`, and leave
its type alone". Whenever both would compile, `satisfies` is required.

```typescript
type FilterValue = string | string[];

// Disallowed: the assertion widens every value, so nothing downstream knows `search` is a string —
// and the object was never really checked, only compared for overlap.
const Filters = { search: 'react', skills: ['typescript'] } as Record<string, FilterValue>;

// Correct: every value is verified and inference is untouched, so `Filters.search` is still
// `string` and `Filters.skills` is still `string[]`.
const Filters = { search: 'react', skills: ['typescript'] } satisfies Record<string, FilterValue>;
```

An assertion on an object literal also suppresses the excess-property check, so a misspelled key
compiles; `satisfies` reports it. The three forms are distinct, and the choice is not stylistic:

| Form                                     | What it does                                         |
| ---------------------------------------- | ---------------------------------------------------- |
| `const x: T = value`                     | Checks, and widens `x` to `T`.                       |
| `const x = value satisfies T`            | Checks, and leaves `x` at its inferred type.         |
| `const x = value as T` **(last resort)** | Checks nothing beyond overlap; forces `x` to be `T`. |

`as const satisfies T` combines both halves and is the standard form for a lookup table whose
literal values matter.

## Validating Unknown Data

The second requirement, a real runtime check, has two acceptable implementations, and the choice is
about the size of the shape, not preference.

**A hand-written guard** is proportionate when the shape has one or two properties and the check
reads as one expression:

```typescript
const isSuccessBody = (body: unknown): body is { readonly data: unknown } =>
  typeof body === 'object' && body !== null && 'data' in body;
```

**A Zod schema** is required for anything larger: nested shapes, many fields, or any trust boundary
(the network, the file system, the database, a form submission, a URL). `zod` is a catalog
dependency, and a workspace crossing a trust boundary that has not declared it should add it rather
than hand-roll the checks, because a hand-rolled check over a large shape is never total in
practice:

```typescript
// Disallowed: one of twelve fields is checked, and only for presence rather than for type. The
// predicate promises the whole shape anyway, and nothing will ever report that it does not hold.
const isJsonSkill = (value: unknown): value is JsonSkill =>
  typeof value === 'object' && value !== null && 'label' in value;
```

### The Coercion Is the Signal

A guard that cannot typecheck without an assertion has already answered the size question. Reaching
for `as Record<string, unknown>` so an `unknown` can be destructured is the hand-written form
fighting the compiler to do what a schema does natively, and at that point the field count has
stopped deciding anything: the shape wants a schema whether it carries three properties or twelve.

What makes this a reliable signal is that it is mechanical rather than a matter of taste. The
compiler refuses the destructure because the value genuinely has no known shape; the assertion is
what the author reached for to make the refusal go away, and it works by withdrawing the very check
that was doing its job. A reviewer does not have to weigh whether the shape felt complicated enough:
the `as` is already there, in the diff, saying so.

A schema also checks what a hand-rolled predicate routinely skips. `typeof promptId === 'string'`
establishes a type and stops: the empty string satisfies it, and so does a negative millisecond
offset satisfy `typeof startMs === 'number'`. Neither describes a value the system can act on, and
neither costs anything to state in a schema.

```typescript
// Disallowed: the assertion exists only so the destructure compiles, and every field is then
// checked for type but never for value.
const isSubjectSpeechDetectedEvent = (value: unknown): value is SubjectSpeechDetectedEvent => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { kind, promptId, startMs } = value as Record<string, unknown>;
  return (
    kind === 'subjectSpeechDetected' && typeof promptId === 'string' && typeof startMs === 'number'
  );
};

// Correct: no coercion, and the constraints the predicate omitted are part of the declaration.
const SubjectSpeechDetectedEventSchema = z.object({
  kind: z.literal('subjectSpeechDetected'),
  promptId: z.string().nonempty(),
  startMs: z.number().nonnegative().int(),
});

const isSubjectSpeechDetectedEvent = (value: unknown): value is SubjectSpeechDetectedEvent =>
  SubjectSpeechDetectedEventSchema.safeParse(value).success;
```

### `safeParse` Versus `parse`

Use **`safeParse`** whenever the failure is a case the caller handles (a bad request body, an
invalid URL filter, a malformed response). It returns a discriminated result rather than throwing,
so the failure path is written out and type-checked.

Use **`parse`** only where an invalid value is a programming or deployment error with no sensible
way to continue: a fixture that ships with the repository, or configuration read at boot. `parse`
inside a request handler is disallowed: it converts a client's bad input into an unhandled exception
and a 500.

Never discard the failure. `safeParse(value).success` as a bare boolean is correct inside a type
guard, where the boolean _is_ the answer; anywhere else, `parsed.error` carries the field-level
detail the user or the log needs.

### Derive the Type From the Schema

The schema is the single source of truth for the shape. The TypeScript type is derived from it with
`z.infer`, never declared alongside it: two declarations that must be kept in step have nothing that
notices when they diverge.

```typescript
// Correct: one declaration. Adding a field to the schema adds it to the type, and every consumer
// updates with it.
export const ItemSchema = z.object({
  slug: z.string(),
  displayName: z.string(),
  bio: z.string().nullable(),
});

export type Item = z.infer<typeof ItemSchema>;

// Disallowed: the type is declared beside the schema, so a field added to one is missing from the
// other, and nothing reports the difference.
export const ItemSchema = z.object({
  slug: z.string(),
  displayName: z.string(),
  bio: z.string().nullable(),
});

export interface Item {
  readonly slug: string;
  readonly displayName: string;
  readonly bio: null | string;
}
```

Deriving the type from the schema is the same principle as "declare the members, derive the union"
in [Type Guards](./type-guards.md): the runtime artifact is the definition, and every type expressed
about it is computed from it. Where a function's input is a schema-backed shape, type the parameter
from the schema too.

## Where the Validation and Parsing Live

<!-- Rule-sync: 2a108d6a4cc0 code-quality/typescript/type-coercion/schema-owned-validation -->

The sections above settle when a schema is used and how its result is read. They leave open where
the rules about a value live once a schema exists, and the answer decides whether the schema stays
the source of truth for a boundary or becomes one of several. The rule
`.rule-library/code-quality/typescript/type-coercion/schema-owned-validation.md` states the
requirements: the schema is the one place a boundary's value is validated and parsed.

### One Place Means One Place to Read and One to Change

A rule about a boundary's value that sits after the parse (a trim, a `Number` call, an `if` over two
fields) is invisible to anyone reading the schema, so the schema stops describing what the boundary
accepts. It is also invisible to every other consumer of the schema: a second handler that parses
the same body gets the schema's verdict and none of the handler's extra rules, and the two disagree
without anything reporting it. Moving the rule into the schema makes the schema's declaration the
whole contract, and the type `z.infer` derives from it describes the value as it arrives after
parsing, trimmed and coerced, rather than as it arrived on the wire. A `?? default` after the parse
is such a rule only where the boundary's contract defines the default, and then it moves into the
schema's `.default`; a fallback a consumer picks for display is not one, and stays with that
consumer, as the section on what the schema cannot own argues.

### Parsing Happens Once

A value parsed at the boundary is already the type the code uses, so a second parse or a re-check
downstream asserts nothing the type did not already say, and it spreads the boundary's rules into
code that should not know the boundary exists. The same reasoning ends a restated schema: a variant
written out beside the original drifts from it, where `.pick`, `.omit`, `.extend` and `.partial`
carry every rule the original states.

### What the Schema Cannot Own

Two kinds of decision stay outside. A check that needs I/O or state the boundary does not hold (a
record exists, the caller may act on it) cannot be written over the boundary's value alone, so the
service owns it. Presentation is the last consumer's, per
`.rule-library/code-quality/data-transformations.md`, because a schema that substitutes a display
value loses the fact that the boundary supplied none.

```typescript
// Disallowed: the schema's default is a display fallback, so every consumer of the parsed value
// loses the fact that the caller sent no nickname.
const ProfileSchema = z.object({
  nickname: z.string().trim().default('Anonymous'),
});

// Correct: the schema keeps the absence, and the component that renders the profile chooses the
// text.
const ProfileSchema = z.object({
  nickname: z.string().trim().nullable(),
});
```

The fallback is then written where the profile is rendered, as `profile.nickname ?? 'Anonymous'`,
and a consumer that needs to know the caller sent no nickname still can.

## HTTP Responses

### `Response.json()` Returns `Promise<any>`

The DOM library declares `Response.json()` as `json(): Promise<any>` in `lib.dom.d.ts`. Every
`await res.json()` therefore produces an `any` at the exact boundary where the least is known about
the value, and that `any` spreads through everything computed from it. Whether the linter can still
see it depends entirely on the annotation written next to the call.

```typescript
// Disallowed: `user` is an `any` wearing a `User` annotation. Nothing was checked.
const user: User = await res.json();

// Disallowed, and worse: the assertion makes the expression's type `User`, so even the lint rules
// that would have reported the unsafe assignment have nothing left to see. The only signal that
// this value was never validated is now gone.
const user = (await res.json()) as User;
```

### The Required Pattern

Annotate the awaited result `unknown`, then validate. Assigning `any` to `unknown` is explicitly
permitted by `@typescript-eslint/no-unsafe-assignment`, and it is the one place the `any` is allowed
to be absorbed, because `unknown` permits no operations until the value is narrowed.

```typescript
// Correct: the `any` is contained at the boundary, and the `User` comes out of the schema rather
// than out of an annotation.
const body: unknown = await res.json();

const parsed = UserSchema.safeParse(body);
if (!parsed.success) {
  return { error: new SerializationError({ method: 'GET', status: res.status, url }) };
}
return parsed.data;

// Disallowed: the annotation is missing, so `body` is an `any` that every later line may read
// unchecked, and `no-unsafe-assignment` reports the declaration.
const body = await res.json();

const parsed = UserSchema.safeParse(body);
if (!parsed.success) {
  return { error: new SerializationError({ method: 'GET', status: res.status, url }) };
}
return parsed.data;
```

The `const body: unknown = ...` annotation is not optional and not a formality. Without it the
declaration binds an `any`, which `@typescript-eslint/no-unsafe-assignment` reports, and any line
that reads `body` outside the schema escapes the checker. The `safeParse` call alone would not catch
it: its parameter is typed `unknown`, and `@typescript-eslint/no-unsafe-argument` permits an `any`
passed to an `unknown` parameter.

### Check `res.ok` First, and Wrap the Parse

The type system expresses neither of two facts about `fetch`:

- A non-2xx response still resolves. `fetch` only rejects on a network failure, so `res.ok` must be
  checked before the body is read.
- A non-2xx body is an **error payload**, not the success shape. Validating it against the success
  schema is guaranteed to fail and reports the wrong problem.

`Response.json()` also rejects with a `SyntaxError` when the body is not JSON at all, which happens
routinely (a proxy error page, a framework 404, a redirect to a sign-in page). The call goes in a
`try`.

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
```

```typescript
// Disallowed: three separate failures — a 500's error body is parsed as a `User`, a non-JSON body
// throws out of the function uncaught, and the assertion means none of it would be noticed.
const res = await fetch(url);
return (await res.json()) as User;
```

## What the Linter Does and Does Not Catch

The `no-unsafe-*` family stops an `any` that arrived from a third-party declaration
(`Response.json()` being the standard case) from doing anything at all. Each rule closes one exit:
storing the value, passing it, reading from it, calling it, returning it. They are not five opinions
about `any`; they are one perimeter, and disabling any single one reopens the whole chain downstream
of that point.

Every rule in the following table is set at `error` in the shared base config,
`tooling/eslint/src/configs/base/typescript.mjs`, which every workspace spreads. The type-aware
program the `no-unsafe-*` family needs comes from the same config's `projectService: true`, so the
perimeter holds in every workspace:

| Rule                                         | What it catches                                 |
| -------------------------------------------- | ----------------------------------------------- |
| `@typescript-eslint/no-explicit-any`         | The `any` type being written at all.            |
| `@typescript-eslint/no-unsafe-assignment`    | _"Unsafe assignment of an `any` value."_        |
| `@typescript-eslint/no-unsafe-argument`      | An `any` reaching a typed parameter.            |
| `@typescript-eslint/no-unsafe-member-access` | _"Unsafe member access ... on an `any` value."_ |
| `@typescript-eslint/no-unsafe-call`          | An `any` invoked as a function.                 |
| `@typescript-eslint/no-unsafe-return`        | _"Unsafe return of an `any` typed value."_      |
| `@typescript-eslint/no-non-null-assertion`   | `value!`: _"Forbidden non-null assertion."_     |

Note what the table does not contain: there is no lint rule that reports a plain `as`. The linter
sees an assertion as a well-typed expression, so nothing in the toolchain will catch a coercion that
is wrong. That is precisely why the ban on an assertion that skips validation is a rule and not a
preference.

## Applying the Convention

The rule governs new code and deliberate restructures. Parts of this repository predate it and must
not be swept as a side effect of unrelated work. When a boundary, a guard, a schema or an assertion
is already being added, moved or rewritten, bring it into conformance as part of that change.

## Further Reading

Five external pages carry the language and linter behavior this page relies on:

- TypeScript's handbook on
  [type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions),
  including the specificity rule and the double-assertion workaround this repository disallows
- The TypeScript 3.0 release notes on the
  [`unknown` top type](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-0.html#new-unknown-top-type)
- The TypeScript 4.9 release notes on
  [the `satisfies` operator](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#the-satisfies-operator)
- The handbook on
  [working with constrained values](https://www.typescriptlang.org/docs/handbook/2/functions.html#working-with-constrained-values),
  which explains why a generic body cannot produce a value of its own type parameter
- typescript-eslint on [`no-explicit-any`](https://typescript-eslint.io/rules/no-explicit-any/)
