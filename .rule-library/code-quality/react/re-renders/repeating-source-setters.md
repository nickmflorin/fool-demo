---
description:
  'A setter fed by a source that repeats its message returns the current state when the message
  changes nothing'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  anticipates: ['**/use-*.ts']
enforcement:
  - type: 'review'
    'on': ['production']
    reviewers: ['claude']
    classifications: ['performance.render']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/repeating-source-setters.md -->

# A Setter Keeps the Current State When a Repeated Message Changes Nothing

A setter fed by a source that repeats its message returns the current state from its updater when
the message changes nothing, so React skips the render instead of rendering an equal new object.

- **Return the current state from the updater when a repeated message changes nothing, so React
  skips the render instead of rendering an equal new object.**

```tsx
interface StatusMessage {
  readonly reason: string;
  readonly status: Status;
}

// Disallowed: each repeated message sets a new object, so the component re-renders for every
// message, whether or not the status changed.
const handleStatusMessage = (message: StatusMessage) => {
  setStatus({ reason: message.reason, status: message.status });
};

// Correct: the updater returns the current value when the message changes nothing, so React skips
// the render.
const handleStatusMessage = (message: StatusMessage) => {
  setStatus(curr =>
    curr?.status === message.status && curr.reason === message.reason
      ? curr
      : { reason: message.reason, status: message.status },
  );
};
```
