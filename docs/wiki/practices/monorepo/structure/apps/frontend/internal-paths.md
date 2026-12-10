<!-- Rule-sync: 88ba50a03173 -->

# Internal Paths

This page argues that a frontend with a page registry writes every path to one of its own pages
through `Pages.constructPath`, and that a routed frontend without a registry is outside the rule.

## Content

A page registry is the one declaration of the pages an application serves: `configurePages` from
`@ui/base/site/pages` takes an identifier, a path and a matcher for each page, validates them at
startup, and returns the `Pages` object the application's navigation rail, trails (the breadcrumb
lines above a page's title) and links are built from.

### What Belongs Here

This page sets how a frontend writes a path to one of its own pages, and which frontends are held to
it.

### What Does Not

Two neighboring subjects have pages of their own:

| Not this                                         | It goes here instead                                                       |
| ------------------------------------------------ | -------------------------------------------------------------------------- |
| Where the registry module lives in the sources   | [Frontend Source Layout](./layout.md)                                      |
| A named frontend's own migration onto a registry | That workspace's page under [workspaces/](../../../../workspaces/index.md) |

## A Hardcoded Path Is a Second Declaration

A path written as a string at a call site states the page's path a second time, and nothing compares
that statement with the registry. Rename the room route and every `` `/rooms/${roomName}` `` in the
application keeps compiling, keeps passing its specs, and sends a subscriber to a 404, while the
registry (the one place the rename was made) is correct. That is
[One Declaration Per Fact](../../../../code-quality/single-source-of-truth.md) applied to routes.

```typescript
// Correct: the path is derived from the page's own declaration, and the compiler checks its
// parameters against the path that page declares.
import { Pages } from '~/config/pages/config';

const to = Pages.constructPath('room', { roomName: session.roomName });

// Disallowed: a second statement of the room's path, which nothing compares with the registry.
const to = `/rooms/${session.roomName}`;
```

`constructPath` also checks what a string cannot. Its parameters are typed from the path the page
declares, so a missing `roomName`, or a `key` passed to a page whose path names `roomName`, is a
compile error at the call site rather than a URL with `undefined` in it.

In JSX the application's `PageLink`, built by `createPageLink(Pages)`, is the same derivation in the
form of a component:

```tsx
// Correct: the link resolves its destination from the page and the parameters its path declares.
<PageLink page='item' params={{ key: item.key }}>
  {item.name}
</PageLink>

// Disallowed: the item's path spelled out at the call site.
<Link to={`/larder/${item.key}`}>{item.name}</Link>
```

## A Page's `path` Is a Pattern, Never a Destination

`Pages.get(id).path` returns the path a page declares, placeholders and all. For a page with no
placeholders that string happens to equal the URL, which is what makes reading it as one tempting
and what makes the habit dangerous: the day the page gains a placeholder, every call site that read
`.path` as a destination keeps compiling and starts sending the reader to a literal `/:key`.

```typescript
// Correct: the parameters are checked against the path, so a placeholder added later is a compile
// error here rather than a broken link.
const to = Pages.constructPath('larder', {});

// Disallowed: the declared pattern read as a URL, which nothing checks for placeholders.
const to = Pages.get('larder').path;

// Correct: the pattern read as a pattern, to match a pathname against it.
const isItemPath = matchPath(Pages.get('item').path, pathname) !== null;
```

`constructPath` costs one empty object for a static page, and in return the compiler holds every
destination to the page's declaration from then on. The pattern still has its uses (a matcher, a
route declaration, a spec asserting what a page declares), and those are the only places `.path` is
read.

## Where an Internal Path Is Written

Every place an internal path is written is a place a second declaration can hide: a redirect, a
`navigate` call, a `to`, an `href` or a form's `action`, and a path builder in a `paths.ts` module.
What is added to a path stays outside the call, because it is not part of the page's declaration: a
search string or a hash is appended to what `constructPath` returns. The locale segment is the one
exception, and goes through the `prefix` option, as
[Localize Through the `prefix` Option](#localize-through-the-prefix-option) argues.

A page with no entry gets one in the registry rather than a literal at the call site, since a
literal is exactly the declaration the registry exists to replace. A resource route answering a
fetcher has a concrete path a visitor can arrive at, so it is a page with an entry like any other. A
path with no page behind it (a static asset, another origin) is outside the rule, because the
registry does not describe it. A spec may assert the literal a path resolves to: there the literal
is the value under test, and checking it against a hand-written expectation is what the spec is for.

## Localize Through the `prefix` Option

A localized page path passes the locale as `constructPath`'s `prefix` option, which prepends the
segment it is given unless it is the default locale's, which routing serves unprefixed, so every
localized path passes its locale, rather than wrapping what `constructPath` returns in
`getLocalizedUrl` or `localizePathname`. The registry already builds the path, so a second helper
rewriting its result is a second place the path's shape is decided, and the two can disagree about a
segment neither one alone would get wrong.

```typescript
// Correct: the registry builds the localized path in one call.
const to = Pages.constructPath('invoice', { invoiceId }, { prefix: locale });

// Disallowed: a second helper localizes a path the registry already built.
const to = getLocalizedUrl(Pages.constructPath('invoice', { invoiceId }), locale);
```

## A Frontend Without a Registry Is Outside the Rule

The rule binds a frontend once it calls `configurePages`, and the set is read from the code rather
than listed, so it cannot go stale:

```bash
git grep -l "configurePages(" -- '*.ts' ':!*.test.*'
```

A routed frontend that does not call it has nothing to derive a path from, so asking it to use
`constructPath` would ask it to build a registry as a side effect of whatever change touched a link.
The rule therefore does not bind it, and a hardcoded path there is not a violation. Every such path
is one more copy of a route that no single declaration owns, and a frontend that declares a registry
of the pages it serves is bound like any other.

## Applying the Convention

This page's rule governs new code and code already being edited. A hardcoded path in a frontend the
rule binds moves to the registry when a change already edits it, never as a sweep: a sweep rewrites
links across the application for no change in behavior.
