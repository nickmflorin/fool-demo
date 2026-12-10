<!-- Generated from .rule-library/code-quality/react/performance/bundle-splitting.md by `yarn rules:build` — edit the library file, never this one. Rule body: 1cb52362ae59 -->

# Bundle Splitting

This rule owns which module a chunk may ride in. The mechanics belong to
`docs/wiki/practices/code-quality/react/performance/lazy-loaded-components.md` (`lazy()` behind a
`<Suspense>` fallback) and
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md` (the barrel-import
ban).

## Anything Invisible at First Paint Loads Lazily
- **Dialogs, drawers, collapsed panels and non-default tabs are not on screen, so their code is not in the first chunk, and a chart or an editor inside one is the costliest case.**
- **A library reached only from a handler is imported inside the handler.**

## A Trigger and Its Floating Panel Are Separate Files
- **The button ships with the page; the dialog, popover or drawer it opens is deferred.**
- **A trigger that imports its panel at module scope defeats the split, because the panel is then in the trigger's chunk however it is rendered.**

## A Deferred Panel Is Preloaded on Intent
- **A trigger whose panel is behind `lazy()` starts the panel's import on intent: `onFocus`, and `onPointerEnter` or `onPointerDown`, on the trigger itself.**
- **The `lazy()` factory and the preload share one module-scope promise, so the chunk is requested once whichever runs first.**
- **The promise is cleared on rejection, so a later preload asks again.**
- **The preload discards its own rejection.**
- **Write no `typeof window` guard.**
- **Never preload in an effect or at module scope.**

## Do Not Split the Small or the Visible
- **A chunk must be worth its own round trip.**
- **Never split a component that renders on first paint, or one smaller than the request that fetches it.**

Full rule: .rule-library/code-quality/react/performance/bundle-splitting.md
