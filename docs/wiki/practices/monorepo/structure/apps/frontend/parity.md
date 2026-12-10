<!-- Rule-sync: 52c9e6117cd4 -->

# Frontend Parity

This page argues why frontends that render the same subject name it, nest it and file it the same
way. Two frontends never have the same set of features, and parity does not ask them to: it asks
that where their subjects overlap, the overlap looks the same in both.

What a feature and a sub-feature are is [Feature Anatomy](../../ui-workspaces/features.md), and
where a feature's contracts and server-only half sit is [Frontend Source Layout](./layout.md). This
page decides only what the same subject is called, and where it sits, across frontends.

## The Same Subject Takes the Same Shape

Where two frontends render the same subject, they give it the same feature name, the same
sub-feature names and the same placement of its components in buckets. A component, hook or module
doing the same job in both carries the same name in both, and one frontend never files the other's
concept under a prefix of its own:

```text
Correct: the refund summary does the same job in both apps, so it has one name and one place.
  apps/storefront/app/features/refunds/components/RefundSummary.tsx
  apps/backoffice/app/features/refunds/components/RefundSummary.tsx

Disallowed: the second app files the same summary under a feature and a prefix of its own.
  apps/storefront/app/features/refunds/components/RefundSummary.tsx
  apps/backoffice/app/features/claims/components/ClaimReviewSummary.tsx
```

The reason is navigation. A developer who knows one frontend finds the same subject in the same
place in the next, and needs to learn only what is different about it. Each frontend that names a
shared subject its own way adds one more map that every developer moving between them has to carry.

### A Diverged Name Hides a Shared Job

A name is how a reader recognizes that two modules do the same thing. Once `ClaimReviewSummary` and
`RefundSummary` render the same job under different names, nothing in either file says that the
other exists. A fix lands in one and not the other, the two drift apart in behavior as well as in
name, and the pair that should have graduated to the shared UI package never does, because nobody
sees that it is a pair.

## A Name Is Taken Before It Is Coined

Before naming a feature, a sub-feature or a component in one frontend, look for the same subject in
the others and take its name and its place. A name is new only where the subject is. The search
costs one look at the other frontends' `features/` folders at the moment a name is chosen, and
skipping it costs a rename across every importer once the mismatch is noticed.

## Parity Is by Subject, Never by Folder Count

Parity compares subjects, not inventories. Where one frontend has a subject the others lack, nothing
is invented in them to match: an empty folder or a placeholder module would claim a subject the
frontend does not render, and a reader would go looking for behavior that is not there.

A real difference in subject keeps its own name. A module that does something the other frontend's
does not is named for what it does, never forced under the shared name, because a shared name
asserts a shared job, and forcing it onto a different one hides the difference that parity exists to
make visible:

```text
Correct: only the back office issues a refund by hand, so the storefront gains nothing, and the
module is named for its own job.
  apps/backoffice/app/features/refunds/components/ManualRefundForm.tsx

Disallowed: a module invented in the storefront so that its folders match the back office's.
  apps/storefront/app/features/refunds/components/ManualRefundForm.tsx
```

## What Parity Leaves to Other Rules

Parity governs what stays in the frontends, and the neighboring questions belong to other pages:

| The question                                               | The page that answers it                                             |
| ---------------------------------------------------------- | -------------------------------------------------------------------- |
| Whether a component two frontends render identically moves | [Graduating a Component](../../../../ui/components/graduation.md)    |
| Where a frontend's specs sit                               | [Spec Placement](../../../../code-quality/testing/spec-placement.md) |
| What a sub-feature is                                      | [Feature Anatomy](../../ui-workspaces/features.md)                   |
| Where a sub-feature's contracts and server-only half sit   | [Frontend Source Layout](./layout.md)                                |

What two frontends render identically is a candidate for the shared UI package, and parity is what
makes the candidate visible: two modules with one name and one place are easy to compare, and
graduation decides whether they become one. The suite follows the same principle as the sources,
because a spec placed by one rule in every frontend is found by the same path in each.

## Applying the Convention

An existing mismatch between two frontends converts when a change edits it, per
[Change Scope](../../../../workflow/change-scope.md#existing-code-and-prose-convert-when-a-change-edits-them-never-in-a-sweep).
The rename that conversion makes rewrites import paths in one frontend for no behavior change, so it
rides with work that already touches the module rather than running as a sweep across every
frontend.
