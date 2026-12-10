---
description:
  'Every bucket and every group but one holding a large component or a UI package submodule is a
  direct child of a components/ folder and a bucket never holds another bucket; a consumer bucket
  never holds submodules, and a subject with components, hooks or types of its own is a feature of
  its own'
paths:
  - '**/components/**/*.tsx'
  - '**/features/**/*.tsx'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.placement', 'architecture.modules']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/flat-component-buckets.md -->

# Flat Component Buckets

Which bucket or group a component takes is `docs/wiki/practices/ui/components/placement.md`. This
rule sets how the folders that hold them nest.

- **Every bucket, and every group that is neither a large component's pieces nor a UI package's
  submodule, is a direct child of a `components/` folder, and a bucket never holds another bucket.**
  That covers a feature's `features/<domain>/components/`, an application's `components/` and a UI
  package's `components/`.
- **A folder under a bucket or a group holds component files alone**, with four exceptions:
  - a folder named for a single large component, which is the group of that component's pieces per
    `docs/wiki/practices/code-quality/code-organization/component-files.md`;
  - the `legacy/` folder `docs/wiki/practices/ui/components/replacement.md` sets;
  - the `index.ts` a UI package exports a folder through;
  - in a UI package, a submodule of a group the package exports, the submodules of a bucket split
    into separately exported submodules included, per
    `docs/wiki/practices/code-quality/code-organization/component-files.md`.
- **A consumer's bucket never holds submodules.** In an application and in every workspace that is
  not a UI package, a bucket under `components/` or `features/<domain>/components/` keeps its
  components flat, never sorts them into submodules by kind, and carries no index.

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

- **A folder that holds buckets is disallowed.** Its buckets move up beside the others in
  `components/`, where each joins the bucket of the same name.
- **Where the subject the folder names has components, hooks or types of its own that the rest of
  the feature does not read, that subject is a feature of its own**: a folder under `features/` with
  its own flat `components/`, never a layer of nesting inside the first feature.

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

## Applying the Convention

- **The legacy form is a folder under `components/` that holds buckets, and it converts in a change
  that already edits those components**, per `docs/wiki/practices/workflow/change-scope.md`.
