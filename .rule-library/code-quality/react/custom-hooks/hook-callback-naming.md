---
description:
  'A function a hook returns or a context publishes is named with a verb for what calling it does,
  never onX'
paths:
  - '<react-workspace>/**/*.<typescript>'
select:
  acts: ['design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/custom-hooks/hook-callback-naming.md -->

# A Returned Callback Is Named for What It Does

A function a hook returns is named with the verb for what calling it does (`dismiss`, `retry`,
`selectPlan`), never `onX`.

- **Reserve the `onX` form for a callback prop the child invokes when its own X happens, and for a
  callback parameter a hook invokes when its own X happens.**
- **Name a function a context publishes with the verb form too.**

```tsx
// Disallowed: the consumer calls this to discard the draft; nothing calls it "on" a discard.
const { onDiscard } = useDraft(noteId);

// Correct: the hook returns the action, named for what calling it does.
const { discard } = useDraft(noteId);

// Correct: the dialog invokes this prop when its own discard happens, so the `on` form fits.
<DiscardDraftDialog onDiscard={discard} />;
```
