<!-- Generated from .rule-library/monorepo/structure/packages/zones-of-responsibility.md by `yarn rules:build` — edit the library file, never this one. Rule body: 0983671c1325 -->

# Zones of Responsibility

A package (reusable, UI or tooling) encodes only what it can decide from inside its own box. A value
the consumer around it also has to know is the consumer's decision, and the package receives it as
input rather than declaring it.

A package sees the props, arguments and width it was handed, and nothing about the window, routes or
copy of the application importing it.
`docs/wiki/practices/monorepo/dependencies/dependency-direction.md` governs which way an edge in the
workspace graph may point. This rule governs what may travel along an edge that already exists, and
nothing enforces it.

Which workspace a whole module belongs in is a prior question, and each workspace answers it for
itself in the `## Boundary` section of its page under `docs/wiki/reference/workspaces/`, which
`docs/wiki/practices/monorepo/adding-a-workspace.md` defines. Read the candidate's boundary before
creating a module in it.

## The Own-Box Test
- **Ask one question before putting a constant in a package: whether the consumer must know the same value.**
- **If the consumer must know the value, the value is the consumer's and the package receives it.**
- **If the package can decide the value from what it was handed, the value is its own.**
- **The own-box test is applied while writing, because no type error, test or lint rule catches a value duplicated across a package boundary.**

## The Recurring Shapes
- **Viewport widths and breakpoints belong to the consumer, because the window is the application's layout.**
- **Page ids, route shapes and path builders belong to the consumer, because the router is the application's.**
- **Product wording, labels and empty-state copy belong to the consumer, because the dictionary and its locales are the application's.**
- **Gutter, measure and spacing scales belong to the consumer, because they are set against the app's own type and chrome.**
- **Which surfaces a control appears on belongs to the consumer, because the app composes the surfaces.**
- **A limit the app also promises to its users belongs to the consumer, because the promise is the app's to make and to keep.**
- **A package may still name the slot (a prop, a `className`, an option, a token the consumer supplies a value for).**

## The Fix Removes a Prop Rather Than Adding One
- **Never keep the concept in the package and add a prop for the consumer to pass the value through: the vocabulary (the breakpoint enum, the code resolving it into classes) stays inside the package.**
- **The decision arrives through the surface the component already has, which for visibility at a width is `className`, because placement is the caller's.**

## Move the Guarantee, Never Drop It
- **Moving the decision relocates the guarantee to the package that now owns the value, as one record holding the related halves adjacently.**
- **"The consumer might get it wrong" is a reason to keep the guarantee, never a reason to keep the value in the package.**

Full rule: .rule-library/monorepo/structure/packages/zones-of-responsibility.md
