---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts'
description:
  'A hook call is bound to a variable and its result used through that name, never consumed inline
  inside another expression'
excludeAgent: 'code-review'
---

<!-- Generated from .rule-library/code-quality/react/custom-hooks/hook-result-binding.md by `yarn rules:build` — edit the library file, never this one -->

# A Hook's Result Is Bound Before It Is Used

A hook call's result is bound to a variable and used through that name. A hook call is a call of an
identifier `use` followed by a capital letter or a digit, of the identifier `use` itself, or of a
member such as `React.useState`.

- **A hook call sits in one of four positions**: a variable declarator's initializer, destructuring
  included; an expression statement; the returned value or arrow body of a wrapper; or the right
  side of an assignment.
- **A hook call never sits inside another expression**: the test of a conditional, an operand of a
  logical or unary expression, a JSX child or attribute value, a call argument, a template-literal
  piece, or the object of a member access.

```tsx
// Correct: the hook's result is bound, and the JSX reads the name.
const StatusBadge: FC = () => {
  const isOnline = useIsOnline();
  return <span>{isOnline ? 'online' : 'offline'}</span>;
};

// Disallowed: the hook call is the test of a conditional inside the JSX.
const StatusBadge: FC = () => <span>{useIsOnline() ? 'online' : 'offline'}</span>;
```

```tsx
// Correct: the deferred value is bound, then passed as the attribute.
const OrderDetail: FC<OrderDetailProps> = ({ detail }) => {
  const deferredDetail = useDeferredValue(detail);
  return <Await resolve={deferredDetail}>{renderDetail}</Await>;
};

// Disallowed: the hook call is an attribute value.
const OrderDetail: FC<OrderDetailProps> = ({ detail }) => (
  <Await resolve={useDeferredValue(detail)}>{renderDetail}</Await>
);
```

```typescript
// Correct: the member is destructured from the call.
const { search } = useLocation();

// Disallowed: the member is read off the call inline.
const search = useLocation().search;
```

A thin wrapper hook returns another hook's result directly, because the return is one of the four
positions:

```typescript
// Correct: the wrapper's body is the hook call itself.
const useAccount = () => useSession();

// Disallowed: the wrapper reads a member off the call it returns.
const useAccountName = () => useSession().name;
```
