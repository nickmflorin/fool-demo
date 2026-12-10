---
description:
  'Decompose React UI by zones of responsibility; small pieces that access their own data and
  assemble upwards, never god components'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['architecture.components']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/decomposition.md -->

# Decomposition

Split UI and hooks by **zones of responsibility**. A zone is one coherent concern: one data source
plus the UI that renders it, one interaction flow plus the state that drives it, one visual region
plus its layout. Each zone gets its own unit (a component, a hook, or a component-and-hook pair) and
the parent's job shrinks to assembly: choosing which zones render, and arranging them. Pieces access
their own data sources and assemble **upwards**; never write a god component that fetches
everything, holds every piece of state and renders every branch.

## Hooks Own Orchestration, Components Own Markup

- **A component that mixes fetch, effect and state orchestration with several render branches is two
  zones fused.**
- **Extract a `useXyz` hook that owns the lifecycle of what the component's interaction starts (a
  submission, an upload, a socket) and returns a discriminated state the component merely renders.**
- **Data the route renders is the loader's, and its loading and error states are its boundaries'.**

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

## One Render Branch, One Component

- **When a component `if`/`return`s structurally different trees (a file picker, a progress bar, an
  error card, the finished view), give each branch that carries real content its own named
  component**, and let the parent switch between them. One component per branch is the
  rendering-side twin of "boolean props select state, never identity" in
  `docs/wiki/practices/code-quality/react/boolean-props.md`.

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

## Data Access Stays With Its Consumer

- **The unit that renders a piece of data is the unit that obtains it**: its own hook, its own
  fetcher, its own slice of a loader's return.
- **Never funnel every source through one parent that fetches on behalf of children it otherwise
  ignores.**
- **Siblings that genuinely share state are the exception**, and the answer there is a provider
  rather than a fetching parent, per `docs/wiki/practices/code-quality/react/composition.md`.

## Route Components Are Assemblers

- **A route module's default export reads as a table of contents**: guards first, then which panes
  render.
- **Intent handlers, per-feature effects and per-pane state belong in the pane's own module or
  hook**, never accreted onto the route body.
- **The page's structure (its frame, splits, panes, columns and scroll regions) is the route's to
  render**, per `docs/wiki/practices/ui/components/page-structure.md`.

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

- **When text presentation is extracted, the unit that results takes the domain object and formats
  it internally.** A component that accepts an already-formatted string is a styled span.
- **Name the component for the value it renders (`InvoicePriceText`, `CreditCardExpiryText`) and
  derive its props from the base primitive without `children`**, since the component supplies them.
- **The base primitives (`EmphasisText`, `MutedText`) stay the styling layer these compose over and
  keep taking `children`.** Stopping at them is refused only for a value that has a domain object
  behind it.

```tsx
export interface InvoicePriceTextProps extends Omit<EmphasisTextProps, 'children'> {
  readonly invoice: Invoice;
}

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

// Disallowed: the format call, and the locale it needs, moves to the call site, and every other
// call site repeats both.
const InvoiceSummary: FC<InvoiceSummaryProps> = ({ invoice }) => {
  const { locale } = useLocale();
  return <EmphasisText>{formatPrice(locale, invoice.total, invoice.currency)}</EmphasisText>;
};
```

## The Signals to Split

Any one of these on an existing component means split it rather than extend it:

1. **A new `useEffect` arriving on a component that already has unrelated effects is a signal to
   split.**
2. **A render body with multiple early-`return` branches each carrying real markup is a signal to
   split.**
3. **A test file that has to mock more than one data source to render the component at all is a
   signal to split.**
4. **Orchestration state (refs, busy flags, retry logic) sitting next to markup for several regions
   is a signal to split.**
