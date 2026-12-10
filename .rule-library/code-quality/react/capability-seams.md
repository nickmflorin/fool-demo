---
description:
  'Split components along capability seams (frame, data, containment, interactivity) in that order,
  keep every composite rebuildable from its pieces in JSX, and give each component one skeleton in a
  file beside it, never a page-level one'
paths:
  - '**/*.tsx'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['code-block', 'tree']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/capability-seams.md -->

# Capability Seams

`docs/wiki/practices/code-quality/react/decomposition.md` splits UI by zones of responsibility. This
page fixes the seam those zones run along, and the order the cuts are made in.

## Split by Capability, Before Visual or Reuse Instincts Vote

- **Anything mixing two of these capabilities is two components: rendering known content, waiting
  for data, containing a failure or a pending state, and handling interaction.**
- **"It looks like one card" and "this might be reused later" choose names and file locations, never
  the seam.**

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

// Correct: the frame renders known content, the chart waits inside its own boundary, and the
// button is a client leaf.
const ItemPanel: FC<ItemPanelProps> = ({ itemId }) => (
  <section>
    <h2>Engagement</h2>
    <ExportEngagementButton itemId={itemId} />
    <Suspense fallback={<EngagementChartSkeleton />}>
      <EngagementChart itemId={itemId} />
    </Suspense>
  </section>
);
```

## Decompose in Sequence

- **Make the cuts in this order, one file per split.**

1. **Cut the frame first: everything known before any request (layout, chrome, headings, reserved
   dimensions).**
2. **Cut the data next: one unit per source that waits on something.**
3. **Cut the containment third: the Suspense and error boundaries drawn around those units.**
4. **Cut the interactivity last: the client leaves (inputs, triggers, anything carrying a
   handler).**

- **Never start from interactivity.** It pulls state up to where the handlers were written, and the
  frame ends up inside the boundary that was meant to sit inside the frame.

## A Composite Reassembles From Its Pieces in JSX

- **The call site must be able to rebuild the composite out of its parts.**
- **A config-object API is disallowed: an `items` array whose entries carry labels, handlers and
  data fuses every part's data requirement into one prop, so no part can carry a boundary, a lazy
  import or a loader of its own.**

```tsx
// Disallowed: every tab's data and handler funnels through one array, so the panel cannot be
// suspended, split or lazily loaded per tab.
<ItemTabs
  items={[
    { label: 'Engagement', onSelect: selectTab, rows: engagementRows },
    { label: 'Behaviors', onSelect: selectTab, rows: behaviorRows },
  ]}
/>

// Correct: each part is an element, so each carries its own boundary and its own data.
<ItemTabs>
  <ItemTab to='engagement'>{content.engagement}</ItemTab>
  <ItemTab to='behaviors'>{content.behaviors}</ItemTab>
</ItemTabs>
```

## Skeletons Are Scoped and Colocated

- **A skeleton belongs to the frame seam, so it is never a branch inside the component it stands in
  for.**
- **Each component has one skeleton, in its own file beside it: `ItemList.tsx` and
  `ItemListSkeleton.tsx`.**
- **A page-level skeleton is disallowed: it replaces the container along with the content,
  discarding chrome known before the request started**
  (`docs/wiki/practices/ui/design/layout-stability/stable-region-containers.md`).

```text
Disallowed: one skeleton stands in for the whole page, so the page's chrome waits with its content.
  routes/larder/ItemsPageSkeleton.tsx

Correct: each component's skeleton sits in its own file beside the component it stands in for.
  components/ItemList.tsx
  components/ItemListSkeleton.tsx
```
