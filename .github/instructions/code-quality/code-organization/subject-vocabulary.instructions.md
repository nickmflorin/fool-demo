---
applyTo: 'packages/**/src/**/*.ts,packages/**/src/**/*.tsx,packages/**/src/**/*.mts,packages/**/src/**/*.cts,packages/**/src/**/*.js,packages/**/src/**/*.jsx,packages/**/src/**/*.mjs,packages/**/src/**/*.cjs,ui/*/src/**/*.ts,ui/*/src/**/*.tsx,ui/*/src/**/*.mts,ui/*/src/**/*.cts,ui/*/src/**/*.js,ui/*/src/**/*.jsx,ui/*/src/**/*.mjs,ui/*/src/**/*.cjs'
description:
  "A module names only what its own subject owns: a concept a consumer owns never appears in its
  types, members, props, identifiers, file names, copy or doc comments, and the consumer maps its
  terms onto the module's at the boundary"
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/code-organization/subject-vocabulary.md by `yarn rules:build` — edit the library file, never this one -->

# A Module Names Only Its Own Subject

Every module has a subject, whether it is a workspace, a package, a feature or a folder with an
interface. What the module declares is named from that subject and from no consumer's.

## Every Name Comes From the Module's Subject

- **A module's types, enum and union members, props, parameters, identifiers, file names,
  user-facing copy, defaults and doc comments come from its subject.**
- **A concept a consumer owns never appears in the module.** That covers a consuming app's name, a
  product role, a product's nouns, and a branch, a flag or a prop that exists for one consumer.
- **A name couples a module to its consumer as an import does.** A shared module that names its
  consumer's concept cannot serve a second consumer without lying, and a rename in the consumer
  becomes a change to the shared module.
- **The test is a second consumer in a different domain: every name stays true for it.** A name that
  would be false there was written for the first consumer.

```typescript
// packages/threads/src/message.ts, invented and declared here for the example.
// Correct: a message's side is named from the thread's own subject, so any app that shows a
// thread can use it.
export type MessageSide = 'received' | 'sent';

// Disallowed: the side is named for the roles of the one app that first rendered a thread, so a
// second app with no clerks has to call its own users clerks.
export type MessageSide = 'clerk' | 'customer';
```

## The Consumer Maps Its Terms at the Boundary

- **The consumer maps its terms onto the module's once, where it calls the module.**
- **The shared module never learns a consumer's terms to save that consumer a mapping.**

```typescript
// apps/help-desk/src/roles.ts, invented and declared here for the example.
export enum SupportRole {
  Clerk = 'clerk',
  Customer = 'customer',
}
```

```typescript
// Correct: the help-desk app, which has clerks and customers, maps them to sides where it renders
// the thread, and the thread's props take a side.
// apps/help-desk/src/ticket-thread.ts
const MessageSides = {
  [SupportRole.Clerk]: 'sent',
  [SupportRole.Customer]: 'received',
} as const satisfies Record<SupportRole, MessageSide>;

// Disallowed: the thread takes the app's roles and maps them itself, so the shared package has
// learned what a clerk is.
// packages/threads/src/message.ts
export const MessageSides = {
  clerk: 'sent',
  customer: 'received',
} as const satisfies Record<'clerk' | 'customer', MessageSide>;
```

## The Tiers of a UI Package

- **`components/` and `lib/` name no domain at all.** The test is the placement test of
  `docs/wiki/practices/monorepo/structure/ui-workspaces/folders.md`.
- **A `features/<domain>/` folder names its own domain, and no other domain's and no consuming
  app's.**

```text
Correct: the refunds feature names a refund and the order it is for, which its subject owns.
  features/refunds/RefundSummary.tsx       props: refund, order

Disallowed: the refunds feature carries the copy and a flag of the one app that renders it.
  features/refunds/RefundSummary.tsx       copy: 'Ask the help desk'    props: isHelpDeskView
```

## Components Follow Component Awareness

- **A component's props, docs and identifiers are held to the component itself by
  `docs/wiki/practices/code-quality/react/component-awareness.md`, and a component follows that
  page.**
- **This rule states the same requirement for every other module, in every language.**

## Applying the Convention

- **A spec file is outside this rule.**
- **An existing name is brought into line when a change edits its declaration**, per
  `docs/wiki/practices/workflow/change-scope.md`.
