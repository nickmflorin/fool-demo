---
description:
  'Which module a chunk may ride in: anything invisible at first paint loads lazily, a trigger and
  its floating panel are separate files, a deferred panel is preloaded on intent, and nothing small
  or visible is split'
paths:
  - '**/*.tsx'
select:
  acts: ['plan', 'design-document']
  exclude: ['<spec-file>']
  design-units: ['code-block', 'tree']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['performance.bundle']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/performance/bundle-splitting.md -->

# Bundle Splitting

This rule owns which module a chunk may ride in. The mechanics belong to
`docs/wiki/practices/code-quality/react/performance/lazy-loaded-components.md` (`lazy()` behind a
`<Suspense>` fallback) and
`docs/wiki/practices/code-quality/code-organization/browser-bundle-imports.md` (the barrel-import
ban).

## Anything Invisible at First Paint Loads Lazily

- **Dialogs, drawers, collapsed panels and non-default tabs are not on screen, so their code is not
  in the first chunk, and a chart or an editor inside one is the costliest case.**
- **A library reached only from a handler is imported inside the handler.**

```tsx
// Disallowed: the workbook writer is imported at module scope, so it rides in the page's first
// chunk although nothing calls it until the export is clicked.
import { writeWorkbook } from '~/lib/export/workbook';

// Correct: the workbook writer is fetched when the export is clicked, not when the page loads.
const handleExport = async () => {
  const { writeWorkbook } = await import('~/lib/export/workbook');
  writeWorkbook(rows);
};
```

## A Trigger and Its Floating Panel Are Separate Files

- **The button ships with the page; the dialog, popover or drawer it opens is deferred.**
- **A trigger that imports its panel at module scope defeats the split, because the panel is then in
  the trigger's chunk however it is rendered.**

```tsx
// Disallowed: the trigger imports its dialog at module scope, so the dialog sits in the trigger's
// chunk however the page renders it.
import { ExportDialog } from './ExportDialog';

// Correct: the trigger reaches its dialog through `lazy()`, so the code is fetched on first open.
const ExportDialog = lazy(() =>
  import('./ExportDialog').then(module => ({ default: module.ExportDialog })),
);
```

## A Deferred Panel Is Preloaded on Intent

- **A trigger whose panel is behind `lazy()` starts the panel's import on intent: `onFocus`, and
  `onPointerEnter` or `onPointerDown`, on the trigger itself.**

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

// Disallowed: nothing is fetched until the click, so the reader waits through the chunk's round
// trip after asking for the dialog.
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

// Correct: the pointer or the focus reaching the button starts the fetch, so the chunk is usually
// in hand by the click.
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

- **The `lazy()` factory and the preload share one module-scope promise, so the chunk is requested
  once whichever runs first.**
- **The promise is cleared on rejection, so a later preload asks again.**
- **The preload discards its own rejection.** The render path reports a real failure when the panel
  renders.
- **Write no `typeof window` guard.** A DOM event handler never runs on the server.
- **Never preload in an effect or at module scope.** The chunk is then fetched on every visit, and
  the split buys nothing.

## Do Not Split the Small or the Visible

- **A chunk must be worth its own round trip.**
- **Never split a component that renders on first paint, or one smaller than the request that
  fetches it.**

```tsx
// Disallowed: the item header renders on first paint, so splitting it delays that paint by a
// round trip.
const ItemHeader = lazy(() =>
  import('./ItemHeader').then(module => ({ default: module.ItemHeader })),
);

// Correct: the item header ships in the page's chunk, because the first paint needs it.
import { ItemHeader } from './ItemHeader';
```
