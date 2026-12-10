---
description:
  'State the first render depends on is resolvable before render, from the URL or a cookie, never
  component memory: tabs are routes, filters have no page-level owner, a refetch dims rather than
  flashes, and web storage holds only what the first render ignores'
paths:
  - '**/*.tsx'
  - '**/routes/**/*.<typescript-non-jsx>'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.state', 'ux.feedback']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/design/url-state.md -->

# URL-Resolvable State

Everything the first render depends on is resolvable **before** that render, from the URL or a
cookie, never from component memory. How a route reads its search params and writes them is
`docs/wiki/practices/code-quality/react-router/search-param-writes.md`.

## The First Render's Inputs Live in the URL

- **Filters, search terms, sort field and direction, pagination, tabs, view modes and date ranges
  all live in the URL.**

```text
Correct: /orders?status=open, so the first response is already the filtered list, and the address
carries the filter to anyone who opens it.
Disallowed: /orders, with the status filter held in component state, so the server renders every
order, the filter applies only after hydration, and the filtered view has no address.
```

## Tabs Are Routes

- **Use a nested route segment first: each tab gets its own loader, boundary and address.**
- **Use a search param second, when the tabs genuinely share one loader.**
- **Use local component state only for a cosmetic switch nobody would link to, and only
  deliberately.**

```text
Correct: /larder/:slug/engagement, a segment with its own loader.
Disallowed: a tab index in component state, so a deep link lands on the wrong panel.
```

## Filter State Has No Page-Level Owner

- **Never lift filter values into a page-level state object that hands callbacks down.** Each input
  owns its own value and writes it to the URL.

## Dim, Do Not Flash

- **While content refetches, the content already on screen stays mounted and dims** (a refetch never
  replaces it, per `docs/wiki/practices/ui/design/layout-stability/refetch-continuity.md`).

## Cross-Session Preferences Go in a Cookie

- **A preference that outlives the page (theme, cards-versus-table, density) goes in a cookie the
  server reads, never in `localStorage`, which the server cannot read.**
- **The cookie is not `HttpOnly`: the client writes it, and the server reads it on every request.**

```text
Correct: the theme sits in a cookie, so the first response already renders the chosen theme.
Disallowed: the theme sits in localStorage, so the first paint renders the default and corrects
itself after hydration.
```

## Web Storage Holds Only What the First Render Ignores

- **`localStorage` and `sessionStorage` hold state the server render never shows, such as a
  dismissed prompt or a reading position restored after hydration.**
- **Anything the first paint shows goes in the URL or a cookie, per the sections above.**
- **How code reads, wraps, keys and fills web storage is set in
  `docs/wiki/practices/code-quality/web-storage-access.md`.**
