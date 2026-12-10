<!-- Generated from .rule-library/code-quality/react/slot-props.md by `yarn rules:build` — edit the library file, never this one. Rule body: b5f58be1494e -->

# Slot Props

Where a component takes a slot's content as a node or a string, usually typography, and styles it
through a separate part component, it wraps whatever node the prop receives in that part. The
examples use an invented `Notice`, which takes `title: ReactNode` and styles it with a `NoticeTitle`
part:

This rule reaches only a prop that already has such a part. A `ReactNode` prop the component renders
as it is never needs a part component to wrap it.

- **The component wraps the node whatever it is: a string, a number, an element, a fragment or an array.**
- **A node that renders nothing renders nothing: the component draws no empty part for `null`, `false`, an empty string or an empty fragment.**
- **A node that already is the part is left as it is, so the component never wraps a caller's `<NoticeTitle>` twice.**
- **`slotNode` and `slotAnyNode` from `@ui/base/lib` make the decision.**
- **A component that always renders phrasing content marks itself with `markPhrasingContent` from `@ui/base/lib`, so `slotNode` wraps it.**
- **Where a consumer leaves a part unstyled, fix the component, and never work around it at the call site.**

Full rule: .rule-library/code-quality/react/slot-props.md
