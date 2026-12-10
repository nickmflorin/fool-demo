<!-- Rule-sync: 4e72775894c8 -->

# URL-Resolvable State

State the first render depends on is resolvable before that render happens, from the URL or a
cookie, never from component memory.

## Content

Under server-side rendering (SSR) there are two renders of every page: the one the server produces
from the request, and the one the browser produces after hydration. A value the server cannot see is
a value the first render cannot use, so the server renders one thing and the browser corrects it a
moment later. That correction is visible, it moves layout, and it happens on every navigation.

Component memory (`useState`, a ref, a context provider mounted in the tree) is a value the server
cannot see. The request carries no trace of it, so the server cannot filter by it, the SSR pass
cannot render it, a reload discards it, and a link cannot carry it to anyone else.

The set that belongs in the URL is not a judgement call made case by case. Filters, search terms,
sort field and direction, pagination, tabs, view modes and date ranges are all view identity: two
readers looking at the same URL are looking at the same screen, and that is the property the URL
exists to provide.

### What Belongs Here

This page sets where the inputs to the first render live, how tabs are addressed, who owns a
filter's value, what the screen does while content refetches, where a cross-session preference is
stored, and what web storage may hold. The rule does not reach a test file: a `*.test.*` or
`*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **How a loader reads the params and the cookie, and how an input writes a param**:
  [Search Param Writes](../../code-quality/react-router/search-param-writes.md)
- **What the screen shows when nothing has arrived yet**:
  [Stable Region Containers](./layout-stability/stable-region-containers.md)
- **How code reads, guards, keys and fills web storage**:
  [Web Storage Access](../../code-quality/web-storage-access.md)

## The First Render's Inputs Live in the URL

A filtered view is produced by the request, not by the browser after the fact. Where the filter sits
in the URL, the server receives it with the request and renders the filtered list in the first
response, and the address names that view for anyone it is sent to:

```text
Correct: /orders?status=open, so the first response is already the filtered list, and the address
carries the filter to anyone who opens it.
Disallowed: /orders, with the status filter held in component state, so the server renders every
order, the filter applies only after hydration, and the filtered view has no address.
```

## Tabs Are Routes

A nested route segment is the first choice. Each tab then has its own loader, its own error
boundary, its own bundle and its own address, and switching tabs fetches only what that tab needs. A
item detail page built this way addresses its engagement tab as `/larder/:slug/engagement`, a
segment with a loader of its own rather than a panel behind a state variable.

A search param is the second choice, for tabs that genuinely share one loader and one dataset and
differ only in presentation.

Local component state is admissible only for a switch nobody would ever link to, such as a preview
toggle inside an editor or a legend expanded and collapsed, and using it is a deliberate decision,
not the default that got reached for first.

```text
Correct: /larder/:slug/engagement, a segment with its own loader and boundary.
Correct: /articles?view=archived, one loader, one dataset, two presentations.
Disallowed: /larder/:slug, with the engagement panel behind a tab index in component state, so a
deep link to the engagement tab lands on the default panel.
```

## Filter State Has No Page-Level Owner

Each input owns its own value and writes it to the URL. The alternative, a page-level object holding
every filter and handing setters down, is the god component in miniature: it re-renders the whole
page on every keystroke, it makes each filter's value a prop threaded through every intermediate
component, and it puts the source of truth somewhere the server cannot read.

## Dim, Do Not Flash

While content refetches for a new URL, the content already on screen stays mounted, as
[Refetch Continuity](./layout-stability/refetch-continuity.md) requires, and dims. Replacing it with
a placeholder would flash the region empty on every filter change, though the reader is looking at a
view one step away from the one coming. The dim says the content is about to change without taking
it away, and it applies only to a refetch of the current view: a navigation to a different page has
nothing on screen worth preserving.

## Cross-Session Preferences Go in a Cookie

A preference that outlives the page (theme, cards-versus-table, density) is not view identity: it
should not travel in a shared link, and it should survive a session. A cookie that the server reads
holds it.

`localStorage` fails for the same reason component memory does. The server cannot read it, so the
first paint renders the default and the correct value applies after hydration, which shows as a
flash of the wrong theme on every cold load:

```text
Correct: the theme sits in a cookie, so the first response already renders the chosen theme.
Disallowed: the theme sits in localStorage, so the first paint renders the default and corrects
itself after hydration.
```

The cookie is deliberately not `HttpOnly`: the client writes it when the toggle is clicked, and the
server reads it on the next request. A preference cookie carries no authority, so nothing is lost by
making it readable, and making it readable is what removes the round trip a write would otherwise
need.

## Web Storage Holds Only What the First Render Ignores

`localStorage` and `sessionStorage` are not banned; they are confined. A preference stays out of
them because the server cannot read them, and that argument does not reach state the server render
never shows: a prompt the reader dismissed, the page of an article they were reading, a hint that
appears only after they interact. Those values can live in the browser alone, and they are kept out
of the URL because nobody would want them in a shared link.

How the code that touches storage is written (read after hydration, an accessor that cannot throw, a
versioned key, and a value that holds only the fields the browser reads back) is
[Web Storage Access](../../code-quality/web-storage-access.md).
