<!-- Rule-sync: 42bd05f562a3 -->

# Decomposition

This page decides how a feature is split into components, and where each responsibility lands.

## Content

Split UI and hooks by **zones of responsibility**. A zone is one coherent concern: one data source
plus the UI that renders it, one interaction flow plus the state that drives it, one visual region
plus its layout. Each zone gets its own unit (a component, a hook, or a component-and-hook pair) and
the parent's job shrinks to assembly: choosing which zones render, and arranging them.

The failure the zones prevent is the god component: one module that fetches everything, holds every
piece of state, and renders every branch. It is never written in one sitting. It arrives one
`useEffect` at a time, each addition locally reasonable, until the component can only be tested by
mocking four unrelated data sources and can only be read by holding all four in mind at once.

The direction of assembly matters as much as the size of each unit. Assembly flows **upwards** from
self-sufficient pieces: the unit that renders a piece of data is the unit that obtains it. Data does
not flow downwards from an omniscient root that fetches on behalf of children it otherwise ignores.
That root is the god component in its larval form, and every new child makes it wider.

### What Belongs Here

This page sets how a feature splits into zones of responsibility, how a hook and a component divide
a zone between them, that each render branch is a component of its own, where data access lives, and
that a route only assembles.

### What Does Not

Two neighboring subjects have pages of their own:

- **What a prop is allowed to mean once the split exists**: [Composition](./composition.md)
- **How a wrapper forwards the props it does not consume**: [Prop Funneling](./prop-funneling.md)

## Hooks Own Orchestration, Components Own Markup

A component that mixes fetch, effect and state orchestration with several render branches is two
zones fused. Extract a `useXyz` hook that owns the lifecycle of what the component's interaction
starts (a submission, an upload, a socket) and returns a discriminated state the component merely
renders. Data the route renders is the loader's, and its loading and error states are its
boundaries'.

```tsx
// Disallowed: the component sends the upload and holds its lifecycle beside its markup, so two
// zones are fused and neither can be tested without the other.
const TranscriptUploadPane: FC<TranscriptUploadPaneProps> = ({ sittingId }) => {
  const [state, setState] = useState<TranscriptUploadState>({ status: 'idle' });
  const upload = (file: File) => {
    setState({ status: 'uploading' });
    void uploadTranscript(sittingId, file).then(
      receipt => setState({ status: 'done', receipt }),
      (error: unknown) => setState({ status: 'failed', error }),
    );
  };
  return state.status === 'failed' ? (
    <TranscriptUploadError error={state.error} />
  ) : (
    <TranscriptFileInput isUploading={state.status === 'uploading'} onFileSelect={upload} />
  );
};

// Correct: the hook sends the upload and owns its lifecycle; the component receives one state and
// renders it, so neither half knows how the other works.
const TranscriptUploadPane: FC<TranscriptUploadPaneProps> = ({ sittingId }) => {
  const { state, upload } = useTranscriptUpload(sittingId);
  return state.status === 'failed' ? (
    <TranscriptUploadError error={state.error} />
  ) : (
    <TranscriptFileInput isUploading={state.status === 'uploading'} onFileSelect={upload} />
  );
};
```

The split is what makes the hook and the component each testable. The hook is exercised without DOM
assertions, and the component is exercised by passing each state as a plain prop.

The hook is for state the component's own interaction produces, because nothing else knows that
state exists. Data the route renders is different: it is fetched by the loader before the component
mounts, and a hook that fetches it after hydration starts a client-side waterfall that
[Data Fetching Placement](./performance/data-fetching-placement.md) refuses. Its pending and failed
states then belong to the boundaries above the component, per
[Loading, Presence and Emptiness](./loading-presence-emptiness.md) and
[Error Boundaries](./error-boundaries.md) and
[Route Error Boundaries](../react-router/error-boundaries.md).

## One Render Branch, One Component

When a component `if`/`return`s structurally different trees (a file picker, a progress bar, an
error card, the finished view), each branch carrying real content is its own named component, and
the parent switches between them.

```tsx
// Disallowed: four trees in one body, so the file is four components deep in `if` statements.
const ItemPanel: FC<ItemPanelProps> = ({ state }): ReactElement => {
  if (state.status === 'idle') {
    return <form>{/* twenty lines of file picker */}</form>;
  }
  if (state.status === 'uploading') {
    return <div role='progressbar'>{/* thirty lines of progress */}</div>;
  }
  if (state.status === 'failed') {
    return <div role='alert'>{/* twenty lines of error card */}</div>;
  }
  return <section>{/* the uploaded document */}</section>;
};

// Correct: each branch is a component, and the parent only chooses.
const ItemPanel: FC<ItemPanelProps> = ({ state }): ReactElement => {
  switch (state.status) {
    case 'idle':
      return <ItemPanelPicker />;
    case 'uploading':
      return <ItemPanelProgress />;
    case 'failed':
      return <ItemPanelError error={state.error} />;
    case 'done':
      return <ItemPanelDocument receipt={state.receipt} />;
  }
};
```

One component per render branch is the rendering-side twin of [Boolean Props](./boolean-props.md)'s
"boolean props select state, never identity": a flag that changes what renders means two components,
and a branch that renders something structurally different is that flag in control-flow form.

## Data Access Stays With Its Consumer

The unit that renders a piece of data is the unit that obtains it: its own hook, its own fetcher,
its own slice of a loader's return. Do not funnel every source through one parent that fetches on
behalf of children it otherwise ignores.

Siblings that genuinely share state are the exception, and the answer there is a provider rather
than a fetching parent, per [Composition](./composition.md).

## Route Components Are Assemblers

A route module's default export reads as a table of contents: guards first, then which panes render.
Intent handlers, per-feature effects and per-pane state belong in the pane's own module or hook, not
accreted onto the route body. What the route does render itself is its page's structure (the frame,
the splits and panes, the columns and the scroll regions), which
[Page Structure Belongs to the Route](../../ui/components/page-structure.md) argues.

```tsx
// Disallowed: the route fetches and holds the sessions pane's state, so it grows with every pane it
// renders.
const ItemProfile: FC<Route.ComponentProps> = ({ loaderData }) => {
  const [sessions, setSessions] = useState<readonly SessionView[]>([]);
  useEffect(() => {
    void fetchItemSessions(loaderData.item.id).then(setSessions);
  }, [loaderData.item.id]);
  return (
    <ItemLayout>
      <ItemHeader item={loaderData.item} />
      <ItemBehaviorPane itemId={loaderData.item.id} />
      <ItemSessionsList sessions={sessions} />
    </ItemLayout>
  );
};

// Correct: the route decides what appears; each pane fetches and manages its own concern.
const ItemProfile: FC<Route.ComponentProps> = ({ loaderData }) => (
  <ItemLayout>
    <ItemHeader item={loaderData.item} />
    <ItemBehaviorPane itemId={loaderData.item.id} />
    <ItemSessionsPane itemId={loaderData.item.id} />
  </ItemLayout>
);

export default ItemProfile;
```

## A Typography Component Owns Its Formatting

Extracting text presentation is one of the most common decompositions, and the one most often
stopped halfway. The half-done version produces a styled span (`EmphasisText`, `MutedText`) that
takes `children` and applies a type scale. The formatting then stays where it was, repeated at every
call site, which is the duplication the extraction was supposed to remove.

The finished version takes the **domain object** and formats it internally, so a call site hands
over the object and nothing else:

```tsx
export const InvoicePriceText: FC<InvoicePriceTextProps> = ({ invoice, ...props }) => {
  const { locale } = useLocale();
  return (
    <EmphasisText {...props}>{formatPrice(locale, invoice.total, invoice.currency)}</EmphasisText>
  );
};

// Correct: one component per formatted value owns the format call and what it needs to make it,
// so the call site passes the invoice.
const InvoiceSummary: FC<InvoiceSummaryProps> = ({ invoice }) => (
  <InvoicePriceText invoice={invoice} />
);

// Disallowed: the format call — and the locale it needs — moves to the call site, and every other
// call site repeats both.
const InvoiceSummary: FC<InvoiceSummaryProps> = ({ invoice }) => {
  const { locale } = useLocale();
  return <EmphasisText>{formatPrice(locale, invoice.total, invoice.currency)}</EmphasisText>;
};
```

The locale is what makes the difference concrete rather than stylistic. A caller that must hand over
a pre-formatted string first has to obtain the locale, so the styled-span form propagates a second
dependency to every screen the value appears on, and a change to how prices render becomes a sweep
instead of an edit.

Name the component for the value it renders (`InvoicePriceText`, `CreditCardExpiryText`) and derive
its props from the base primitive with `children` removed, since the component supplies them:

```tsx
export interface InvoicePriceTextProps extends Omit<EmphasisTextProps, 'children'> {
  readonly invoice: Invoice;
}
```

The base primitives are not what the finished version replaces. `EmphasisText` and `MutedText`
remain as the styling layer the value components compose over, and they keep taking `children`,
because a heading or a sentence has no domain object behind it. What the rule refuses is stopping at
them for a value that does.

## The Signals to Split a Component

Any one of these on an existing component is the signal to split it rather than extend it:

1. A new `useEffect` arriving on a component that already has unrelated effects
2. A render body with multiple early-`return` branches each carrying real markup
3. A test file that has to mock more than one data source to render the component at all
4. Orchestration state (refs, busy flags, retry logic) sitting next to markup for several regions

## Applying the Convention

Like [Composition](./composition.md), this convention governs new components and deliberate
restructures. Do not sweep existing code as a side effect of unrelated work. When a component is
already being extended or rewritten, split it as part of that change. The convention does not reach
a test file: a `*.test.*` or `*.spec.*` file is outside it.
