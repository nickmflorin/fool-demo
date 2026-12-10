<!-- Rule-sync: 7a0486fd6689 -->

# Button Loading Trigger

## A Button Loads Only for the Action Its Own Click Started

A button shows a loading state only while the action its own click started is in progress: never
before it is clicked, never for another control's action or a navigation it did not start, and never
for a revalidation that follows a submission it did not make. A spinner is a claim about cause: the
reader pressed something, and the spinner answers that the press landed and its work is under way. A
button that spins for any other reason answers a question nobody asked, and because `isLoading` also
stops its clicks, the button is locked out for work it has nothing to do with. This page's rule does
not reach a test file: a `*.test.*` or `*.spec.*` file is outside it.

The router's shared state is where the claim goes wrong, because React Router reports more than one
action through the same value:

- **A fetcher revalidates after every submission.** Once an action settles, the router reloads the
  page's loaders, and the fetcher that submitted stays out of `idle` until they finish, so its
  `state` covers the submission and the reload that follows it.
- **A fetcher another submission goes through is shared.** Every `useFetcher` call with the same key
  reads the same fetcher, so a component reading `state` sees every submission made through that
  key, and an earlier submission, such as the one that rendered the button, settles on the same
  fetcher the button reads. A key alone shares nothing: a fetcher keyed so that only one button
  submits through it carries that button's submissions and no other.
- **`useNavigation()` is the whole page's navigation.** A sidebar link, a redirect from an action
  and a search-param write all move it.

[Component Independence](../../../code-quality/react/component-independence.md) covers where a
button's pending state lives, and why the button rather than its parent owns it. What shows while a
route's own data loads is a different question, answered by a boundary rather than a button, and
[Loading, Presence and Emptiness](../../../code-quality/react/loading-presence-emptiness.md) covers
it. [Button Size When Loading](./button-size-when-loading.md) covers how the loading state looks
without moving the layout.

### Narrowing a Shared Fetcher to the Button's Submission

Take a dialog that one submission opens and a second submission confirms, both through one keyed
fetcher. The first submission's action returns, the dialog renders, and the router starts
revalidating the page's loaders on that fetcher. A confirm reading `fetcher.state !== 'idle'` is
already spinning when the dialog appears, and keeps spinning for as long as the loaders take, which
can be seconds, before the reader has touched it.

```tsx
const fetcher = useFetcher({ key: sessionFetcherKey(roomName) });

// Disallowed: the fetcher's earlier submission rendered this dialog, so the confirm spins while the
// router revalidates after a submission the confirm never made.
const isEnding = fetcher.state !== 'idle';

// Correct: only the confirm submits `EndField`, so the condition holds for its submission alone.
const isEnding = fetcher.formData?.has(EndField) ?? false;
```

The fix narrows the shared value to the button's own action rather than ceasing to read it.
`formData` is the narrowing a fetcher already offers: it holds the submission in flight and stays
set through the revalidation that submission triggers, so a field only the confirm submits makes the
condition true for the confirm's own submission and its reload, and false for every other. A fetcher
only one button ever submits through needs no narrowing, keyed or not, because its whole `state` is
already that button's action, revalidation included: a cancel button whose fetcher is keyed per
subscription, with nothing else submitting through that key, reads `state` whole. The narrowing is
owed exactly where another submission goes through the fetcher, whether a different control
submitting through the same key or an earlier submission settling on it.

### Narrowing a Navigation to the Button's Click

A navigation has no `formData` to narrow by, so the button records its own: a mark its click sets,
which clears when the navigation it started settles. In framework mode `navigate` returns a promise
that settles with the navigation, which gives the mark its end without an effect:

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

### Every Gated Control Reads the Narrowed Condition

The condition that decides whether the action is running gates more than the button: a sibling
Cancel's `disabled`, and a dialog's `onOpenChange` guard against closing mid-action. A confirm that
narrows while its Cancel still reads `fetcher.state` stops spinning and leaves the reader unable to
back out anyway, so the condition is computed once and every control reads that one value:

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
