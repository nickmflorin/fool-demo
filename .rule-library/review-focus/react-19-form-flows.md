---
description: 'Hand-rolled submission state, and which React 19 or React Router replacement is right'
paths:
  - '**/*.tsx'
select: {}
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['correctness.react']
    severity:
      - when: ['**/*.tsx']
        min: 'nit'
        max: 'fix'
    grounded-in: ['docs/wiki/practices/code-quality/react/composition.md']
---

# Form Flows: Hand-Rolled Submission State, and Which Replacement Is Right

The signal is a component tracking its own submission by hand:
`const [isSubmitting, setIsSubmitting]` around an `await`, a `try`/`finally` resetting it, an
`isSuccess` flag beside it. Which replacement is right depends on whether the mutation goes through
a route. Recommending `useActionState` for a routed mutation takes a form off the router's
revalidation, which is worse than the flag it replaced.

## Which Replacement

| The case                                                                  | The replacement                                                                                                                                                                                                              |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A mutation that goes through a route action                               | The router's own tools. `useFetcher` exposes `fetcher.state` and revalidates the route's loaders, so the component needs no completion callback and no refetch prop. Reach here first: nearly every mutation here is routed. |
| A local action with no route behind it                                    | `useActionState`, which owns the pending flag, the returned state and the error in one value (the parallel-primitives problem `state-modeling.md` describes).                                                                |
| A submit button that needs the pending state of a form it does not render | `useFormStatus`. It reads the **ancestor** form, so the component calling it must be rendered _inside_ the `<form>`; called beside the form it renders, it returns nothing and looks like a working implementation.          |
| An update that should paint before the server answers                     | `useOptimistic`, only where the failure path visibly reverts. An optimistic update with no rollback is worse than none.                                                                                                      |

## What This Is Not a License For

A legacy pattern consistent with the surrounding file is a nit, not a defect, per `code-review.md`.

- **A working form is not a finding because a newer API exists.** The finding is the hand-rolled
  state, and only where replacing it is a contained change.
- **Do not propose a migration that spans files nobody touched.** Rewriting one form to
  `useActionState` while its four siblings keep the old shape trades a consistent seam for an
  inconsistent one.
- **Check the installed majors before citing either.** `.yarnrc.yml` pins React and React Router;
  read the pinned authority, never training data.

## Already Ruled, Not Repeated Here

`docs/wiki/practices/code-quality/react/composition.md` settles the React 19 forms, and a finding on
them carries that rule's authority. This area covers only the form-flow question, which no rule
decides.
