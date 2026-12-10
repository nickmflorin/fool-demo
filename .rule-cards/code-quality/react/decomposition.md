<!-- Generated from .rule-library/code-quality/react/decomposition.md by `yarn rules:build` — edit the library file, never this one. Rule body: 42bd05f562a3 -->

# Decomposition

Split UI and hooks by **zones of responsibility**. A zone is one coherent concern: one data source
plus the UI that renders it, one interaction flow plus the state that drives it, one visual region
plus its layout. Each zone gets its own unit (a component, a hook, or a component-and-hook pair) and
the parent's job shrinks to assembly: choosing which zones render, and arranging them. Pieces access
their own data sources and assemble **upwards**; never write a god component that fetches
everything, holds every piece of state and renders every branch.

## Hooks Own Orchestration, Components Own Markup
- **A component that mixes fetch, effect and state orchestration with several render branches is two zones fused.**
- **Extract a `useXyz` hook that owns the lifecycle of what the component's interaction starts (a submission, an upload, a socket) and returns a discriminated state the component merely renders.**
- **Data the route renders is the loader's, and its loading and error states are its boundaries'.**

## One Render Branch, One Component
- **When a component `if`/`return`s structurally different trees (a file picker, a progress bar, an error card, the finished view), give each branch that carries real content its own named component**, and let the parent switch between them.

## Data Access Stays With Its Consumer
- **The unit that renders a piece of data is the unit that obtains it**: its own hook, its own fetcher, its own slice of a loader's return.
- **Never funnel every source through one parent that fetches on behalf of children it otherwise ignores.**
- **Siblings that genuinely share state are the exception**, and the answer there is a provider rather than a fetching parent, per `docs/wiki/practices/code-quality/react/composition.md`.

## Route Components Are Assemblers
- **A route module's default export reads as a table of contents**: guards first, then which panes render.
- **Intent handlers, per-feature effects and per-pane state belong in the pane's own module or hook**, never accreted onto the route body.
- **The page's structure (its frame, splits, panes, columns and scroll regions) is the route's to render**, per `docs/wiki/practices/ui/components/page-structure.md`.

## A Typography Component Owns Its Formatting
- **When text presentation is extracted, the unit that results takes the domain object and formats it internally.**
- **Name the component for the value it renders (`InvoicePriceText`, `CreditCardExpiryText`) and derive its props from the base primitive without `children`**, since the component supplies them.
- **The base primitives (`EmphasisText`, `MutedText`) stay the styling layer these compose over and keep taking `children`.**

## The Signals to Split
- **A new `useEffect` arriving on a component that already has unrelated effects is a signal to split.**
- **A render body with multiple early-`return` branches each carrying real markup is a signal to split.**
- **A test file that has to mock more than one data source to render the component at all is a signal to split.**
- **Orchestration state (refs, busy flags, retry logic) sitting next to markup for several regions is a signal to split.**

Full rule: .rule-library/code-quality/react/decomposition.md
