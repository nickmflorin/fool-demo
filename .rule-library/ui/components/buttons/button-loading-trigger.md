---
description:
  'A button shows a loading state only while the action its own click started is in progress'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['ux.feedback', 'correctness.react']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/ui/components/buttons/button-loading-trigger.md -->

# Button Loading Trigger

## A Button Loads Only for the Action Its Own Click Started

A button shows a loading state only while the action its own click started is in progress: never
before it is clicked, never for another control's action or a navigation it did not start, and never
for a revalidation that follows a submission it did not make.
`docs/wiki/practices/code-quality/react/component-independence.md` covers where a button's pending
state lives, `docs/wiki/practices/code-quality/react/loading-presence-emptiness.md` covers what
shows while a route's data loads, and
`.rule-library/ui/components/buttons/button-size-when-loading.md` covers how the loading state
looks.

- **A fetcher only this button submits through** is read whole, keyed or not: its `state`, the
  revalidation that follows the button's own submission included, is the button's action. A fetcher
  keyed so that only this button submits through it falls under this bullet.
- **A shared fetcher**, one another submission goes through, is narrowed to this button's
  submission: its `formData` carrying a field only this button submits. A submission is another's
  where a different control submits through the same key, or where an earlier submission, such as
  the one that rendered the button, settles on the same fetcher.
- **The router's navigation** is narrowed to a navigation this button's click started: a mark the
  click sets, which clears when that navigation settles. `useNavigation().state` is never read
  whole.
- **Every control the same condition gates** reads the narrowed condition, never the shared state: a
  sibling Cancel's `disabled`, and a dialog's `onOpenChange` guard.

```tsx
const fetcher = useFetcher({ key: sessionFetcherKey(roomName) });

// Disallowed: the fetcher's earlier submission rendered this dialog, so the confirm spins while the
// router revalidates after a submission the confirm never made.
const isEnding = fetcher.state !== 'idle';

// Correct: only the confirm submits `EndField`, so the condition holds for its submission alone.
const isEnding = fetcher.formData?.has(EndField) ?? false;
```

```tsx
// Disallowed: Cancel and the close guard read the shared state, so they stay locked while a
// revalidation the confirm never started settles.
<Dialog
  onOpenChange={next => {
    if (fetcher.state === 'idle') {
      setOpen(next);
    }
  }}
  open={open}
>
  <Button disabled={fetcher.state !== 'idle'} onClick={() => setOpen(false)}>
    Cancel
  </Button>
  <Button isLoading={isEnding} onClick={endSession}>
    End it
  </Button>
</Dialog>

// Correct: the confirm, Cancel and the close guard read the one narrowed condition.
<Dialog
  onOpenChange={next => {
    if (!isEnding) {
      setOpen(next);
    }
  }}
  open={open}
>
  <Button disabled={isEnding} onClick={() => setOpen(false)}>
    Cancel
  </Button>
  <Button isLoading={isEnding} onClick={endSession}>
    End it
  </Button>
</Dialog>
```

```tsx
// Disallowed: any navigation on the page spins the button, a sidebar link's included.
const OpenReportButton: FC<OpenReportButtonProps> = ({ reportPath }) => {
  const navigate = useNavigate();
  const navigation = useNavigation();
  return (
    <Button isLoading={navigation.state !== 'idle'} onClick={() => void navigate(reportPath)}>
      Open the report
    </Button>
  );
};

// Correct: the click sets the mark, and the navigation it started clears it when it settles.
const OpenReportButton: FC<OpenReportButtonProps> = ({ reportPath }) => {
  const navigate = useNavigate();
  const [isOpening, setIsOpening] = useState(false);
  const open = async () => {
    setIsOpening(true);
    try {
      await navigate(reportPath);
    } finally {
      setIsOpening(false);
    }
  };
  return (
    <Button isLoading={isOpening} onClick={() => void open()}>
      Open the report
    </Button>
  );
};
```
