<!-- Rule-sync: 24ee4b5e8e68 -->

# Rest Props

A component's rest props are named `props`, whatever they are spread onto. The name is never taken
from the component, the child or the role the props play. The rule does not reach a test file: a
`*.test.*` or `*.spec.*` file is outside it.

## Content

A rest binding is the one name in a component that stands for everything the component did not
consume, so its name is read at every spread and by every reader who wants to know what reaches the
child. Naming it for the child it feeds looks informative and states a claim the code does not keep:
the props are those of the child only until a second child receives some of them, a wrapper is
inserted between the two, or the child is replaced. The binding keeps its name through all of that,
and a reader who trusts it is wrong.

The shared name also carries a convention. `props` is what [Prop Funneling](./prop-funneling.md) and
[The className Prop](./class-name.md) already write, so a reader who has met one wrapper has met
them all, and a search for `...props` finds every place a component forwards what it did not
consume.

### What Belongs Here

This page sets what the rest binding of a component's destructured parameters is called.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which props a wrapper exposes and how its interface is derived**:
  [Prop Funneling](./prop-funneling.md)
- **Whether the interface extends the root element's props**: [Root Props](./root-props.md)

## The Rest Is `props`

```tsx
// Correct: the rest is `props`, and the body shows only what the component adds.
export const ErrorBoundaryMessage: FC<ErrorBoundaryMessageProps> = ({
  actions,
  error,
  isRetrying,
  ...props
}) => <UserMessage status='error' {...props} actions={actions} occurrence={error} />;
```

```tsx
// Disallowed: the name claims these are the message's props, which is true of one spread today and
// of nothing once a second child receives any of them.
export const ErrorBoundaryMessage: FC<ErrorBoundaryMessageProps> = ({
  actions,
  error,
  isRetrying,
  ...message
}) => <UserMessage status='error' {...message} actions={actions} occurrence={error} />;
```

The names that are disallowed are the ones that read as a description: `...message`, `...button`,
`...rest` and `...other`. The last two are not wrong about the child, but they are a third spelling
of the same thing, and the cost of a convention is paid in the spellings that differ.

## A Component Has One Rest

A component that sends its props to two children has a choice to make rather than a second rest to
name. It consumes the props one child needs by name, passes the remainder as `props` to the child
that takes the rest, and hands the other child the named props it was written for. Two rests would
need two names, and the second name is where the convention would be lost.
