<!-- Rule-sync: 70fc90051d66 -->

# A Module Names Only Its Own Subject

This page sets whose words a module's names are drawn from, which is its own subject's and never a
consumer's.

## Content

Every module has a subject, whether it is a workspace, a package, a feature or a folder with an
interface. Its types, its enum and union members, its props and parameters, its identifiers and file
names, its user-facing copy, its defaults and its doc comments all come from that subject. A concept
that belongs to a consumer never appears in it: not a consuming app's name, not a role the product
defines, not a noun only the product uses, and not a branch, a flag or a prop that exists for one
consumer.

### What Belongs Here

This page decides which vocabulary a module may use in everything it declares, and where a
consumer's own vocabulary is translated into it.

### What Does Not

Three neighboring subjects have pages of their own:

- **Which folder of a UI workspace a module goes in**:
  [UI Folders](../../monorepo/structure/ui-workspaces/folders.md)
- **What a component may know about the page that renders it**:
  [Component Awareness](../react/component-awareness.md)
- **How specific an exported name has to be for an importer to read it**:
  [Name Specificity](./name-specificity.md)

## A Name Is Coupling

An import is the coupling everyone sees, because a tool draws it. A name is the same coupling in a
form no tool draws. A shared module that names its consumer's concept has made a claim about who
uses it, and the claim holds only for that consumer. A second consumer can then use the module only
by describing itself in the first one's terms, which is a lie the code carries from then on. A
rename in the first consumer becomes a change to the shared module, so the dependency the package
graph says runs one way runs both ways in practice.

The test is a second consumer in a different domain. Read each name in the module as though that
consumer were calling it, and whatever stops being true was written for the first one:

```typescript
// packages/threads/src/message.ts, invented and declared here for the example.
// Correct: a message's side is named from the thread's own subject, so any app that shows a
// thread can use it.
export type MessageSide = 'received' | 'sent';

// Disallowed: the side is named for the roles of the one app that first rendered a thread, so a
// second app with no clerks has to call its own users clerks.
export type MessageSide = 'clerk' | 'customer';
```

A support desk renders a thread between a clerk and a customer, and an ordering app renders one
between a buyer and a seller. `sent` and `received` are true in both. `clerk` and `customer` are
true in the first alone, and the ordering app would have to decide which of its users counts as a
clerk.

## The Consumer Maps at the Boundary

The consumer owns its terms, so the consumer translates them. It maps its terms onto the module's
once, at the boundary where it calls the module, and the shared module never learns the consumer's
terms to save the consumer that mapping:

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

The mapping costs one record either way. Written in the consumer, it changes when the consumer's
roles change and touches nothing else. Written in the shared module, it changes the shared module
for one consumer's reasons, and every other consumer inherits a parameter typed in words it does not
use.

## The Tiers of a UI Package

A UI package's folders differ in how much domain vocabulary each may carry:

| Folder              | Vocabulary it may use                                      |
| ------------------- | ---------------------------------------------------------- |
| `components/`       | None: every name stays true with every domain word removed |
| `lib/`              | None: it renders and styles nothing, and names no domain   |
| `features/<domain>` | Its own domain's, and no other domain's or consuming app's |

[UI Folders](../../monorepo/structure/ui-workspaces/folders.md) sets the placement test that keeps
`components/` and `lib/` free of domains, and this page does not restate it. A feature is the tier
that may name a domain, and the line it holds is that the domain is its own:

```text
Correct: the refunds feature names a refund and the order it is for, which its subject owns.
  features/refunds/RefundSummary.tsx       props: refund, order

Disallowed: the refunds feature carries the copy and a flag of the one app that renders it.
  features/refunds/RefundSummary.tsx       copy: 'Ask the help desk'    props: isHelpDeskView
```

The copy `Ask the help desk` is true in the help-desk app and false in a storefront that renders the
same summary, and `isHelpDeskView` is a branch the feature takes for one consumer. Both belong to
the app, which passes the copy or the variant it wants.

## Components Follow Component Awareness

[Component Awareness](../react/component-awareness.md) already holds a component's props, docs and
identifiers to the component itself, on the same second-consumer test. This page is that requirement
for every other module, in every language: a type in a shared package, a file name in a feature, a
default in a utility. A component follows Component Awareness, and nothing here adds to it.

## Applying the Convention

The convention reaches source a shared workspace exports and leaves a spec file out, since a spec
names the fixtures of the case it pins. An existing name that names a consumer's concept is brought
into line when a change edits its declaration, per [Change Scope](../../workflow/change-scope.md),
and never in a sweep.
