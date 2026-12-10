<!-- Generated from .rule-library/ui/design/url-state.md by `yarn rules:build` — edit the library file, never this one. Rule body: 4e72775894c8 -->

# URL-Resolvable State

Everything the first render depends on is resolvable **before** that render, from the URL or a
cookie, never from component memory. How a route reads its search params and writes them is
`docs/wiki/practices/code-quality/react-router/search-param-writes.md`.

## The First Render's Inputs Live in the URL
- **Filters, search terms, sort field and direction, pagination, tabs, view modes and date ranges all live in the URL.**

## Tabs Are Routes
- **Use a nested route segment first: each tab gets its own loader, boundary and address.**
- **Use a search param second, when the tabs genuinely share one loader.**
- **Use local component state only for a cosmetic switch nobody would link to, and only deliberately.**

## Filter State Has No Page-Level Owner
- **Never lift filter values into a page-level state object that hands callbacks down.**

## Dim, Do Not Flash
- **While content refetches, the content already on screen stays mounted and dims** (a refetch never replaces it, per `docs/wiki/practices/ui/design/layout-stability/refetch-continuity.md`).

## Cross-Session Preferences Go in a Cookie
- **A preference that outlives the page (theme, cards-versus-table, density) goes in a cookie the server reads, never in `localStorage`, which the server cannot read.**
- **The cookie is not `HttpOnly`: the client writes it, and the server reads it on every request.**

## Web Storage Holds Only What the First Render Ignores
- **`localStorage` and `sessionStorage` hold state the server render never shows, such as a dismissed prompt or a reading position restored after hydration.**
- **Anything the first paint shows goes in the URL or a cookie, per the sections above.**
- **How code reads, wraps, keys and fills web storage is set in `docs/wiki/practices/code-quality/web-storage-access.md`.**

Full rule: .rule-library/ui/design/url-state.md
