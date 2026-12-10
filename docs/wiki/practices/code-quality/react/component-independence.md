<!-- Rule-sync: f5113a6007cf -->

# Component Independence

This page counts what a component's parent has to know about it, and sets how to drive that count
down.

## Content

A wire is a prop that exists to connect two components rather than to render something. Counting the
wires on a component gives a fair estimate of how hard it will be to move, test or reuse: each one
is a fact the parent has to supply, and therefore a fact the parent has to know.

The instinct this page corrects is the belief that only data wires. Callbacks are wires in the other
direction, and they are the harder half to see, because each one arrives looking like good
decoupling: the child does not know what happens on success, it just calls back. What actually
happens is that the child now cannot render anywhere the caller has not written a handler, and the
ancestor has become responsible for a consequence it could have observed for itself. Three things
observe it without a prop: the URL, the router's revalidation, and the component's own state.

Interactions push down to the leaves because state held too high wires a component the same way a
callback does. State held one level above the component that uses it re-renders a subtree to change
a leaf, and turns a self-sufficient leaf into a wired one.

### What Belongs Here

This page sets how data and callback plumbing between components is removed: interactive leaves own
what they do, revalidation replaces refetch callbacks, an interaction is scoped to the smallest
component that needs it, repetition is preferred over shared plumbing, and a leaf reads a route's
loader data through a hook rather than through a component that relays it.

### What Does Not

Four neighboring subjects have pages of their own:

- **What a component may know about its consumers**: [Component Awareness](./component-awareness.md)
- **The one prop the parent deliberately controls**: [The className Prop](./class-name.md)
- **How many components a feature splits into**: [Decomposition](./decomposition.md)
- **Lifting genuinely shared sibling state**: [Composition](./composition.md)

## Callbacks Up the Tree Are Wires

A callback wired up the tree is a wire exactly as data wired down is:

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

In the disallowed shape, `onRetry` and `onComplete` are declared on the panel the pane wraps,
re-declared on the pane, and supplied two levels up in the route. A panel whose documentation states
that the route owns every submit and that the pane only forwards the callbacks is describing a wired
component accurately, and not justifying one. Three files have to be read to answer what happens
when the retry button is pressed.

A callback prop is legitimate where it is genuinely part of what the component renders: `onSelect`
on a listbox, `onOpenChange` on a dialog. Neither component can know what a selection or a dismissal
means to the application, so the caller has to say. The test is whether the prop names something
happening **inside** the component, or something the caller wants to happen **elsewhere** as a
result.

## App-Level Communication Goes Through the URL

Two regions that must agree on a selection, a filter, an open panel or a step agree through the
route, never through a common ancestor holding state and passing it in both directions, and never
through a context spanning the whole application.

The URL survives a refresh, a shared link and the back button, none of which component memory does,
and neither region has to be reachable from the other in the tree, which is the property that makes
both of them movable. Genuinely local state that two siblings share, the transient kind with no
business in a link, moves into a provider instead, never into a prop threaded through a parent that
does not read it. [Composition](./composition.md) covers the provider case.

## Interactive Leaves Are Self-Contained

A button owns its click, its pending state, the action it calls, and any dialog it opens. The parent
passes identity (an id, a key) and nothing else.

```tsx
// Correct: one prop in, everything else owned here. There is no `onCancelled`, because the loader
// revalidates and the parent re-renders from the server.
interface CancelSubscriptionButtonProps {
  readonly subscriptionId: string;
}

export const CancelSubscriptionButton: FC<CancelSubscriptionButtonProps> = ({ subscriptionId }) => {
  const revalidator = useRevalidator();
  const { isPending, run } = useAsyncAction(async () => {
    await kitchenResources.cancelSubscription(subscriptionId);
    await revalidator.revalidate();
    return null;
  });
  /* ... */
};

// Disallowed: the parent supplies what happens after the cancel, so every surface rendering the
// button has to write a refresh the loader's revalidation already performs.
interface CancelSubscriptionButtonProps {
  readonly onCancelled: () => void;
  readonly subscriptionId: string;
}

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
```

A button can go one step further by posting to a resource route rather than to the host page's
action, which removes the last thing the page had to know: any surface can render it without growing
an action for it.

## After a Mutation the Server Is the Source of Truth

After a mutation the component revalidates, and a refetch callback is never threaded down to the
component that performed it:

```tsx
// Disallowed: the parent's data loading becomes the child's responsibility, and every new caller
// of the child has to supply a refresh it should not have to know about.
<RemoveFromTeamButton itemId={item.id} onRemoved={() => refetchRoster()} />;

// Correct: the fetcher's response revalidates the route's loaders, so the roster re-renders from
// the server with no prop connecting the two.
<RemoveFromTeamButton itemId={item.id} />;
```

A threaded refetch callback is worse than redundant. It re-derives client state from a mutation's
optimistic assumption rather than from what the server actually stored, so the two diverge exactly
when the mutation partially failed, which is the case the refresh existed for. Revalidation reloads
the loaders that produced the data in the first place, which is the only source that was ever
authoritative.

A component that needs a reload for its own reasons, such as an error notice offering a retry, calls
`useRevalidator` itself rather than accepting an `onRetry`. The one exception is a component in a
router-free package such as `@ui/base`, which has no router to call: it takes its retry as a prop,
and the frontend wrapper that renders it owns the revalidator, per
`docs/wiki/practices/workspaces/ui/base/router-independence.md`. In a package that has the router:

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

An interaction is isolated and encapsulated within the smallest piece of the tree that needs it.
State, handlers and the re-renders they cause are scoped there, and a parent that exists only to
relay an interaction is deleted rather than kept as a pass-through.

```tsx
// Disallowed: the form owns a handler for every field, so typing in one input re-renders all seven
// of them and each field is now a wired component.
const ProfileForm: FC<ProfileFormProps> = ({ profile }) => {
  const [values, setValues] = useState(profile);
  const update = <K extends keyof ProfileFormValues>(key: K, value: ProfileFormValues[K]) =>
    setValues(current => ({ ...current, [key]: value }));
  return (
    <>
      <DisplayNameField onChange={next => update('displayName', next)} value={values.displayName} />
      <InterestsEditor onChange={next => update('interests', next)} value={values.interests} />
    </>
  );
};

// Correct: each field owns its own value and submits itself, so the parent holds no state and a
// keystroke re-renders one node.
const ProfileForm: FC<ProfileFormProps> = ({ profile }) => (
  <>
    <DisplayNameField profile={profile} />
    <InterestsEditor profile={profile} />
  </>
);
```

Two questions catch the hoist before it lands. Does the parent **read** the state it holds? Would
the child still work rendered somewhere else? A no to either means the state belongs one level down.
The disallowed `ProfileForm` fails both: it never reads `values`, and neither field renders anything
useful without the handler the form supplies. The render cost follows from the same fact rather than
being a separate argument: state at the leaf re-renders one node, and the same state at the parent
re-renders everything the parent returns.

Pushing interactions down is the general form of
[Interactive Leaves Are Self-Contained](#interactive-leaves-are-self-contained): that section covers
the interactive-leaf case, and this one covers the push-down principle behind it. Where two leaves
genuinely need the same state, the answer is the URL or a provider, never a hoist into a parent that
does not read it.

## Prefer Repetition Backed by a Deduped Data Layer

Two components that need the same record each ask for it, as [Decomposition](./decomposition.md)
requires of the unit that renders a piece of data. Do not introduce a parent that fetches once and
distributes, and do not add a prop carrying the record through a component that does not render it:
that parent is a wire with a cache attached, and it couples both children to it permanently.

Deduplication belongs in the data layer, where it costs nothing structurally: one loader per route,
one fetcher key per resource, one query. The trade is deliberate. Repetition at the component level
is cheap, local and individually deletable; the plumbing built to avoid it is none of those, and it
survives long after the duplication it was introduced to remove.

### Reading a Route's Loader Data From the Leaf

Data a route's loader already fetched follows the same principle. Where that data would reach the
leaf that renders it by way of a component between the route module and the leaf that does not read
it, the leaf reads it through a hook named for the data, and that component passes identity (an id,
a key, as the parent of an interactive leaf does) or nothing at all.

The hook is a few lines over one of the router's loader-data hooks, here `useRouteLoaderData` keyed
by the id of the route whose loader produced the data:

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

The throw is the hook's half of the contract. Outside the route, `useRouteLoaderData` returns
`undefined`, and a hook that defaulted it to an empty record would have the leaf render an empty
state for data nobody tried to load, which reads exactly like a real empty result.

With the hook in place, the component between the route and the leaf stops carrying the data:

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

The relay is a wire by the definition this page opens with: `usage` exists on the card to connect
the route to the leaf, and the card renders none of it. What it costs is the card's interface: every
caller has to supply a value the card never reads, and each figure the leaf comes to show widens the
card as well as the leaf. The hook form has a cost too, and the trade is deliberate. The leaf, and
with it the card that renders it, renders only under the route whose id the hook names, and the
throw makes a card rendered anywhere else fail on its first render rather than show nothing.

Reading through the hook is not a second fetch. The route's loader ran once for the navigation, and
every call to the hook reads the result of that run, so the router is the deduped data layer for
loader data. Two leaves that need the same record each call the hook, and the repetition costs
nothing.

#### A Route Module Handing Loader Data to Its Own Child

A route module may pass its loader data as a prop to a direct child that it alone renders. The test
from [Interactions Live at the Leaves](#interactions-live-at-the-leaves) asks whether the child
would still work rendered somewhere else, and a child the route alone renders is rendered nowhere
else, so the prop connects the page's data to the one component that exists to show it. A hook in
that child would bind it to the route's id to remove a prop no other caller ever supplies.

The allowance is the one hop. Data the child passes on to a component of its own, or a child that
another page also renders, is a wire again, and the component that renders the data reads it through
a hook:

```tsx
// app/features/larder/hooks/use-item-data.ts — invented, declared here for the example.
const ItemRouteId = 'routes/larder.$id';

export const useItemData = (): ItemRouteData => {
  const data = useRouteLoaderData<ItemRouteData>(ItemRouteId);
  if (data === undefined) {
    throw new Error(`'${ItemRouteId}' did not match, so no item is loaded.`);
  }
  return data;
};
```

```tsx
// app/routes/larder.$id.tsx — invented, declared here for the example.
const ItemProfile: FC = () => {
  const { item } = useLoaderData<typeof loader>();
  return <ItemHeader item={item} />;
};

interface ItemHeaderProps {
  readonly item: Item;
}

// Correct: the route hands `item` one hop to a header only it renders, and the grandchild reads
// the availability it shows through the hook.
const ItemHeader: FC<ItemHeaderProps> = ({ item }) => (
  <header>
    <h1>{item.name}</h1>
    <ItemAvailability />
  </header>
);

const ItemAvailability: FC = () => {
  const { item } = useItemData();
  /* ... */
};

// Disallowed: the header passes `item` on to its own child, a second hop from the route, so the
// header has to know what its child reads.
const ItemHeader: FC<ItemHeaderProps> = ({ item }) => (
  <header>
    <h1>{item.name}</h1>
    <ItemAvailability item={item} />
  </header>
);

const ItemAvailability: FC<{ readonly item: Item }> = ({ item }) => {
  /* ... */
};
```

## Applying the Convention

This governs new components and deliberate restructures. It does not reach a test file: a `*.test.*`
or `*.spec.*` file is outside it. Both frontends carry wired components; do not rewire them as a
side effect of unrelated work. When a component is already gaining a prop, being moved, or being
rewritten, remove the wires as part of that change.

A second callback prop arriving on a component is the signal to look for the wire, not to add the
prop.
