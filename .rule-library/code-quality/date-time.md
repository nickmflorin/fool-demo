---
description:
  'Luxon is the date and time library; never hand-roll Date arithmetic, and fix the zone explicitly'
paths:
  - '**/*.<typescript>'
select:
  acts: ['fence', 'design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.data', 'architecture.dependencies']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/date-time.md -->

# Dates and Times

<!-- illustrative-names: @larder/lib -->

<!-- illustrative-paths: packages/library/src/datetimes/is-valid-date-time.ts -->

Luxon is the date and time library, catalogued in `.yarnrc.yml` as `luxon: ^3.7.2` with
`'@types/luxon': ^3.7.4` and referenced as `catalog:` by `api` and `kitchen`. It is the only one
installed, and adding a second is a dependency decision argued under
`docs/wiki/practices/code-quality/dependency-decisions.md`, never a preference.

Never do date arithmetic on a `Date`:

```typescript
// Disallowed: the offset is a magic number and the arithmetic ignores the calendar.
const deadline = new Date(periodEnd.getTime() + graceDays * 24 * 60 * 60 * 1000);

// Correct: the unit is named and Luxon does the calendar arithmetic.
const deadline = periodEnd.plus(Duration.fromObject({ days: graceDays }));
```

`Date` stays only where a boundary hands one over or demands one, such as a TypeORM column or a
browser API. Convert at that boundary and work in `DateTime` everywhere inside it.

## Fix the Zone at the Boundary

- **The zone is stated, never inherited from the process.** A module reading stored instants pins
  one zone constant and parses every stored instant through it.
- **Validity is narrowed into the type, so an invalid date cannot reach anything formatted from
  it.** `isValidDateTime`, published as `@larder/lib/datetimes` from
  `packages/library/src/datetimes/is-valid-date-time.ts`, carries `isValid` into the type as
  `DateTime<true>`; reuse it rather than testing `.isValid` inline.

```typescript
const BillingZone = 'utc';

// Correct: the zone is pinned and validity is narrowed into the return type.
export const parsePeriodEnd = (expiresAt: Date | null): DateTime<true> | null => {
  if (expiresAt === null) {
    return null;
  }
  const periodEnd = DateTime.fromJSDate(expiresAt, { zone: BillingZone });
  return isValidDateTime(periodEnd) ? periodEnd : null;
};

// Disallowed: the zone is whatever the process runs in, and validity is not narrowed.
export const parsePeriodEnd = (expiresAt: Date | null): DateTime | null =>
  expiresAt === null ? null : DateTime.fromJSDate(expiresAt);
```

## A Server-Rendered Date Uses the Loader's Zone and Locale

- **A date a server-rendered component formats takes its zone and its locale from the loader, which
  resolves both from the request.**
- **Never format in the runtime's default zone or locale during render: `toLocaleString()` with no
  locale, or a `DateTime` parsed without both a `zone` and a `locale`.**
- **A value that differs by construction, such as elapsed time read from the clock, renders in two
  passes: the first renders what the server rendered, and a flag that turns true after hydration
  swaps in the browser's value.**
- **`suppressHydrationWarning` is the last resort, on the one element whose own text differs, and
  serves only text where the server's value is acceptable.**

```tsx
// app/routes/invoices.$invoiceId.tsx
export const loader = async ({ params, request }: Route.LoaderArgs) => ({
  invoice: await loadInvoice(request, params.invoiceId),
  locale: parseLocale(request.headers.get('accept-language')),
  timeZone: parseTimeZone(request.headers.get('cookie')),
});

// Disallowed: the server formats in its own zone and locale and the browser in the reader's, so
// the two renders disagree.
const InvoiceDetail: FC<Route.ComponentProps> = ({ loaderData: { invoice } }) => {
  const issued = DateTime.fromISO(invoice.issuedAt);
  return <time dateTime={invoice.issuedAt}>{issued.toLocaleString(DateTime.DATE_MED)}</time>;
};

// Disallowed: the mismatch is silenced rather than fixed, and the server's zone stays on screen.
const InvoiceDetail: FC<Route.ComponentProps> = ({ loaderData: { invoice } }) => {
  const issued = DateTime.fromISO(invoice.issuedAt);
  return (
    <time dateTime={invoice.issuedAt} suppressHydrationWarning>
      {issued.toLocaleString(DateTime.DATE_MED)}
    </time>
  );
};

// Correct: both renders format the instant in the zone and locale the loader resolved.
const InvoiceDetail: FC<Route.ComponentProps> = ({ loaderData: { invoice, locale, timeZone } }) => {
  const issued = DateTime.fromISO(invoice.issuedAt, { locale, zone: timeZone });
  return <time dateTime={invoice.issuedAt}>{issued.toLocaleString(DateTime.DATE_MED)}</time>;
};
```

## Construct From ISO, Not From Components

- **Build a `DateTime` by parsing an ISO string, not from the component form.** The component form,
  `DateTime.utc(year, month, day)`, is typed `DateTime<boolean>`, and that unresolved validity
  propagates downstream until something narrows it.

```typescript
// Correct: parse, then narrow once through the guard, and the result is `DateTime<true>`.
const periodStart = DateTime.fromISO(raw, { zone: BillingZone });
if (!isValidDateTime(periodStart)) {
  throw new TypeError(`Expected an ISO instant for the period start, received '${raw}'.`);
}

// Disallowed: `DateTime<boolean>`, so `.toISO()` is `string | null` and the doubt spreads to every
// caller that formats it.
const periodStart = DateTime.utc(year, month, day);
```

- **The component form is right where the components are the input, such as a date assembled from
  separate form fields.** Narrow it through the same guard immediately.

## Serializing a `DateTime`

- **Serialize with `.toISO()` at the surface that leaves the process, never with a hand-built
  string.**

## Controlling the Clock in Tests

- **In tests, control the clock and the zone through `Settings.now` and `Settings.defaultZone`
  rather than freezing timers, and restore both afterward.**
