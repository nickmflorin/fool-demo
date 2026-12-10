---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'State that resets when something changes is stored relative to that thing, or its subtree is
  keyed, never reset by an effect'
---

<!-- Generated from .rule-library/code-quality/react/effects/effect-state-resets.md by `yarn rules:build` — edit the library file, never this one -->

# State That Resets Is Stored Relative to What Changed

State that must reset when something changes is stored **relative to that thing**, never reset by an
effect watching it.

- **Record the state against the value it belongs to.** A new value then finds no matching record,
  and the state reads as reset by construction.
- **Reset a whole subtree's worth of state by passing a `key` to the component holding it, never by
  clearing fields one at a time from an effect.** React then remounts the subtree.

```tsx
interface UsernameErrorProps {
  /**
   * The error the last save of the username returned, or null where it returned none.
   */
  readonly usernameError: null | string;
}

// Disallowed: renders once with the stale dismissal, then again after the effect clears it, and
// the two values disagree for one frame.
const UsernameError: FC<UsernameErrorProps> = ({ usernameError }) => {
  const [isErrorDismissed, setIsErrorDismissed] = useState(false);
  useEffect(() => {
    setIsErrorDismissed(false);
  }, [usernameError]);
  const visibleError = usernameError !== null && !isErrorDismissed ? usernameError : null;
  return <DismissibleError error={visibleError} onDismiss={() => setIsErrorDismissed(true)} />;
};

// Correct: the dismissal is recorded against the error it dismissed, so a new error is visible by
// construction and no effect is involved.
const UsernameError: FC<UsernameErrorProps> = ({ usernameError }) => {
  const [dismissedError, setDismissedError] = useState<null | string>(null);
  const visibleError = usernameError === dismissedError ? null : usernameError;
  return (
    <DismissibleError error={visibleError} onDismiss={() => setDismissedError(usernameError)} />
  );
};
```
