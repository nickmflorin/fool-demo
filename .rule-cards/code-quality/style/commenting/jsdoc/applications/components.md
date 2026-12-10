<!-- Generated from .rule-library/code-quality/style/commenting/jsdoc/applications/components.md by `yarn rules:build` — edit the library file, never this one. Rule body: acceab9ff9a4 -->

# Components (code = `components`, path = `components`)

The thresholds (`name-gap`, `public-surface`, `why-bound`, `none`), the why radius (`repository`),
reach, the vantages and the why sources are defined in the
`code-quality/style/commenting/jsdoc/content` rule under "Thresholds, Reach and Vantage"; the
argument and the registry of every leaf are
`docs/wiki/practices/code-quality/style/commenting/jsdoc/applications/index.md`.

This leaf covers a React component: any function that returns JSX or is typed as one, however it is
declared and however widely it is exported. Its props are a record type at
`record-types|component-props`, and its body is markup that extraction
(`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/index.md`) governs.

- **The what threshold is `why-bound`.**
- **The why radius is `repository`, filtered a second time:**
- **The why is an explanation extracted out of the body, one that would otherwise have sat inline in the markup.**
- **The why then survives the granularity test: a why about one prop goes on that prop, about one value on a constant extracted to hold it, about one element on the component that renders it.**
- **The why is extracted and never summarized: a paragraph on how the pieces fit together is narration.**
- **A why that holds for every wrapper of a vendored dependency, such as how the shadcn CLI refreshes a generated file, is not the component's own: it belongs to the page that documents the wrapping pattern, `docs/wiki/practices/workspaces/ui/base/generated-components.md` for the shadcn layer, and is never repeated in a wrapper's block.**
- **The opening is the agent vantage.**
- **`Renders…` and `A component that` followed by any predicate (`renders…`, `lays out…`, `is responsible for…`) are equally correct, and the object is what the component is for rather than the elements it emits.**
- **A bare caption, or a noun phrase restating the name, is never an opening.**
- **The block takes no tags.**
- **`@param` and `@returns` are disallowed outright.**
- **Never write a block describing what the component renders, which elements it uses, or how it is styled, nor a block documenting the props or the return.**
- **The style is genuinely nonstandard or complex: its intent could not be reconstructed from the classes by a competent reader of the utility vocabulary.**
- **Changing it without the reason would produce a critical defect: a control that cannot be reached, a live recording that cannot be stopped, a form that cannot be submitted, an interaction that fails silently.**
- **A visual regression (a misaligned element, a wrong gap, a panel that resizes, a color that is off) never qualifies.**
- **A why explaining a standard utility applied for its ordinary purpose, or one whose loss would cost a visual defect, is deleted with its block.**
- **A styling decision that clears the bar belongs on the declaration that holds it (`docs/wiki/practices/code-quality/style/commenting/jsdoc/extraction/class-lists.md`).**

## A Why Is Tested for Presence, Then Shaped
- **Test presence sentence by sentence: each sentence is held to "The Why Comes From Outside the Code" and "The Why Carries Only What the Code Cannot Say" in `docs/wiki/practices/code-quality/style/commenting/jsdoc/content.md`, and to this leaf's styling bar.**
- **Shape what survives: one surviving why is one sentence.**
- **A block whose sentences all fail the presence pass goes entirely, opener included, because `why-bound` never lets the what stand alone.**

Full rule: .rule-library/code-quality/style/commenting/jsdoc/applications/components.md
