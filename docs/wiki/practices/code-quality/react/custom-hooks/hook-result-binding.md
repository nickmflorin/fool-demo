<!-- Rule-sync: a3d899ecfa13 -->

# A Hook's Result Is Bound Before It Is Used

A hook call's result is bound to a variable and used through that name, and a hook call never sits
inside another expression.

## Content

A hook call is a call of an identifier `use` followed by a capital letter or a digit, of the
identifier `use` itself, or of a member such as `React.useState`. Such a call sits in one of four
positions: a variable declarator's initializer, destructuring included; an expression statement; the
returned value or arrow body of a wrapper; or the right side of an assignment. Anywhere else it is
consumed inline, as the test of a conditional, an operand of a logical or unary expression, a JSX
child or attribute value, a call argument, a template-literal piece, or the object of a member
access.

### What Belongs Here

This page sets where a hook call may sit in the code that calls it, and that its result is reached
through a name.

### What Does Not

Two neighboring subjects have pages of their own:

- **Reading a member of any call's result, a hook's included**:
  [Destructuring Member Reads](../../style/destructuring/destructuring-member-reads.md)
- **The identity of a function a custom hook returns**:
  [Hook Callback Stability](./hook-callback-stability.md)

## Why a Hook Call Stands as a Statement

A hook call is bound for four reasons:

- **The call order is visible**: React matches each hook call to its state by the order the calls
  run in, so each call written as its own statement is one a reader can see and check against the
  rules of hooks.
- **The result is named**: the variable states what the result is, so the JSX or the expression that
  uses it reads as plain logic rather than as a call to decode.
- **No call looks conditional**: a hook call inside a ternary or behind `&&` reads as a hook called
  on one branch only, even where every render calls it, and a reader has to prove otherwise.
- **A linter can check it**: the four admitted positions are syntactic, so the ESLint rule
  `larder/hook-result-binding` flags every other position without judging intent.

The cost is one line per call. A component that consumed three hooks inline gains three
declarations, and each one names a value the render already depended on.

```tsx
// Correct: the hook's result is bound, and the JSX reads the name.
const StatusBadge: FC = () => {
  const isOnline = useIsOnline();
  return <span>{isOnline ? 'online' : 'offline'}</span>;
};

// Disallowed: the hook call is the test of a conditional inside the JSX, so it reads as a hook
// called on one branch.
const StatusBadge: FC = () => <span>{useIsOnline() ? 'online' : 'offline'}</span>;
```

## The Positions That Consume a Call Inline

An attribute value and a member access are the two inline positions a reader meets most, and each
has its bound form.

### An Attribute Value

A hook call passed straight into a prop hides a call among the props, where a reader scanning the
component's statements for its hooks does not find it:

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

### A Member Access

Binding a member read off a hook call is the case
[Destructuring Member Reads](../../style/destructuring/destructuring-member-reads.md) already rules
out for every call, and the two rules agree on the fix: the call is destructured.

```typescript
// Correct: the member is destructured from the call.
const { search } = useLocation();

// Disallowed: the member is read off the call inline.
const search = useLocation().search;
```

## A Wrapper Hook Returns the Call It Wraps

A thin wrapper hook returns another hook's result directly, because a return is one of the four
positions and binding the result first would add a name that says nothing the wrapper's own name
does not:

```typescript
// Correct: the wrapper's body is the hook call itself.
const useAccount = () => useSession();

// Disallowed: the wrapper reads a member off the call it returns.
const useAccountName = () => useSession().name;
```

## Code Written Before the Rule

Existing code that consumes a hook inline converts when a change edits it, never in a sweep.
