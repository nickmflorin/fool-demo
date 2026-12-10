<!-- Rule-sync: 56de2c94eff4 -->

# Dates and Times

<!-- illustrative-names: @larder/lib -->

This page argues for the one library every date and time goes through, and for the two habits, named
units and an explicit zone, that keep the arithmetic correct.

## Content

Date arithmetic written against the built-in `Date` is wrong in ways that testing rarely catches.
`getTime() + days * 86_400_000` is right until a daylight-saving boundary falls inside the window,
and right about months never. The failures are seasonal and jurisdictional, so a suite that passes
in August on a UTC runner says nothing about the same code in March on a laptop set to
`America/New_York`.

The remedy is not care but a library that models calendars rather than milliseconds. This repository
has one.

### What Belongs Here

This page sets which library to use, how to convert at boundaries, how zones are fixed, how a
server-rendered date matches the browser's, and how the clock is controlled in tests.

### What Does Not

Two neighboring subjects fall outside this page:

- **Persistence concerns**: column types, and how a timezone is stored in Postgres
- **When a dependency is worth adding**: [Dependency Decisions](./dependency-decisions.md)

## Luxon, and Nothing Else

Luxon is catalogued in `.yarnrc.yml`, with `@types/luxon` alongside it, and both `api` and `kitchen`
reference it as `catalog:`. It is also the only date library installed: no `date-fns`, `moment` or
`dayjs` appears in any manifest in the repository.

Keep Luxon the only date library. A second one means two representations of an instant, conversions
between them at every seam, and a coin flip about which one a given helper accepts. Adding one is a
dependency decision to argue explicitly, not a preference to exercise.

## Never Do Arithmetic on a `Date`

Arithmetic on a `Date` is arithmetic on milliseconds, so its offsets read as magic numbers and it
ignores the calendar. The same grace deadline, computed both ways:

```typescript
// Disallowed: the offset is a magic number and the arithmetic ignores the calendar.
const graceDeadline = (periodEnd: Date, graceDays: number): Date =>
  new Date(periodEnd.getTime() + graceDays * 24 * 60 * 60 * 1000);

// Correct: the unit is named and Luxon does the calendar arithmetic.
const graceDeadline = (periodEnd: DateTime, graceDays: number): DateTime =>
  periodEnd.plus(Duration.fromObject({ days: graceDays }));
```

`Date` survives only where a boundary hands one over or demands one, such as a TypeORM column, a
browser API or a third-party client. Convert at that boundary and work in `DateTime` on the inside.

## Fix the Zone Where the Value Enters

Adding days to an instant is zone-dependent arithmetic, so the zone has to be a decision rather than
an inheritance from whatever the process happens to run in. A module that reads stored instants pins
one zone constant and parses every stored instant through it:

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

Two things `parsePeriodEnd` does are the convention rather than local taste. The zone is explicit,
so a grace window computed on a developer's machine matches the one computed in production. And
validity is narrowed into the type: Luxon reports `isValid` as a plain boolean on the instance, so
checking it narrows the property rather than the value. `isValidDateTime`, published as
`@larder/lib/datetimes`, carries that fact into the type as `DateTime<true>`, which is what keeps
Luxon's invalid-date placeholder out of anything formatted downstream. Reuse the guard rather than
testing `.isValid` inline.

### A Server-Rendered Date Uses the Loader's Zone and Locale

A server-rendered page formats every date twice: once on the server, to produce the HTML, and once
in the browser, to hydrate it. A date formatted in the runtime's default zone and locale comes out
differently each time, because the server's defaults belong to the container it runs in and the
browser's belong to the reader. React compares the two renders, reports the mismatch, and the reader
may watch the date change under them.

The remedy of stating the zone applies here one step earlier. The zone is a decision, and so is the
locale, so the loader resolves both from the request (the zone from a cookie the browser writes, the
locale from the request's language) and the component formats with them. Both renders then read the
same inputs and produce the same text:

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

// Correct: both renders format the instant in the zone and locale the loader resolved.
const InvoiceDetail: FC<Route.ComponentProps> = ({ loaderData: { invoice, locale, timeZone } }) => {
  const issued = DateTime.fromISO(invoice.issuedAt, { locale, zone: timeZone });
  return <time dateTime={invoice.issuedAt}>{issued.toLocaleString(DateTime.DATE_MED)}</time>;
};
```

`suppressHydrationWarning` looks like a shorter fix and is not one. It silences the report for one
element's own text and attributes, one level deep, and React does not patch the text it silences:
the server's string stays on screen. On the invoice date that means the date in the container's
zone, shown to every reader, with the report that would have caught it switched off:

```tsx
// Disallowed: the mismatch is silenced rather than fixed, and the server's zone stays on screen.
const InvoiceDetail: FC<Route.ComponentProps> = ({ loaderData: { invoice } }) => {
  const issued = DateTime.fromISO(invoice.issuedAt);
  return (
    <time dateTime={invoice.issuedAt} suppressHydrationWarning>
      {issued.toLocaleString(DateTime.DATE_MED)}
    </time>
  );
};

// Correct: the zone and locale come from the loader, so there is no mismatch to silence.
const InvoiceDetail: FC<Route.ComponentProps> = ({ loaderData: { invoice, locale, timeZone } }) => {
  const issued = DateTime.fromISO(invoice.issuedAt, { locale, zone: timeZone });
  return <time dateTime={invoice.issuedAt}>{issued.toLocaleString(DateTime.DATE_MED)}</time>;
};
```

Some values cannot match, because they are read from the clock: the time elapsed since a session
started is a different number on the server and in the browser, whatever the zone. Those render in
two passes. The first pass renders what the server rendered, so hydration matches, and the second
renders the browser's value once hydration is done:

```tsx
interface SessionElapsedProps {
  readonly startedAt: string;
}

// Disallowed: the server and the browser read the clock at different moments, so the first render
// in the browser disagrees with the HTML it hydrates.
const SessionElapsed: FC<SessionElapsedProps> = ({ startedAt }) => (
  <span>{DateTime.fromISO(startedAt).toRelative()}</span>
);

// Correct: `useIsHydrated` is false through hydration and true after it, so the first render
// matches the server's empty span and the elapsed time appears once the page has hydrated.
const SessionElapsed: FC<SessionElapsedProps> = ({ startedAt }) => {
  const isHydrated = useIsHydrated();
  return <span>{isHydrated ? DateTime.fromISO(startedAt).toRelative() : null}</span>;
};
```

`suppressHydrationWarning` remains the last resort, for text whose server value is acceptable to
leave on screen until something re-renders it, and it goes on the one element whose text differs.

## Construct From ISO, Not From Components

Two constructors look interchangeable and are not. `DateTime.fromISO(raw)` parses a string;
`DateTime.utc(year, month, day)` assembles an instant from parts. The difference that matters is in
the type each returns.

Luxon carries validity in the type parameter, so a `DateTime` is either `DateTime<true>`,
`DateTime<false>` or `DateTime<boolean>`, and the last means "not yet established". The component
form returns `DateTime<boolean>`, because nothing checked that month 13 or day 32 describes a real
date, and that unresolved doubt is contagious: `.toISO()` on it is `string | null`, so every caller
downstream inherits a null check for a value that is almost certainly fine.

```typescript
// Correct: parse, narrow once at construction, and everything downstream has a `DateTime<true>`.
const periodStart = DateTime.fromISO(raw, { zone: BillingZone });
if (!isValidDateTime(periodStart)) {
  throw new TypeError(`Expected an ISO instant for the period start, received '${raw}'.`);
}

// Disallowed: `DateTime<boolean>`, so the doubt propagates to every formatter and comparison.
const periodStart = DateTime.utc(year, month, day);
```

The component form is not banned. It is the right constructor when the components genuinely are the
input, such as a date assembled from three separate form fields. What is disallowed is carrying the
resulting `DateTime<boolean>` any distance: narrow it through the same guard immediately, so
validity is resolved where the value is built rather than re-litigated at each use.

## Serializing a `DateTime`

Serialize with `.toISO()` at the surface that leaves the process, such as a projection a response
returns, never with a hand-assembled string. Because the value was parsed in a fixed zone, the ISO
string carries a `Z` offset rather than the server's.

## Controlling the Clock in Tests

In tests, control the clock and the zone through Luxon rather than through timer mocking, capturing
the previous values first and restoring them afterward:

```typescript
describe('the grace window', () => {
  const previousNow = Settings.now;
  const previousZone = Settings.defaultZone;

  beforeEach(() => {
    Settings.now = () => DateTime.utc(2026, 3, 13, 16, 30).toMillis();
    Settings.defaultZone = 'America/New_York';
  });

  afterEach(() => {
    Settings.now = previousNow;
    Settings.defaultZone = previousZone;
  });
});
```

Setting `defaultZone` to a daylight-saving jurisdiction is the cheapest test there is for
zone-dependent arithmetic, and it is the one that catches a millisecond offset such as
`getTime() + days * 86_400_000`.
