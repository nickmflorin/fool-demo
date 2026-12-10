---
description: "A component's rest props are named props, whatever they are spread onto"
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['simplicity.naming']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/rest-props.md -->

# Rest Props

- **A component's rest props are named `props`, whatever they are spread onto.**
- **The rest is never named for the component, the child or the role it plays**: `...message`,
  `...button`, `...rest`, `...other`.

```tsx
// Correct: the rest is `props`, and the body shows only what the component adds.
export const ErrorBoundaryMessage: FC<ErrorBoundaryMessageProps> = ({
  actions,
  error,
  isRetrying,
  ...props
}) => <UserMessage status='error' {...props} actions={actions} occurrence={error} />;

// Disallowed: the name claims these are the message's props, which is true of one spread today and
// of nothing once a second child receives any of them.
export const ErrorBoundaryMessage: FC<ErrorBoundaryMessageProps> = ({
  actions,
  error,
  isRetrying,
  ...message
}) => <UserMessage status='error' {...message} actions={actions} occurrence={error} />;
```

- **A component has one rest.**
- **A component that sends its props to two children names the props it consumes and passes the
  remainder as `props` to the one that takes it**, and the other child receives the named props it
  was written for.
