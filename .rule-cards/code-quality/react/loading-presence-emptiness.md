<!-- Generated from .rule-library/code-quality/react/loading-presence-emptiness.md by `yarn rules:build` — edit the library file, never this one. Rule body: 557685508ae9 -->

# Loading, Presence and Emptiness

A component renders the data it is handed, and whoever loads that data decides what shows while it
is missing. Whether data has loaded, whether it is present and whether it is empty are three
separate answers, and no layer collapses one into another.

## Components Never Define a Loading State for Data They Are Handed
- **A component never defines a loading state for the data its parent loads.**
- **A state the component's own interaction produces, such as a fetcher submission or an upload in flight, is a lifecycle union the component renders**, per `docs/wiki/practices/code-quality/react/state-modeling.md`.

## Loading, Presence and Emptiness Are Three Questions
- **Loading, presence and emptiness are independent facts and are never collapsed into one `if`/`else` chain.**

## The Data Layer Never Defaults `undefined` to `[]`
- **`?? []` at the data boundary is correct only once the unknown case has been handled.**

Full rule: .rule-library/code-quality/react/loading-presence-emptiness.md
