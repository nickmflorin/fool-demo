---
description:
  'An internal path in a frontend with a page registry comes from Pages.constructPath, never a
  hardcoded string; a routed frontend without one is outside the rule'
paths:
  - '<react-router-app>/app/**'
select:
  acts: ['design-document']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.react-router', 'correctness.typing']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/apps/frontend/internal-paths.md -->

# Internal Paths

A frontend that declares a page registry (a `Pages` built by `configurePages` from
`@ui/base/site/pages`) writes every path to one of its own pages through that registry. A path to a
page the application serves is never a hardcoded string.

## Which Frontends It Binds

A frontend is bound once it calls `configurePages`; this command lists the ones that do:

```bash
git grep -l "configurePages(" -- '*.ts' ':!*.test.*'
```

- **A frontend is bound once it calls `configurePages`.**
- **A routed frontend that does not call `configurePages` has no registry to build a path from, so
  this rule does not bind it: a hardcoded path there is not a violation, and a change there does not
  build a registry to satisfy this rule.**

## Build the Path From the Page

```typescript
// Correct: the path is derived from the page's own declaration, and the compiler checks its
// parameters against the path that page declares.
import { Pages } from '~/config/pages/config';

const to = Pages.constructPath('room', { roomName: session.roomName });

// Disallowed: a second statement of the room's path, which nothing compares with the registry.
const to = `/rooms/${session.roomName}`;
```

In JSX, the application's `PageLink` (`createPageLink(Pages)`) is the same derivation as a
component:

```tsx
// Correct: the link resolves its destination from the page and the parameters its path declares.
<PageLink page='item' params={{ key: item.key }}>
  {item.name}
</PageLink>

// Disallowed: the item's path spelled out at the call site.
<Link to={`/larder/${item.key}`}>{item.name}</Link>
```

- **Build every internal path from the page's own declaration with `Pages.constructPath`, never a
  hardcoded string.**
- **In JSX, link to a page through the application's `PageLink`, which resolves its destination from
  the page and the parameters its path declares.**
- **The rule reaches every place an internal path is written: a redirect, a `navigate` call, a `to`,
  an `href` or a form's `action`, and a path builder in a `paths.ts` module.**
- **Anything added to the path, such as a search string or a hash, stays outside the call: the
  caller appends it to what `constructPath` returns.**
- **The locale segment is the one exception, and goes through `constructPath`'s `prefix` option.**
- **A page with no entry gets one in the registry, never a literal at the call site.** A resource
  route answering a fetcher is a page with an entry like any other.
- **A path with no page behind it (a static asset, another origin) is outside this rule.**
- **A spec may assert the literal a path resolves to, since that literal is the value under test.**

## Localize Through the `prefix` Option

- **A localized page path passes the locale as `constructPath`'s `prefix` option, which prepends the
  segment it is given unless it is the default locale's, which routing serves unprefixed, so every
  localized path passes its locale.**
- **Code never wraps what `constructPath` returns in `getLocalizedUrl` or `localizePathname`.**

```typescript
// Correct: the registry builds the localized path in one call.
const to = Pages.constructPath('invoice', { invoiceId }, { prefix: locale });

// Disallowed: a second helper localizes a path the registry already built.
const to = getLocalizedUrl(Pages.constructPath('invoice', { invoiceId }), locale);
```

## A Page's `path` Is a Pattern, Never a Destination

`Pages.get(id).path` is the path the page declares, placeholders included.

- **A destination is always built with `constructPath`, and a page with no placeholders takes an
  empty object.**

```typescript
// Correct: the parameters are checked against the path, so a placeholder added later is a compile
// error here rather than a broken link.
const to = Pages.constructPath('larder', {});

// Disallowed: the declared pattern read as a URL, which nothing checks for placeholders.
const to = Pages.get('larder').path;

// Correct: the pattern read as a pattern, to match a pathname against it.
const isItemPath = matchPath(Pages.get('item').path, pathname) !== null;
```

- **A page's `path` is read only where the pattern itself is wanted: a matcher, a route declaration,
  a spec asserting what a page declares.**
