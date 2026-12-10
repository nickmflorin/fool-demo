<!-- Rule-sync: 1cb52362ae59 -->

# Bundle Splitting

This page decides which module a chunk is allowed to ride in.

## Content

[Lazy Loaded Components](./lazy-loaded-components.md) owns `lazy()` behind a `<Suspense>` fallback,
and [Browser Bundle Imports](../../code-organization/browser-bundle-imports.md) owns the
barrel-import ban. Those pages answer "how do I keep a chart out of the initial chunk".

The mechanics those pages own leave a placement question open, and placement is where the latency
actually goes. A component correctly wrapped in `lazy()` still costs a round trip on first paint if
it was visible all along. This page is the placement half.

### What Belongs Here

This page sets what loads lazily, how a trigger and its floating panel are split, when a deferred
chunk is preloaded, and what is too small or too visible to split. The rule does not reach a test
file: a `*.test.*` or `*.spec.*` file is outside it.

### What Does Not

Three neighboring subjects have pages of their own:

- **The splitting mechanics themselves**: [Lazy Loaded Components](./lazy-loaded-components.md)
- **Which region a request blocks**: [Loader Waterfalls](../../react-router/loader-waterfalls.md)
- **What the reader sees while a deferred region resolves**:
  [Stable Region Containers](../../../ui/design/layout-stability/stable-region-containers.md)

## Anything Invisible at First Paint Loads Lazily

Dialogs, drawers, collapsed panels and non-default tabs are not on screen, so their code has no
claim on the first chunk, and a chart or an editor inside one is the costliest case. Non-default
tabs are the entry that gets missed: a tab that is one click away feels present, and it is not.

A library reached only from a handler is imported inside the handler, so it is fetched on the
interaction that needs it:

```tsx
// Disallowed: the workbook writer is imported at module scope, so it rides in the page's first
// chunk although nothing calls it until the export is clicked.
import { writeWorkbook } from '~/lib/export/workbook';

const handleExport = () => {
  writeWorkbook(rows);
};

// Correct: the workbook writer is fetched when the export is clicked, not when the page loads.
const handleExport = async () => {
  const { writeWorkbook } = await import('~/lib/export/workbook');
  writeWorkbook(rows);
};
```

Every rule in this section is a convention new code adopts rather than a description of the current
bundles. A workspace carrying no `lazy()` or dynamic `import()` is legacy rather than precedent.

## A Trigger and Its Floating Panel Are Separate Files

A trigger, the button that opens a floating panel, ships with the page; the dialog, popover or
drawer it opens is deferred. A trigger that imports its panel at module scope defeats the split
entirely: the panel is in the trigger's chunk however it is rendered, and the `lazy()` wrapper
around it buys nothing.

```tsx
// Disallowed: the trigger imports its dialog at module scope, so the dialog sits in the trigger's
// chunk however the page renders it.
import { ExportDialog } from './ExportDialog';

const ExportButton: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Export</Button>
      {isOpen ? <ExportDialog onClose={() => setIsOpen(false)} /> : null}
    </>
  );
};

// Correct: the trigger reaches its dialog through `lazy()`, so the dialog's code is fetched the
// first time it opens.
const ExportDialog = lazy(() =>
  import('./ExportDialog').then(module => ({ default: module.ExportDialog })),
);

const ExportButton: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Export</Button>
      {isOpen ? (
        <Suspense fallback={null}>
          <ExportDialog onClose={() => setIsOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
};
```

The separate panel file is also why the one-component-per-file convention in
[Component Files and Folders](../../code-organization/component-files.md) matters more to bundle
splitting than elsewhere: two components in one file cannot be split apart, whatever the call site
does.

### A Deferred Panel Is Preloaded on Intent

Splitting a panel out of the first chunk does not remove its round trip; it moves it. Left alone,
the move lands in the worst place: the reader clicks, and only then does the browser ask for the
code the click needs. The reader's intent arrives earlier than the click. A pointer travelling onto
the button, or keyboard focus reaching it, precedes the press by long enough that a small chunk is
usually in hand by the time it lands, so the trigger starts the import on those events.

```tsx
type ExportDialogModule = typeof import('./ExportDialog');

let pending: Promise<ExportDialogModule> | undefined;

const loadExportDialog = (): Promise<ExportDialogModule> => {
  pending ??= import('./ExportDialog').catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
};

const preloadExportDialog = (): void => {
  void loadExportDialog().catch(() => undefined);
};

const ExportDialog = lazy(() =>
  loadExportDialog().then(module => ({ default: module.ExportDialog })),
);

// Disallowed: the preload runs on mount, so every visit fetches the dialog and the split buys
// nothing.
const ExportButton: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  useEffect(preloadExportDialog, []);
  return (
    <>
      <Button onClick={() => setIsOpen(true)}>Export</Button>
      {isOpen ? (
        <Suspense fallback={null}>
          <ExportDialog onClose={() => setIsOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
};

// Correct: the pointer or the focus reaching the button starts the fetch, so the chunk is usually
// in hand by the click, and a visit that never reaches the button never fetches it.
const ExportButton: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => setIsOpen(true)}
        onFocus={preloadExportDialog}
        onPointerEnter={preloadExportDialog}
      >
        Export
      </Button>
      {isOpen ? (
        <Suspense fallback={null}>
          <ExportDialog onClose={() => setIsOpen(false)} />
        </Suspense>
      ) : null}
    </>
  );
};
```

Four details of the module-scope load are deliberate:

- **One promise serves both callers.** The `lazy()` factory and the preload read the same `pending`,
  so a preload followed by a render requests the chunk once rather than racing two requests.
- **A rejection clears it.** A deploy rotates the hashed chunk names, so a page left open across one
  asks for a file that no longer exists. Clearing `pending` lets the next preload ask again. It buys
  back the preload alone, because `lazy()` caches a rejection its own factory saw.
- **The preload swallows its failure.** A speculative fetch that fails is nothing the reader needs
  to see; the render path asks again, for real, and reports what it gets.
- **No browser guard is needed.** A DOM event handler never runs during the server render, so a
  `typeof window` check around the import protects against nothing.

The disallowed form above shows the mistake on the other side. A preload that runs on mount, or at
module scope, fetches the panel for every reader who loads the page, which is exactly the cost the
split existed to avoid. Intent is the signal because it selects the readers who are about to need
the panel. A link to another route preloads through the router rather than by hand, as
[Loader Waterfalls](../../react-router/loader-waterfalls.md) sets out.

## Do Not Split the Small or the Visible

A chunk must be worth its own round trip. Splitting a component that renders on first paint delays
that paint by a network hop for no benefit, and splitting a component smaller than the request that
fetches it costs more than it saves.

```tsx
// Disallowed: the item header renders on first paint, so splitting it delays that paint by a
// round trip.
const ItemHeader = lazy(() =>
  import('./ItemHeader').then(module => ({ default: module.ItemHeader })),
);

// Correct: the item header ships in the page's chunk, because the first paint needs it.
import { ItemHeader } from './ItemHeader';
```

The question to ask is what the split buys measured against what the extra request costs. Where the
component is a few kilobytes of markup, the answer is nothing, and the split is churn that makes the
loading sequence harder to reason about. the Small or the Visible
