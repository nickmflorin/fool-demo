<!-- Generated from .rule-library/monorepo/structure/apps/frontend/internal-paths.md by `yarn rules:build` — edit the library file, never this one. Rule body: 88ba50a03173 -->

# Internal Paths

A frontend that declares a page registry (a `Pages` built by `configurePages` from
`@ui/base/site/pages`) writes every path to one of its own pages through that registry. A path to a
page the application serves is never a hardcoded string.

## Which Frontends It Binds
- **A frontend is bound once it calls `configurePages`.**
- **A routed frontend that does not call `configurePages` has no registry to build a path from, so this rule does not bind it: a hardcoded path there is not a violation, and a change there does not build a registry to satisfy this rule.**

## Build the Path From the Page
- **Build every internal path from the page's own declaration with `Pages.constructPath`, never a hardcoded string.**
- **In JSX, link to a page through the application's `PageLink`, which resolves its destination from the page and the parameters its path declares.**
- **The rule reaches every place an internal path is written: a redirect, a `navigate` call, a `to`, an `href` or a form's `action`, and a path builder in a `paths.ts` module.**
- **Anything added to the path, such as a search string or a hash, stays outside the call: the caller appends it to what `constructPath` returns.**
- **The locale segment is the one exception, and goes through `constructPath`'s `prefix` option.**
- **A page with no entry gets one in the registry, never a literal at the call site.**
- **A path with no page behind it (a static asset, another origin) is outside this rule.**
- **A spec may assert the literal a path resolves to, since that literal is the value under test.**

## Localize Through the `prefix` Option
- **A localized page path passes the locale as `constructPath`'s `prefix` option, which prepends the segment it is given unless it is the default locale's, which routing serves unprefixed, so every localized path passes its locale.**
- **Code never wraps what `constructPath` returns in `getLocalizedUrl` or `localizePathname`.**

## A Page's `path` Is a Pattern, Never a Destination
- **A destination is always built with `constructPath`, and a page with no placeholders takes an empty object.**
- **A page's `path` is read only where the pattern itself is wanted: a matcher, a route declaration, a spec asserting what a page declares.**

Full rule: .rule-library/monorepo/structure/apps/frontend/internal-paths.md
