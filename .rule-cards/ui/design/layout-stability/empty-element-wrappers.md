<!-- Generated from .rule-library/ui/design/layout-stability/empty-element-wrappers.md by `yarn rules:build` — edit the library file, never this one. Rule body: b7e747fe10a1 -->

# Empty Element Wrappers

An element with nothing to show is never rendered. Where the content an element exists to hold
renders nothing, the element is left out with it, so no empty box takes a gap, a padding, a border
or a place in the layout.

Five neighboring subjects have rules of their own:

## What Renders Nothing
- **`null`, `undefined`, `true`, `false`, a blank string, an empty array, a fragment whose children all render nothing, and a component that returns `null` each render nothing.**
- **`0` renders its digit, so it is content.**
- **A value may render nothing wherever its type admits one of those**: a `ReactNode`, an optional prop, a string that may be blank, an array that may be empty, a lookup that may miss.

## The Element Follows Its Content
- **An element whose only content may render nothing renders only where that content does.**
- **An element that shows content of its own renders whatever its optional part holds, and leaves out only the part that is empty.**
- **A caller never draws an element of its own around a component that may render nothing.**
- **A list, a grid or a table body with no item renders no container.**
- **Where the element must always appear, as the alert for a failed action must, its content falls back to content that always renders.**
- **An empty element is left out of the tree, never hidden by a class.**

## A Box That Is Its Own Content
- **An element whose box is what the reader sees is not empty**: a divider, a skeleton, an image or a control.
- **A placeholder for a part a region cannot show is not empty**, per `docs/wiki/practices/ui/design/failed-regions.md`.
- **A container that holds a region's swapping states is not empty**, because one state always fills it, per `docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`.

Full rule: .rule-library/ui/design/layout-stability/empty-element-wrappers.md
