---
description:
  'Minimize the wires: no data or callback plumbing between components, interactions owned by the
  leaf that performs them, revalidation instead of refetch callbacks'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components', 'architecture.state']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/component-independence.md -->

# Component Independence

A **wire** is a prop that exists to connect two components rather than to render something. Data
wired down and callbacks wired up are both wires, and the number of them measures how much a
component's parent has to know about it. Minimize them.

```tsx
// Disallowed: four of the six props are wires. The pane renders none of them; it exists to hand
// them to a child, and the child is now unusable anywhere the caller has not written handlers.
<FirstSessionPane
  eyebrow={eyebrow}
  onComplete={() => setStep('done')}
  onRetry={() => revalidator.revalidate()}
  onSaveExit={handleSaveExit}
  sessionId={session.id}
  title={title}
/>
```

The wires run through every level between the route and the panel: `onRetry` and `onComplete` are
declared on the panel, re-declared on the pane wrapping it, and supplied two levels up by the route.

```tsx
// Disallowed: the pane re-declares the panel's callbacks only to hand them down, so answering what
// a retry does means reading the route, the pane and the panel.
interface FirstSessionPaneProps {
  readonly onComplete: () => void;
  readonly onRetry: () => void;
  readonly sessionId: string;
}

const FirstSessionPane: FC<FirstSessionPaneProps> = ({ onComplete, onRetry, sessionId }) => (
  <FirstSessionPanel onComplete={onComplete} onRetry={onRetry} sessionId={sessionId} />
);

// Correct: the pane passes identity alone, and the panel revalidates and advances on its own.
interface FirstSessionPaneProps {
  readonly sessionId: string;
}

const FirstSessionPane: FC<FirstSessionPaneProps> = ({ sessionId }) => (
  <FirstSessionPanel sessionId={sessionId} />
);
```

A callback prop is a wire whenever it exists so a child can tell an ancestor something the ancestor
could observe for itself, through the URL, the router's revalidation or the component's own state. A
callback prop is legitimate when it names something happening **inside** the component whose meaning
only the caller knows, such as `onSelect` on a listbox or `onOpenChange` on a dialog.

## App-Level Communication Goes Through the URL

- **Two regions that must agree on a selection, a filter, an open panel or a step agree through the
  route.**
- **Never use a common ancestor holding state and passing it both ways, or a context spanning the
  whole application.**
- **Genuinely local state two siblings share moves into a provider**, never into a prop threaded
  through a parent that does not read it, per
  `docs/wiki/practices/code-quality/react/composition.md`.

## Interactive Leaves Are Self-Contained

- **A button owns its click, its pending state, the action it calls, and any dialog it opens.**
- **The parent passes identity (an id, a key) and nothing else.**
- **A button can post to a resource route rather than the host page's action**, so any surface
  renders it without growing an action for it.

```tsx
interface CancelSubscriptionButtonProps {
  readonly onCancelled: () => void;
  readonly subscriptionId: string;
}

// Disallowed: the parent supplies what happens after the cancel, so every surface rendering the
// button has to write a refresh the loader's revalidation already performs.
export const CancelSubscriptionButton: FC<CancelSubscriptionButtonProps> = ({
  onCancelled,
  subscriptionId,
}) => {
  const { isPending, run } = useAsyncAction(async () => {
    await kitchenResources.cancelSubscription(subscriptionId);
    onCancelled();
    return null;
  });
  /* ... */
};

// Correct: one prop in, everything else owned here. There is no `onCancelled`, because the loader
// revalidates and the parent re-renders from the server.
export const CancelSubscriptionButton: FC<{ readonly subscriptionId: string }> = ({
  subscriptionId,
}) => {
  const revalidator = useRevalidator();
  const { isPending, run } = useAsyncAction(async () => {
    await kitchenResources.cancelSubscription(subscriptionId);
    await revalidator.revalidate();
    return null;
  });
  /* ... */
};
```

## After a Mutation the Server Is the Source of Truth

- **After a mutation, revalidate.**
- **Never thread a refetch callback down to the component that performed the mutation.**
- **A component needing a reload for its own reasons, such as an error notice offering a retry,
  calls `useRevalidator` itself** rather than accepting an `onRetry`.
- **The one exception is a component in a router-free package such as `@ui/base`, which has no
  router to call**: it takes its retry as a prop, and the frontend wrapper that renders it owns the
  revalidator, per `docs/wiki/practices/workspaces/ui/base/router-independence.md`.

```tsx
// Disallowed: the parent's data loading becomes the child's responsibility, and every new caller
// has to supply a refresh it should not have to know about.
<RemoveFromTeamButton itemId={item.id} onRemoved={() => refetchRoster()} />;

// Correct: the fetcher's response revalidates the route's loaders, so the roster re-renders from
// the server with no prop connecting the two.
<RemoveFromTeamButton itemId={item.id} />;
```

```tsx
// Correct: the notice reloads the route's loaders itself, so no parent has to supply the retry.
const RosterUnavailableNotice: FC = () => {
  const revalidator = useRevalidator();
  return <Button onClick={() => void revalidator.revalidate()}>Try again</Button>;
};

// Disallowed: the retry is a callback, so every parent rendering the notice has to write a reload
// the notice could perform itself.
interface RosterUnavailableNoticeProps {
  readonly onRetry: () => void;
}

const RosterUnavailableNotice: FC<RosterUnavailableNoticeProps> = ({ onRetry }) => (
  <Button onClick={onRetry}>Try again</Button>
);
```

## Interactions Live at the Leaves

- **An interaction is isolated within the smallest component that needs it.** State, handlers and
  the re-renders they cause are scoped there.
- **A parent existing only to relay an interaction is deleted** rather than kept as a pass-through.
- Two questions catch the hoist: does the parent read the state it holds, and would the child still
  work rendered somewhere else?
- **A no to either question means the state belongs one level down.**
- **Where two leaves genuinely need the same state, the answer is the URL or a provider**, never a
  hoist into a parent that does not read it.

```tsx
// Disallowed: the form owns a handler for every field, so typing in one input re-renders all seven
// of them and each field is now a wired component. It never reads `values`, and `DisplayNameField`
// renders nothing useful without the handler the form supplies.
const ProfileForm: FC<ProfileFormProps> = ({ profile }) => {
  const [values, setValues] = useState(profile);
  const update = (key: keyof ProfileFormValues, value: string) =>
    setValues(current => ({ ...current, [key]: value }));
  return <DisplayNameField onChange={next => update('displayName', next)} value={values.name} />;
};

// Correct: each field owns its own value and submits itself, so the parent holds no state and a
// keystroke re-renders one node.
const ProfileForm: FC<ProfileFormProps> = ({ profile }) => <DisplayNameField profile={profile} />;
```

## Prefer Repetition Backed by a Deduped Data Layer

- **Two components needing the same record each ask for it**, per
  `docs/wiki/practices/code-quality/react/decomposition.md`.
- **The deduplication belongs in the data layer**: one loader per route, one fetcher key per
  resource, one query.

Data a route's loader already fetched is read the same way:

- **Where loader data would reach the leaf that renders it through a component between the route
  module and the leaf that does not read it, the leaf reads the data through a hook named for it**,
  and that component passes identity (an id, a key) or nothing.
- **A route module may pass its loader data as a prop to a direct child it alone renders**, because
  that child is rendered nowhere else; data passed further down, or into a child also rendered
  elsewhere, is a wire and is read through the hook.
- **The hook wraps one of the router's loader-data hooks**, such as `useRouteLoaderData` with the
  route's id, and throws when the data is absent, never returning an empty record.
- **Two leaves reading the same loader data each call the hook.** The loader ran once for the route,
  so the second call costs no request.

```tsx
// app/features/billing/hooks/use-billing-data.ts — invented, declared here for the example.
const BillingRouteId = 'routes/settings/billing';

export const useBillingData = (): BillingData => {
  const data = useRouteLoaderData<BillingData>(BillingRouteId);
  if (data === undefined) {
    throw new Error(`'${BillingRouteId}' did not match, so no billing data is loaded.`);
  }
  return data;
};
```

```tsx
interface PlanUsageProps {
  readonly subscriptionId: string;
}

// Correct: the card passes identity alone, and the leaf reads the usage it renders.
interface PlanCardProps {
  readonly subscriptionId: string;
}

const PlanCard: FC<PlanCardProps> = ({ subscriptionId }) => (
  <Card>
    <PlanUsage subscriptionId={subscriptionId} />
  </Card>
);

const PlanUsage: FC<PlanUsageProps> = ({ subscriptionId }) => {
  const { usage } = useBillingData();
  const period = usage.find(entry => entry.subscriptionId === subscriptionId);
  /* ... */
};

// Disallowed: the card takes `usage` only to hand it on, so every caller of the card has to supply
// data the card never reads.
interface PlanCardProps {
  readonly subscriptionId: string;
  readonly usage: SubscriptionUsage[];
}

const PlanCard: FC<PlanCardProps> = ({ subscriptionId, usage }) => (
  <Card>
    <PlanUsage subscriptionId={subscriptionId} usage={usage} />
  </Card>
);

const PlanUsage: FC<PlanUsageProps & { readonly usage: SubscriptionUsage[] }> = ({
  subscriptionId,
  usage,
}) => {
  const period = usage.find(entry => entry.subscriptionId === subscriptionId);
  /* ... */
};
```

## Applying the Convention

Both frontends carry wired components.

- **A second callback prop arriving on a component is the signal to look for the wire, not to add
  the prop.**

The `className` prop, the one prop the parent deliberately controls, is governed by
`docs/wiki/practices/code-quality/react/class-name.md`. What a component may know about its
consumers is governed by `docs/wiki/practices/code-quality/react/component-awareness.md`.
