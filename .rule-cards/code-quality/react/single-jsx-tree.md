<!-- Generated from .rule-library/code-quality/react/single-jsx-tree.md by `yarn rules:build` — edit the library file, never this one. Rule body: 31d76149d617 -->

# One Nested JSX Tree

A component's markup is one tree that reads top to bottom. Where a wrapper applies on one path and
not on another, the choice sits in a component of its own, and the markup is never built into a
variable that two branches render.

- **Never assign JSX to a variable so that more than one branch can render it.**
- **Move a conditional wrapper into a small component that takes `children` and the boolean that decides, and writes the decision as an early-return `if`, never a ternary tree.**
- **Render that component once, with the markup inside it, so the tree stays nested in one dimension.**
- **Look for such a component in the package before writing one**, per `docs/wiki/practices/code-quality/reuse-before-creating.md`, such as `ConditionallyAnimatePresence` in `@ui/base/components/animation`.

## What Is Not This
- **A binding read once is fine**: JSX passed as a prop value or held in a `ReactNode` constant that one path renders is not the form this rule rules out.
- **A `renderX()` helper is its own defect**, per `docs/wiki/practices/code-quality/react/render-functions-are-components.md`.

Full rule: .rule-library/code-quality/react/single-jsx-tree.md
