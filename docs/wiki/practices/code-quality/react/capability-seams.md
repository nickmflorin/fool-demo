<!-- Rule-sync: 9d374b6c05ec -->

# Capability Seams

This page sets the seam a component splits along, and the order the cuts are made in.

## Content

[Decomposition](decomposition.md) establishes that UI splits by zones of responsibility, that hooks
own orchestration and components own markup, and that assembly flows upward from self-sufficient
pieces. It does not say which line to cut along when a component needs splitting and several lines
are available.

The answer is capability, and it is not the line most instincts pick first. "It looks like one card"
picks a visual seam. "This might be reused later" picks a reuse seam. Both produce components that
mix a known frame with a pending fetch, which is exactly the shape no boundary can be drawn around.
The seam rule does not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

### What Belongs Here

This page sets the four capabilities a split runs between, the order the splits are made in, why
config-object APIs break composition, and where a skeleton lives and how much of the page it covers.

### What Does Not

Two neighboring subjects have pages of their own:

- **Zones of responsibility and the god-component argument**: [Decomposition](decomposition.md)
- **What a prop is allowed to mean once the split exists**: [Composition](composition.md)

## Split by Capability, Before Visual or Reuse Instincts Vote

A component's work divides into four capabilities, and anything mixing two of them is two
components:

- **Rendering known content**: markup that needs nothing but props already in hand
- **Waiting for data**: anything that awaits, streams, or reads a promise
- **Containing**: the Suspense and error boundaries that scope a failure or a pending state
- **Handling interaction**: inputs, triggers, handlers, anything that must run on the client

```tsx
// Disallowed: renders known chrome, awaits a fetch and owns a handler, so no boundary can be drawn
// around the part that waits without swallowing the heading and the button.
const ItemPanel: FC<ItemPanelProps> = ({ itemId }) => {
  const { data, isLoading } = useEngagement(itemId);
  return (
    <section>
      <h2>Engagement</h2>
      <button onClick={() => exportEngagement(itemId)}>Export</button>
      {isLoading ? <Spinner /> : <EngagementChart data={data} />}
    </section>
  );
};
```

Three rules on neighboring pages are unreachable for a fused component like `ItemPanel`:

- its container cannot render before its data
  ([Route Containers](../react-router/route-containers.md))
- its loading state is its own rather than a boundary's
  ([Loading, Presence and Emptiness](./loading-presence-emptiness.md))
- its export button cannot ship separately from the chart it sits beside
  ([Bundle Splitting](./performance/bundle-splitting.md))

One fused component forecloses all three at once, which is why the seam is the first decision rather
than a later cleanup.

Visual and reuse instincts are not wrong; they are downstream. They choose names and file locations,
after capability has chosen where the cut goes.

## Decompose in Sequence

A split is made in four steps, in order, with one file per split:

1. **Frame**: everything known before any request, such as layout, chrome, headings and reserved
   dimensions
2. **Data**: one unit per source that waits on something
3. **Containment**: the Suspense and error boundaries drawn around those units
4. **Interactivity**: the client leaves, such as inputs, triggers and anything carrying a handler

The order is not a stylistic preference. Each step's output is the next step's input: the frame
decides where a boundary can sit, the data units decide how many boundaries there are, and the
boundaries decide which leaves are inside them.

Running the order backwards is how a god component arrives. Starting from interactivity pulls state
upward to wherever the handlers were written, so a filter's value ends up in the page component; the
frame is then written around that state and ends up inside the boundary that was supposed to sit
inside the frame. Nothing about that sequence looks wrong while it is happening, which is why the
order is stated rather than left to judgement.

## A Composite Reassembles From Its Pieces in JSX

The call site must be able to rebuild the composite out of its parts. Config-object APIs, such as an
`items` array whose entries carry labels, handlers and data, fail that test and are disallowed.

```tsx
// Disallowed: every tab's data and handler funnels through one array, so the panel cannot be
// suspended, split or lazily loaded per tab.
<ItemTabs
  items={[
    { label: 'Engagement', onSelect: selectTab, rows: engagementRows },
    { label: 'Behaviors', onSelect: selectTab, rows: behaviorRows },
  ]}
/>
```

```tsx
// Correct: each part is an element, so each carries its own boundary and its own data.
<ItemTabs>
  <ItemTab to='engagement'>{content.engagement}</ItemTab>
  <ItemTab to='behaviors'>{content.behaviors}</ItemTab>
</ItemTabs>
```

The array form fuses every part's data requirement into one prop, and the consequences compound:

- The composite cannot render until the slowest member's data is in hand, because all of it arrives
  together.
- No part can carry a boundary, because no part is an element.
- No part can be lazily loaded, because there is one import.
- The parent must obtain data for children it otherwise ignores, which is the god component the
  decomposition rules exist to prevent, arriving through an API shape rather than through a
  `useEffect`.

The element form taken all the way makes each tab a nested route segment with its own loader, which
reverses every one of the array form's four consequences: each tab renders when its own data
arrives, carries its own boundary, loads lazily, and fetches its own data rather than leaving the
parent to fetch it.

## Skeletons Are Scoped and Colocated

A skeleton belongs to the frame seam, so it is never a branch inside the component it stands in for.
A branch fuses the frame seam back into the data seam, undoing the first split on this page, and it
puts the fallback somewhere no boundary can reach without rendering the component it was meant to
stand in for.

Each component has one skeleton, in its own file beside it: `ItemList.tsx` and
`ItemListSkeleton.tsx`. The two stay in step because they are read together, and the skeleton can be
handed to any boundary that wraps that component without dragging the component's own logic along
with it. New loading surfaces get files rather than inline bars: a set of inline `animate-pulse`
bars inside a component is the shape a skeleton file replaces, never a component to reuse.

A page-level skeleton is the shape this rule exists to prevent. It replaces the container along with
the content, discarding chrome that was known before the request started, which
[Stable Region Containers](../../ui/design/layout-stability/stable-region-containers.md) keeps out
of every loading state, and it holds back regions that had nothing to wait for. It also cannot stay
accurate: a page-level skeleton is a second, undeclared copy of the page's layout, and it drifts the
first time a section moves.

```text
Disallowed: one skeleton stands in for the whole page, so the page's chrome waits with its content.
  routes/larder/ItemsPageSkeleton.tsx

Correct: each component's skeleton sits in its own file beside the component it stands in for.
  components/ItemList.tsx
  components/ItemListSkeleton.tsx
```
