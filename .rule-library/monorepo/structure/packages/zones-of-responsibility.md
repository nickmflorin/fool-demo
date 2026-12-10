---
description:
  'A package encodes only what it can decide from inside its own box; a value the consumer must
  match belongs to the consumer'
paths:
  - 'packages/**/*.<typescript>'
  - 'tooling/**/*.<typescript>'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  anticipates: ['ui/**/*.<typescript>']
  design-units: ['prose', 'code-block', 'table']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.boundaries']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/monorepo/structure/packages/zones-of-responsibility.md -->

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

- **Ask one question before putting a constant in a package: whether the consumer must know the same
  value.**
- **If the consumer must know the value, the value is the consumer's and the package receives it.**
- **If the package can decide the value from what it was handed, the value is its own.**

The two answers can sit one line apart. A navigation rail in a shared UI package steps its padding
up as it is given more room, and hides itself below a viewport width so a drawer can take its place:

```tsx
// Correct: a container query reads the width the rail was given, so the thresholds are the rail's.
'px-1 @min-[240px]/rail:px-1.5 @min-[280px]/rail:px-2';

// Disallowed in a package: a viewport query reads the window. The application decides its
// layout at that width (its gutters, its content measure) and names the same number everywhere
// it does, so the rail's copy is one more that none of the others can see.
'hidden min-[960px]:block';
```

The line is not "no numbers in a package": `240` and `280` encode what the rail knows about its own
interior, and `960` encodes what the application knows about its window.

- **The own-box test is applied while writing, because no type error, test or lint rule catches a
  value duplicated across a package boundary.**

## The Recurring Shapes

Each of these is a consumer decision that reads as though it could be shared:

| The value                                    | Belongs to the consumer because                      |
| -------------------------------------------- | ---------------------------------------------------- |
| Viewport widths and breakpoints              | The window is the application's layout               |
| Page ids, route shapes and path builders     | The router is the application's                      |
| Product wording, labels and empty-state copy | The dictionary and its locales are the application's |
| Gutter, measure and spacing scales           | They are set against the app's own type and chrome   |
| Which surfaces a control appears on          | The app composes the surfaces                        |
| A limit the app also promises to its users   | The promise is the app's to make and to keep         |

- **Viewport widths and breakpoints belong to the consumer, because the window is the application's
  layout.**
- **Page ids, route shapes and path builders belong to the consumer, because the router is the
  application's.**
- **Product wording, labels and empty-state copy belong to the consumer, because the dictionary and
  its locales are the application's.**
- **Gutter, measure and spacing scales belong to the consumer, because they are set against the
  app's own type and chrome.**
- **Which surfaces a control appears on belongs to the consumer, because the app composes the
  surfaces.**
- **A limit the app also promises to its users belongs to the consumer, because the promise is the
  app's to make and to keep.**
- **A package may still name the slot (a prop, a `className`, an option, a token the consumer
  supplies a value for).** What it may not do is answer.

## The Fix Removes a Prop Rather Than Adding One

- **Never keep the concept in the package and add a prop for the consumer to pass the value through:
  the vocabulary (the breakpoint enum, the code resolving it into classes) stays inside the
  package.**
- **The decision arrives through the surface the component already has, which for visibility at a
  width is `className`, because placement is the caller's.**

```tsx
// Disallowed: the shared rail still knows what a breakpoint is and still resolves one into classes.
<NavigationRail railBreakpoint={RailBreakpoint.Wide} />;

// Correct: the consumer supplies the classes; the rail keeps only the merge, and the enum leaves
// the package along with the prop.
<NavigationRail className={RailVisibilityClasses[RailBreakpoint.Wide].rail} />;
```

`docs/wiki/practices/code-quality/react/class-name.md` governs how the component merges what it is
handed.

## Move the Guarantee, Never Drop It

A value resolved in a package usually guarantees that two related values cannot disagree.

- **Moving the decision relocates the guarantee to the package that now owns the value, as one
  record holding the related halves adjacently.**

```typescript
// Correct: both halves of each breakpoint in one entry, so the rail and the trigger cannot drift.
export const RailVisibilityClasses: Record<RailBreakpoint, RailVisibility> = {
  [RailBreakpoint.Narrow]: { rail: 'hidden min-[640px]:block', trigger: 'min-[640px]:hidden' },
  [RailBreakpoint.Wide]: { rail: 'hidden min-[960px]:block', trigger: 'min-[960px]:hidden' },
};

// Disallowed: two independently written strings, with nothing to stop one naming 960 and the other
// 961. Preventing that was the guarantee the shared value was buying, discarded on the way out of
// it.
<NavigationRail className='hidden min-[960px]:block' />;
<RailTrigger className='min-[961px]:hidden' />;
```

- **"The consumer might get it wrong" is a reason to keep the guarantee, never a reason to keep the
  value in the package.**
