---
description:
  'A callback whose only job is one state-setter call is written inline at its single site, never
  named and passed as a prop'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude', 'copilot']
    classifications: ['simplicity.redundancy']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/setter-callbacks.md -->

# Setter Callbacks

- **A callback whose only job is one state-setter call is written inline, as an arrow at the one
  site that uses it.**
- **Never declare a named function in a component body to hold one setter call and pass it as a
  prop.**
- **Where the receiving prop's parameters match the setter's, pass the setter itself.**
- **A named callback is right where it does more than call a setter, or is used at more than one
  site.**

```tsx
const [isOpen, setIsOpen] = useState(false);

// Disallowed: the name restates the one call it holds, and a reader opens it to learn that.
const openPanel = (): void => setIsOpen(true);
<Panel onOpen={openPanel} />;

// Correct: the call sits at the site that needs it.
<Panel onOpen={() => setIsOpen(true)} />;

// Correct: `onToggle` takes the boolean the setter takes, so the setter is the prop.
<Panel onToggle={setIsOpen} />;
```
