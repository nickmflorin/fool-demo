<!-- Generated from .rule-library/code-quality/react/renderable-node-checks.md by `yarn rules:build` — edit the library file, never this one. Rule body: 91c5335fc104 -->

# Renderable Node Checks

A check that decides whether something renders asks whether it puts anything on the page, never
whether a value is present. What renders nothing, and the elements such a check decides, are
`docs/wiki/practices/ui/design/layout-stability/empty-element-wrappers.md`.

## Deciding Whether a Node Renders
- **Code deciding whether a `ReactNode` renders uses `nodeHasRenderableContent` from `@ui/base/lib`, never a presence check.**
- **An optional `ReactNode` prop is never conditioned on its truthiness, as in `prop ? <div>{prop}</div> : null`.**
- **`nodeHasRenderableContent` is never handed a component's element.**
- **A value typed as a string is tested for a blank, and an array for its length.**

Full rule: .rule-library/code-quality/react/renderable-node-checks.md
