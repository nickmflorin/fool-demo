<!-- Generated from .rule-library/code-quality/react/prop-funneling.md by `yarn rules:build` — edit the library file, never this one. Rule body: 54a9786adc7a -->

# Prop Funneling

A wrapper component (a domain adapter, a specialization, any component that forwards props to a
child) derives its props interface and its body from the child rather than restating either.

- **Extend `Pick<ChildProps, ...>` for the props exposed untouched, or `Omit<ChildProps, ...>` where the exposed subset is most of the child's surface.**
- **Declare only the wrapper's own additions in the body of the interface.**
- **Destructure only the props the wrapper uses for itself and does not pass on.**
- **A prop the wrapper changes on its way to the child stays in `props`**, as `.rule-library/code-quality/spread-order.md` requires.
- **Everything else stays in `...props` and funnels onto the child as `{...props}`.**
- **Never destructure a pass-through prop merely to re-list it on the child.**
- **A prop the wrapper owns goes after the spread, where it visibly wins; a default the caller may override goes before it.**
- **Order by that intent even when the types make the collision impossible.**
- **A wrapper over a wrapper derives from its immediate child, never from the root.**
- **Use `Omit` when most of the child's props should stay externally controllable, so a new child prop flows through; use `Pick` when only a few named props are exposed, or the child's surface is large enough that listing the handful reads clearer than listing the exclusions.**
- **A value the wrapper reads and the child also needs stays in the rest and is read off `props` at the point of use, never destructured out and re-listed.**

Full rule: .rule-library/code-quality/react/prop-funneling.md
