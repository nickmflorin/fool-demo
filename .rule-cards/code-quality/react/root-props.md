<!-- Generated from .rule-library/code-quality/react/root-props.md by `yarn rules:build` — edit the library file, never this one. Rule body: de6003f516b7 -->

# Root Props

A component's props interface **extends** the props of whatever it renders at its root:
`ComponentProps<'input'>` for a DOM element, `ComponentProps<typeof Child>` for a component.
Extending is the default. Restating props by hand is permitted only with a stated reason.

- **In React 19, `ref` is an ordinary prop, so `ComponentProps<'button'>` already includes it and `ComponentPropsWithRef` and `forwardRef` add nothing.**
- **The surface being exposed decides whether the interface extends or narrows, never convenience.**
- **Extend where every prop of the root stays reachable.**
- **Use `Pick` or `Omit` where the narrowing is deliberate**: `extends Omit<ComponentProps<'p'>, 'children'>` where the component composes its own children, `extends Pick<ComponentProps<typeof Button>, 'variant'>` where exactly one prop is exposed.
- **An extended interface obliges the body to rest-spread onto the root in the funneling order**: the spread first, the component's own and derived props after it.

## Stating the Reason
- **Write no reason where the component has no single root, because it returns a fragment or several siblings.**
- **Where the root is deliberately private, state the reason in JSDoc on the interface.**
- **Never restate props without a reason.**

Full rule: .rule-library/code-quality/react/root-props.md
