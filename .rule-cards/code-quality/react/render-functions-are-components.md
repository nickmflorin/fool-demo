<!-- Generated from .rule-library/code-quality/react/render-functions-are-components.md by `yarn rules:build` — edit the library file, never this one. Rule body: 992b0c9aca11 -->

# Render Functions Are Components

Whatever produces JSX is a component that takes props and is rendered as an element, or it is JSX
written in a component's own return. A function that returns a React node is never written and
called for its result, whether or not it takes arguments.

## A Function Returning a Node Becomes a Component
- **Never write a function that returns a React node and then call it as a function**, whether or not it takes arguments, as in `contentOf(children, errors)`, `renderRow(item)`, `messageOf(error)` or `renderHeader()` where the result is JSX.
- **The ban holds wherever the function is declared**: at module scope, in another module, or inside a component's body, with or without `useCallback`.
- **The replacement is a component with a props interface, rendered as an element**: the function's arguments, and every value it closed over, become named props, and the call becomes `<Row item={item} />`.
- **A node the replacement needs from its caller arrives as a prop**, `children` or a `ReactNode`-typed prop, never as a positional argument.
- **A helper declared in a component's body that takes no arguments and closes over the component's props is the same defect**, as `const renderHeader = () => (...)` called as `renderHeader()`.
- **The component that replaces such a function is declared at module scope, never inside the body it was lifted from**, which `docs/wiki/practices/code-quality/react/re-renders/nested-component-declarations.md` requires of every component.

## A Choice of Rendering by a Finite Set Is a Record of Components
- **Choosing a rendering by a member of a finite set is a record whose values are components, keyed by the set**, typed as `Record<Set, FC<Props>>`.
- **The chosen component is read from the record into a PascalCase binding and rendered as an element**, as `const Details = ShippingDetails[method]` followed by `<Details {...props} />`.
- **Never write a function that switches on the member and returns a node**, whether it is called as a function or passed as a value.

## What the Rule Does Not Reach
- **A function that returns a value that is not a node stays a function**: a string, a number, a boolean, a class list or an id.
- **A callback written inline in JSX that the element's own API takes stays a callback**: the callback of `Array.prototype.map` in a component's return, and a render prop a library defines, such as the `render` of react-hook-form's `Controller` or the render function of React Router's `Await`.
- **A component itself is not reached**: a component returns a node, and React calls it.
- **A spec file is not reached.**

## Applying the Convention
- **An existing render function converts in a change that already edits it, never in a sweep**, per `docs/wiki/practices/workflow/change-scope.md`.
- **No lint rule catches the form**, so it is applied while the code is written.

Full rule: .rule-library/code-quality/react/render-functions-are-components.md
