<!-- Rule-sync: d9c56fba56ee -->
<!-- illustrative-paths: domain/<feature>/search-params.ts -->

# Search Param Writes

A route's loader reads the search params and the preference cookie from the request, and one client
input writes each param back to the URL.

## Content

[URL-Resolvable State](../../ui/design/url-state.md) decides that the first render's inputs live in
the URL or a cookie. This page is the React Router half of that decision: a route declares its
params once, the loader and its links read that declaration, and `setSearchParams` is how an input
writes to the URL. Both have a correct form and a form that looks equivalent and is not, so the
mechanics are stated here rather than left to each route.

### What Belongs Here

This page sets where a route declares its search params, how the loader and its links read that
declaration, how a loader reads the preference cookie, which component writes a param and in what
form, and how a route detects the refetch a write starts. The rule does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which state belongs in the URL, a cookie or web storage, and how tabs are addressed**:
  [URL-Resolvable State](../../ui/design/url-state.md)
- **How the loader parallelizes the requests it makes**: [Loader Waterfalls](./loader-waterfalls.md)
- **What the screen shows when nothing has arrived yet**:
  [Loading, Presence and Emptiness](../react/loading-presence-emptiness.md)

## The Loader Reads the Params

The filtered view is produced by the request, not by the browser after the fact. The route declares
its params once, and the loader and the link builder read that declaration:

```typescript
// domain/<feature>/search-params.ts
export const OrderSearchParams = {
  page: parseAsInteger.withDefault(1),
  status: parseAsString,
};
export const loadOrderSearchParams = createLoader(OrderSearchParams);
export const serializeOrderSearch = createSerializer(OrderSearchParams);
```

The pair that follows is one route module, written two ways over one shared fetcher:

```tsx
interface OrderFilters {
  readonly status?: string;
}

/**
 * Fetches the orders matching the filters, which the data source applies in its own query.
 */
const fetchOrders = async (request: Request, filters: OrderFilters): Promise<Order[]> => {
  /* ... */
};

// Disallowed: the loader returns every order and the component filters them, so the server renders
// the unfiltered list, the filter applies only after hydration, and the filtered view has no
// address anyone can link to.
export const loader = async ({ request }: Route.LoaderArgs) => ({
  orders: await fetchOrders(request, {}),
});

const OrderList: FC<Route.ComponentProps> = ({ loaderData }) => {
  const [status, setStatus] = useState('all');
  const visible = loaderData.orders.filter(order => status === 'all' || order.status === status);
  /* ... */
};

// Correct: the loader reads the declared params and hands them to the query, so the first response
// is already the filtered view. A missing status is null, which the query takes as undefined.
export const loader = async ({ request }: Route.LoaderArgs) => {
  const { status } = loadOrderSearchParams(request);
  return { orders: await fetchOrders(request, { status: status ?? undefined }) };
};

const OrderList: FC<Route.ComponentProps> = ({ loaderData }) => {
  /* ... renders loaderData.orders as the loader returned them */
};
```

The filter reaches the data source rather than the rendered array, which is a benefit beyond the
first render: filtering after the fetch means fetching everything, and the page that works at 50
records stops working at 5,000.

### One Declaration Per Route

The loader reads the params from a declaration rather than from `url.searchParams`, because a param
read by hand needs its own parser, its own default and its own bounds, and a second reader of the
same param writes them again. A route that filters, pages or sorts by search params declares them
once, as an object of [nuqs](https://nuqs.dev) parsers in its feature's
`domain/<feature>/search-params.ts`, and derives the loader and the link builder from it, as the
declaration at the top of this section shows. A param that is no filter, page or sort state, such as
a token or a redirect target, may still be read from the URL directly.

A param that needs bounds, such as a page number clamped to the range the data source accepts,
declares them once with `createParser`, so the loader, the links and the data source cannot disagree
on the range. A route that parses a param itself, beside a declaration it could have read, ends up
with two parsers that differ at the edges: a value the declaration clamps, the hand parser passes
through.

## Links Are Built From the Declaration

A pager or filter link changes one param and keeps the rest, which is the job `createSerializer`
does over the same declaration the loader reads:

```tsx
// Disallowed: the link copies the params by hand, so it can drift from the declaration's defaults.
const next = new URLSearchParams(location.search);
next.set('page', String(page + 1));
<Link to={`?${next}`}>Next</Link>;

// Correct: the serializer keeps the other params and omits a written param equal to its default.
<Link to={serializeOrderSearch(location.search, { page: page + 1 })}>Next</Link>;
```

A param set to `null` is removed from the link, and a param equal to its default is omitted, so a
link back to the first page carries no `?page=1`. A link built by hand reproduces neither, so the
same page has two addresses.

## The Loader Parses the Preference Cookie

A cross-session preference lives in a cookie, and the loader is where the server reads it. The
cookie's name and its parser sit in one module, so the client that writes the cookie and every
loader that reads it agree on both:

```typescript
// app/lib/view-prefs.ts
export const ViewPrefsCookie = 'view_prefs';

export const parseViewPrefs = (cookieHeader: null | string): ViewPrefs => {
  /* ... */
};
```

The root loader parses it from the request, so the first render already has the preference, where a
read from storage renders the default and corrects it after hydration:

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

The input is the only client component in the flow. It owns its local echo, the controlled value
that keeps the field responsive while the loader is in flight, and it writes the param. Nothing
above it holds filter state, and nothing below it receives a callback.

The search input's write to the URL takes this shape:

```tsx
const applyParams = (nextTerm: string) => {
  const trimmed = nextTerm.trim();
  setParams(
    prev => {
      const next = new URLSearchParams(prev);
      if (trimmed) {
        next.set('search', trimmed);
      } else {
        next.delete('search');
      }
      next.delete('page');
      return next;
    },
    { replace: true },
  );
};
```

Three details in `applyParams` are load-bearing. The functional form copies the params as of the
last render, so a write keeps the params the input does not own. It is not a queue: two writes
before the next render both start from that render's params, so each param has one owning input, and
a handler that changes several params writes them in one call. `{ replace: true }` keeps a keystroke
out of the history stack, so the back button returns to the previous page rather than the previous
character. And a whitespace-only term is deleted rather than written, so the URL never carries
`?search=%20`.

The object form, `setParams({ search: trimmed })`, replaces the whole query string, so it drops
every param the input does not own and never resets `page`; the functional form is the one that
keeps the rest.

A write that changes what is listed also resets pagination, in the same write, which is what the
`next.delete('page')` in `applyParams` does on every write. Without the reset, a filter applied from
page 4 lands on a page-4 slice of a shorter result and shows nothing.

## Detecting the Refetch a Write Starts

[URL-Resolvable State](../../ui/design/url-state.md) has the content on screen dim while it
refetches. A route tells a refetch of its own view apart with a hook of this shape:

```tsx
const useIsSearchLoading = (): boolean => {
  const location = useLocation();
  const navigation = useNavigation();
  return navigation.state === 'loading' && navigation.location.pathname === location.pathname;
};
```

The hook tests the navigation's state rather than its `formMethod`, because the two kinds of write
differ there: a `<Form method="get">` submission reports `GET`, and a `setSearchParams` call is a
plain navigation with no submission, whose loading state reports no form method at all. A
`formMethod` test would never dim the list for the second kind.

The `pathname` comparison is what distinguishes a refetch of the current view from a navigation
somewhere else: the first dims, the second does not, because there is nothing on screen worth
preserving when the destination is a different page.
