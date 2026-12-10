---
description:
  'A boundary value is validated and parsed in its schema alone, once, where it enters, and code
  past the schema trusts the parsed type'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['correctness.typing', 'simplicity.economy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/typescript/type-coercion.md -->

# Schema-Owned Validation

**The schema is the one place a boundary's value is validated and parsed.** Whatever decides whether
the value is acceptable, or turns it into the form the code uses, lives in the schema: presence,
type, format, range, cross-field conditions, trimming, case folding, coercion from a string, and a
default the boundary itself defines. Code past the schema receives the parsed type and trusts it.

```typescript
// Disallowed: the schema checks shape only, and the handler finishes the job. Every line after the
// parse is a rule about the boundary's value that the schema does not state.
const SignupBodySchema = z.object({
  email: z.string(),
  quantity: z.string(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
});

const handleSignup = (body: unknown): Signup => {
  const parsed = SignupBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.message);
  }
  const email = parsed.data.email.trim().toLowerCase();
  const quantity = Number(parsed.data.quantity);
  if (parsed.data.endDate < parsed.data.startDate) {
    throw new BadRequestError('The end date precedes the start date');
  }
  return createSignup({ ...parsed.data, email, quantity });
};

// Correct: the schema states every rule, and the handler uses the parsed value as it stands.
const SignupBodySchema = z
  .object({
    email: z.string().trim().toLowerCase().email(),
    quantity: z.coerce.number().int().positive(),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
  })
  .refine(signup => signup.endDate >= signup.startDate, {
    message: 'The end date precedes the start date',
    path: ['endDate'],
  });

const handleSignup = (body: unknown): Signup => {
  const parsed = SignupBodySchema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestError(parsed.error.message);
  }
  return createSignup(parsed.data);
};
```

## Requirements

- **Parse once, where the value enters**: a request body, a form submission, a URL, a file, an
  environment variable or a response from another service. The parsed type travels inward, and a
  value already parsed is never parsed or checked again downstream.
- **Write no check beside the schema.** An `if` that rejects a parsed value, or a `.trim()`,
  `Number(...)` or `toLowerCase()` applied to a field after the parse, is a rule the schema states
  with `.refine`, `.superRefine`, `.trim()`, `z.coerce` or `.transform`, and a line of that kind
  being written next to a `safeParse` moves into the schema. A `?? default` moves into the schema's
  `.default` only where the boundary's contract defines the default, and a display or other consumer
  fallback stays with the last consumer, per `.rule-library/code-quality/data-transformations.md`.
- **Keep one schema per shape.** Two schemas, or a schema and a hand-written guard, never validate
  the same shape in two places. A variant is derived from the one schema with `.pick`, `.omit`,
  `.extend` or `.partial`, never restated.

```typescript
const CustomerSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().nullable(),
});

// Disallowed: the update body restates two of the customer's fields, so a rule changed on one
// schema is missed by the other.
const CustomerUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
});

// Correct: the variant is derived, so it carries the customer's rules by construction.
const CustomerUpdateSchema = CustomerSchema.pick({ name: true, email: true }).partial();
```

## What Stays Out of the Schema

- **A check that needs I/O or state the boundary does not hold stays in the service**, such as
  whether a record exists or whether the caller may act on it.
- **Presentation stays out of the schema** and goes to the last consumer, per
  `.rule-library/code-quality/data-transformations.md`. A schema's `.default` is for a default the
  boundary's contract defines, never for a display fallback.
- **Nothing else stays out.**
