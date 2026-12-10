<!-- Generated from .rule-library/code-quality/date-time.md by `yarn rules:build` — edit the library file, never this one. Rule body: 56de2c94eff4 -->

# Dates and Times

Luxon is the date and time library, catalogued in `.yarnrc.yml` as `luxon: ^3.7.2` with
`'@types/luxon': ^3.7.4` and referenced as `catalog:` by `api` and `kitchen`. It is the only one
installed, and adding a second is a dependency decision argued under
`docs/wiki/practices/code-quality/dependency-decisions.md`, never a preference.

Never do date arithmetic on a `Date`:

`Date` stays only where a boundary hands one over or demands one, such as a TypeORM column or a
browser API. Convert at that boundary and work in `DateTime` everywhere inside it.

## Fix the Zone at the Boundary
- **The zone is stated, never inherited from the process.**
- **Validity is narrowed into the type, so an invalid date cannot reach anything formatted from it.**

## A Server-Rendered Date Uses the Loader's Zone and Locale
- **A date a server-rendered component formats takes its zone and its locale from the loader, which resolves both from the request.**
- **Never format in the runtime's default zone or locale during render: `toLocaleString()` with no locale, or a `DateTime` parsed without both a `zone` and a `locale`.**
- **A value that differs by construction, such as elapsed time read from the clock, renders in two passes: the first renders what the server rendered, and a flag that turns true after hydration swaps in the browser's value.**
- **`suppressHydrationWarning` is the last resort, on the one element whose own text differs, and serves only text where the server's value is acceptable.**

## Construct From ISO, Not From Components
- **Build a `DateTime` by parsing an ISO string, not from the component form.**
- **The component form is right where the components are the input, such as a date assembled from separate form fields.**

## Serializing a `DateTime`
- **Serialize with `.toISO()` at the surface that leaves the process, never with a hand-built string.**

## Controlling the Clock in Tests
- **In tests, control the clock and the zone through `Settings.now` and `Settings.defaultZone` rather than freezing timers, and restore both afterward.**

Full rule: .rule-library/code-quality/date-time.md
