<!-- Generated from .rule-library/code-quality/react/enum-props.md by `yarn rules:build` — edit the library file, never this one. Rule body: 764839f84c4e -->

# Enum Props

Type a prop whose values come from a string enum as the enum. The one exception is a component a UI
package exposes, whose prop is typed `` `${Enum}` ``.

- **A component a UI package exposes** takes `` `${Enum}` ``, because its consumers sit in other workspaces.
- **Every other prop takes the enum**: a prop on a component in an application, and a prop on a component a UI package keeps to itself.
- **A prop derived from an exposed component's props** keeps the type it derives, as `Pick` and `ComponentProps` give it.
- **Anything other than a prop takes the enum**: a function's parameter, and a field a consumer reads back and branches on, such as an API contract's.

Full rule: .rule-library/code-quality/react/enum-props.md
