<!-- Generated from .rule-library/code-quality/react/container-coupling.md by `yarn rules:build` — edit the library file, never this one. Rule body: f28cb5a88fe1 -->

# Container Coupling

Never couple a container or a layout element to a primitive. A component whose point is a button, an
input or a card renders that primitive **at its root**, and the consumer that places it supplies the
`div`, the alignment and the grid cell around it.

A component rooted in a `div` is a composite under `docs/wiki/practices/ui/components/placement.md`,
not a button, and cannot sit in `buttons/`.

## When the Container Is the Component
- **A container becomes a component when the container is the specific thing being built**: an arrangement a caller fills, named for the arrangement and taking its contents as children.
- **Ask what the component would lose if the container were deleted.**
- **A fragment, a `Tooltip`, a context provider and an overlay the component opens render nothing in place and are not containers**; `docs/wiki/practices/ui/components/placement.md` lists them.
- **A primitive already shipped inside a container is unwrapped when a change already edits it**, with the container moved to its call sites.

Full rule: .rule-library/code-quality/react/container-coupling.md
