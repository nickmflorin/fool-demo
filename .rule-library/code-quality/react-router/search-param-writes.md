---
description:
  'A route declares its search params once with nuqs; the loader and its links read that
  declaration, the loader parses the preference cookie, and one client input writes each param with
  the functional setSearchParams form, replaces history per keystroke and resets pagination in the
  same write'
paths:
  - '**/*.tsx'
select:
  acts: ['design-document']
  anticipates: ['**/routes/**/*.<typescript-non-jsx>']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.react-router', 'correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react-router/search-param-writes.md -->

# Search Param Writes

A route's loader reads the search params and the preference cookie from the request, and one client
input writes each param back. Why the first render's inputs live in the URL or a cookie is
`docs/wiki/practices/ui/design/url-state.md`.

## The Loader Reads the Params

- **A route that filters, pages or sorts by search params declares them once, as an object of nuqs
  parsers in `domain/<feature>/search-params.ts`, and its loader reads them with `createLoader` over
  that declaration, never with `url.searchParams.get(...)` or a parser of its own.**
- **A param that is no filter, page or sort state, such as a token or a redirect target, may be read
  from the URL directly.**
- **The loader hands each parsed param to the query, so the first response is already the filtered
  view.**

```tsx
// Disallowed: the server renders the unfiltered list, the filter applies only after hydration, and
// the filtered view has no address anyone can link to.
const [status, setStatus] = useState('all');
const visible = orders.filter(order => status === 'all' || order.status === status);
```

```typescript
// Disallowed: the loader parses the param by hand, so a second parser and a second default sit
// beside the declaration.
const url = new URL(request.url);
const status = url.searchParams.get('status')?.trim() || undefined;
```

```typescript
// domain/<feature>/search-params.ts
export const OrderSearchParams = {
  page: parseAsInteger.withDefault(1),
  status: parseAsString,
};
export const loadOrderSearchParams = createLoader(OrderSearchParams);
export const serializeOrderSearch = createSerializer(OrderSearchParams);

// Correct: the loader reads the one declaration, so the first response is already the filtered view.
const { status } = loadOrderSearchParams(request);
```

## Links Are Built From the Declaration

- **A link that changes a search param, a pager or a filter link, builds its `href` with
  `createSerializer` over the route's declaration, never with a hand-copied `URLSearchParams`.**
- **A param set to `null` is removed from the link.**

```tsx
// Disallowed: the link copies the params by hand, so it can drift from the declaration's defaults.
const next = new URLSearchParams(location.search);
next.set('page', String(page + 1));
<Link to={`?${next}`}>Next</Link>;

// Correct: the serializer keeps the other params and omits a written param equal to its default.
<Link to={serializeOrderSearch(location.search, { page: page + 1 })}>Next</Link>;
```

## The Loader Parses the Preference Cookie

- **Every loader that renders a preference parses the cookie from `request.headers.get('cookie')`.**

```typescript
// app/root.tsx
// Disallowed: the theme is read from storage, so the first paint renders the default and corrects
// itself after hydration.
const theme = localStorage.getItem('theme');

// Correct: the loader parses the cookie, so the first response already carries the theme.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const prefs = parseViewPrefs(request.headers.get('cookie'));
  return { theme: prefs.theme };
};
```

## One Client Leaf Per Input

- **The input is the only client component in the flow.** It owns its local echo and writes the
  param, and the loader reads it back.
- **Write with the functional form, which copies the params as of the last render so a write keeps
  the params the input does not own.**

```tsx
// Correct: the functional form keeps the params the input does not own, and the write resets `page`.
setParams(
  prev => {
    const next = new URLSearchParams(prev);
    next.set('search', trimmed);
    next.delete('page');
    return next;
  },
  { replace: true },
);

// Disallowed: a fresh `URLSearchParams` drops every param the input does not own, and `page` stays
// set on a shorter result.
setParams({ search: trimmed });
```

- **The functional form is not a queue: two writes before the next render both start from that
  render's params, so each param has one owning input, and a handler that changes several params
  writes them in one call.**
- **Use `{ replace: true }` for keystroke-level writes, so the back button is not a per-character
  history.**
- **A write that changes what is listed resets pagination in the same write:
  `next.delete('page')`.**

## Detecting the Refetch a Write Starts

- **Detect a refetch of the current view as a loading navigation to the current pathname**, which
  covers a `<Form method="get">` write and a `setSearchParams` write alike, and dim the content on
  it.

```tsx
const navigation = useNavigation();
const location = useLocation();
const isReloading =
  navigation.state === 'loading' && navigation.location.pathname === location.pathname;

<div className={cn('transition-opacity', { 'opacity-60': isReloading })}>{children}</div>;
```
