<!-- Rule-sync: ff0939f0e8ea -->

# Safety Standards in Tests

This page argues why test code is held to every safety standard that governs source (the type
system, the no-assertions rule, the lint safety families and coverage), with nothing relaxed for
being "only a test".

## Content

The corpus already leans, without stating it, on the principle that tests relax no safety standard:
the exhaustiveness rule closes its contrived-test escape by observing that the escape "needs a type
assertion, which is disallowed", and the ESLint configuration pointedly declines to relax the
unsafe-type family for specs. This page states the principle those rules assume, so it binds
generally rather than only where a rule happens to restate it.

### What Belongs Here

This page sets the standard test code is held to: which source-governing rules apply to specs (all
of the safety ones), which narrowly-scoped adjustments exist and where they live, and why the parity
is load-bearing.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which matchers to assert with**: [Assertion Style](./assertion-style.md)
- **The assertion ban itself and its trust-boundary argument**:
  [Type Coercion](../typescript/type-coercion.md)
- **How spec files divide and sit**: [Spec Structure](./spec-structure.md) and
  [Spec Placement](./spec-placement.md)

## The Principle

Every safety standard that governs source governs specs, unrelaxed: TypeScript at full strictness,
the no-type-assertions rule, the unsafe-type and promise-correctness lint families, the ESLint
disable policy, and the coverage thresholds. Concretely, a spec never contains `as T`, `as any` or
`as unknown as T` (including to build a mock or reach a private member), never contains a TypeScript
suppression comment (`@ts-expect-error`, `@ts-ignore` or `@ts-nocheck`), and never disables a safety
lint rule.

Simulating an environment is not forcing an input. A spec that removes a global the types assume is
present (`vi.stubGlobal('BroadcastChannel', undefined)`, to exercise the guard that runs when a
browser lacks the API) changes the world the unit runs in, not the value handed to it; the unit
still receives only what a type-correct caller can pass. A type-level expectation in a spec is
written with Vitest's `expectTypeOf`, since [Escape Hatches](../guardrails/escape-hatches.md) bans
the suppression comment outright.

The argument is not tidiness. A test is a claim about behavior, and the type system is part of the
behavior being claimed: what the compiler lets callers pass **is** the unit's contract, and a cast
manufactures a caller that cannot exist. Two failure modes follow from relaxing:

- **The test asserts a fiction.** A value built with `as unknown as T` is not a `T`; the spec
  exercises the unit against an input no type-correct caller can produce, and the passing result
  certifies nothing about production behavior. A test full of unsafe casts silently stops testing
  what it claims to.
- **The suite becomes the leak in every other guarantee.** Coverage pinned at 100, exhaustive
  switches, validated trust boundaries: each is only as strong as the rule that tests cannot
  fabricate values to satisfy them. Relax assertions in specs and every one of those guarantees
  acquires a back door that lives in the least-reviewed files in the tree.

## What the Principle Already Underwrites

The clearest dependent is the exhaustiveness gate. A `never`-guarded `switch` leaves an uncovered
branch in workspaces that pin coverage at 100, and the classic escape (a test passing an
out-of-union value to reach the guard) is closed precisely because building that value takes a type
assertion ([Exhaustiveness](../typescript/exhaustiveness.md)). The guard is paid for with an
attributed `/* istanbul ignore next -- ... */` or a threshold miss instead:

```typescript
// Disallowed: 'archived' is not an ItemStatus; the assertion exists only to defeat the union.
expect(() => statusLabel('archived' as ItemStatus)).toThrow();

// Correct: the spec covers every member of the union, and the guard carries an attributed ignore in
// the source.
expect(statusLabel('active')).toBe('Active');
expect(statusLabel('paused')).toBe('Paused');
```

Remove the parity and the exhaustiveness gate, and any future rule shaped like it, loses its floor.

## Building Test Doubles Without Casts

The common defense of test-file casts is mock construction, and the house answer is that the
substitution belongs at a seam that accepts the stub honestly. In the API, that seam is the Nest
testing module: the provider token map is where a stub replaces the real service, and it takes the
stub without any assertion. A service spec builds every stub it needs through that map:

```typescript
// Disallowed: the double assertion silences the structural mismatch the compiler reported.
const config = { get: vi.fn() } as unknown as ConfigService;
const service = new PersonaService(config);

// Correct: substitute at the DI seam, which accepts the stub without a cast.
const moduleRef = await Test.createTestingModule({
  providers: [PersonaService, { provide: ConfigService, useValue: { get: vi.fn() } }],
}).compile();
const service = moduleRef.get(PersonaService);
```

A private member reached through `as unknown as { privateMethod(): T }` is the same defect one step
further: the cast is standing in for a seam the design does not have, and the fix is to test through
the public surface or extract the private logic into a unit that has one.

## The Adjustments That Do Exist, and Where They Live

Parity does not mean zero test-specific configuration. Three rules are off for test files because
their rationale does not hold there:

- **`@typescript-eslint/consistent-type-imports`**: mock factories type against modules they never
  import as a value
- **`require-await`**: an async test body with no `await` is a normal shape
- **`unbound-method`**: passing an unbound method to a mock is the idiom

Each adjustment lives in the shared ESLint config with its reasoning beside it
(`tooling/eslint/src/configs/base/vitest.mjs`), never in a disable comment, and none of them is a
safety rule.

A legitimate test-context adjustment therefore has one shape: a named rule, a recorded rationale,
configuration rather than a comment, and never a rule from the safety families. Anything else is
source-standard territory.

## The Legacy State

The standing suites predate the rule corpus and carry the pattern this page forbids: `as unknown as`
casts throughout the spec files, concentrated in mock plumbing such as
`as unknown as Mocked<ConfigService>`. The current surface is one search away:

```bash
# Spec files carrying the double cast, with a count per file.
git grep -c 'as unknown as' -- '*.spec.*' '*.test.*'
```

The unsafe-type lint family is already at `error` for test files in the shared config, grandfathered
per workspace like every other backlog.
