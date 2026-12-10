<!-- Rule-sync: 1fe55ec46234 -->

# Flat Component Buckets

This page argues why every bucket sits directly under a `components/` folder, why no bucket holds
another, why a subject that needs a second layer is a feature of its own, and why only a UI
package's bucket may hold submodules. The rule does not reach a test file.

## Content

Every bucket, and every group that is neither a large component's pieces nor a UI package's
submodule, is a direct child of a `components/` folder: a feature's `features/<domain>/components/`,
an application's `components/` and a UI package's `components/` alike. A bucket never holds another
bucket. Which bucket a component takes is [Component Placement and Naming](./placement.md). A folder
under a bucket or a group holds component files alone, with four exceptions:

- **A large component's pieces**: a folder named for a single large component, which is the group of
  that component's pieces, as
  [Component Files and Folders](../../code-quality/code-organization/component-files.md) sets out
- **The `legacy/` folder**: the one [Replacing a Component Under Its Own Name](./replacement.md)
  sets
- **An exported index**: the `index.ts` a UI package exports a folder through
- **A UI package's submodule**: a submodule of a group the package exports, the submodules of a
  bucket split into separately exported submodules included, which Component Files and Folders also
  sets out

### Why Only a UI Package's Bucket Holds Submodules

A UI package states what its consumers import through its `exports` map, and a bucket's entry
resolves to one index whose whole graph a consumer's bundler receives. A submodule there carries the
index that a group's growing surface or a bucket split for its size needs, so the folder pays for
itself in what a consumer loads. A consumer has no such entry: an application exports nothing, and
its own modules import each component by its concrete path, so no index stands between an importer
and the one component it names. A submodule by kind inside a consumer's bucket would add the second
layer this page argues against and save no bundle, so the bucket stays flat and carries no index.

```text
Correct, in a UI package: the charts bucket is split, so its components sit in its submodules.
  ui/acme/src/components/charts/time-series/LineChart.tsx
  ui/acme/src/components/charts/distribution/Histogram.tsx

Correct, in an application: the same components sit flat in the bucket.
  app/features/reports/components/charts/LineChart.tsx
  app/features/reports/components/charts/Histogram.tsx

Disallowed, in an application: the bucket sorts its components into submodules as a UI package's
split bucket does.
  app/features/reports/components/charts/time-series/LineChart.tsx
  app/features/reports/components/charts/distribution/Histogram.tsx
```

### Why a Second Layer Costs More Than It Sorts

A folder that holds buckets, such as a `refunds/` folder holding `forms/` and `lists/`, adds a
second layer of bucketing. A reader looking for a form has to know which subject folder it belongs
to before the form's kind helps, the same kind of component lives under several folders, and every
new kind either repeats inside each folder or is missing from some of them. The kind is what a
component is, and the placement page organizes by what a component is, so the kind is the one axis:
the order forms and the refund forms sit together in `forms/`.

### A Subject That Needs a Layer Is a Feature

Where the outer folder's name stands for a subject that is more than a prefix, the folder is telling
the reader that the feature is two features. The subject then moves out into a feature of its own, a
folder under `features/` with its own flat `components/`, and the nesting is not kept as a way of
avoiding that split. The test is whether the subject has components, hooks or types of its own that
the rest of the feature does not read. A folder whose subject fails that test is only a prefix, and
its buckets move up into the feature's own.

```text
Correct: the buckets are direct children of components/, so the order forms and the refund forms
share one.
  features/orders/components/
  ├── forms/
  └── lists/

Disallowed: a folder that holds buckets, which makes a second layer of bucketing.
  features/orders/components/
  └── refunds/
      ├── forms/
      └── lists/
```

```text
Correct: a large component's pieces in a group named for it, one level under the bucket.
  features/orders/components/forms/refund-form/RefundForm.tsx
  features/orders/components/forms/refund-form/RefundFormActions.tsx

Disallowed: a subject folder under a bucket, which holds no single component's pieces.
  features/orders/components/forms/refunds/RefundForm.tsx
```

```text
Correct: the subject has components, hooks and types of its own, so it is a feature with flat
buckets of its own.
  features/refunds/components/forms/RefundForm.tsx
  features/refunds/components/lists/RefundList.tsx
```

### Applying the Convention

The legacy form is a folder under `components/` that holds buckets. It converts in a change that
already edits those components, per [Change Scope](../../workflow/change-scope.md).
