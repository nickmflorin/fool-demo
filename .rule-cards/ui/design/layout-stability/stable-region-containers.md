<!-- Generated from .rule-library/ui/design/layout-stability/stable-region-containers.md by `yarn rules:build` — edit the library file, never this one. Rule body: b4c00daa6c30 -->

# Stable Region Containers

Nothing that arrives or changes later moves what is already on screen. A region whose content is not
known at first paint, or that swaps one state for another, sits inside a container that holds the
layout steady whatever fills it.

## A Region That Can Shift Sits in a Stable Container
- **A region whose content is unknown at first paint, or swaps between states, sits inside a container that keeps the layout steady whatever fills it.**
- **Whether a region needs that container is a design judgment, not a rule applied to every boundary.**
- **The sizing in an example is illustrative: what is required is the allocation relationship, in which the container owns the space and each state fills it.**
- **Set a width on the container only where nothing above it fixes the width**, as with a dialog, whose width stays constant between steps.
- **Set a height on the frame that is constrained (the dialog, the page region), never on the content**, and have the frame's children fill what remains.
- **A loading or swapping state never includes the container.**
- **Where a container holds content of its own beside the region that changes, such as a heading before it or a static control after it, the boundary or the state selection sits in a sub-container that fills the space that content leaves.**
- **A state larger than its frame scrolls inside the frame, on the element that holds the overflowing content, such as the list.**
- **Every state a component switches by hand (an error message, a loading state, an empty message) slots into the same container as the content.**
- **A boundary suspends only on the fetches its own subtree renders from.**
- **An overlay whose content changes is one frame per flow.**

Full rule: .rule-library/ui/design/layout-stability/stable-region-containers.md
