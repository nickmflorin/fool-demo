<!-- Rule-sync: bc37e9b1d789 -->

# Data Fetching Placement

Data a route renders is loaded in its loader, a query an interaction starts loads on the client
through a keyed useSWR read of a resource route, useFetcher carries mutations and page data queried
on page load, and nothing is fetched in an effect.

## Content

Data needed to render belongs in the route's `loader`. Data a user interaction asks for is read on
the client, with `useSWR`, from a resource route. A mutation goes through a route action, with a
`Form` or `useFetcher`, and page data queried on page load is read with `useFetcher`, which
participates in the router's revalidation. Hand-rolling `fetch` inside a `useEffect` is disallowed:
it forfeits revalidation and error handling, and it guarantees a client-side waterfall that does not
even start until hydration finishes.

### What Belongs Here

This page sets where a route's data is fetched: in the loader for what renders, in a keyed `useSWR`
read for what an interaction asks for, and in `useFetcher` for page data queried on page load, with
a mutation sent through a route action.

### What Does Not

The neighboring subjects below have pages of their own:

- **How a loader, an action or a service sequences its awaits**:
  [Async Concurrency](../../async-concurrency.md)
- **Which fields a loader returns**: [Loader Payloads](./loader-payloads.md)
- **Where the side effect of an event runs**: [Event Side Effects](../effects/event-side-effects.md)
- **When an effect is warranted at all**: [Effect Last Resort](../effects/effect-last-resort.md)
- **What a resource route decides on the server**:
  [Server First](../../../architecture/server-first.md)
- **Where the browser's client for the resource routes lives**:
  [Frontend Source Layout](../../../monorepo/structure/apps/frontend/layout.md)

## A Query an Interaction Starts

A query an interaction starts is a read that fires after the user opens a dialog, a popover, a
select or a menu, or types. Its data is wanted only while the surface is open and visible, so it is
no part of what the route renders and has no place in the loader. It is read on the client, with
`useSWR`, from a resource route, through the app's typed resource client and never through `fetch`.
The kitchen's client is the one `apps/kitchen/app/resources/README.md` describes: a feature calls
the method for a route and reads a typed result.

`useFetcher` is the wrong tool for such a read on two counts. A fetcher's read is imperative, so
something has to call `load()`, and the only callers available are an event handler and an effect. A
fetcher's loaded data also joins the router's revalidation, which suits page data and reloads the
data of a surface that has since closed.

### The Declarative Read

The hook that owns the read takes an enabled flag and passes `useSWR` a `null` key until the data is
wanted. The key is built from the interaction's state, such as the surface's open flag or the typed
term, so the read follows that state the way a derived value follows its inputs. Opening the surface
starts the read and a new term starts a new one, with no call for a handler to forget.

```tsx
interface UseAssigneesQueryOptions {
  readonly isEnabled: boolean;
}

// Correct: the key is `null` until the popover is open, so the open flag alone starts the read, and
// neither a handler nor an effect calls anything.
const AssigneesKey = 'assignees';

const readAssignees = async (): Promise<readonly User[]> => {
  const result = await shopResources.getAssignees();
  if (result.error !== undefined) {
    throw result.error;
  }
  return result.data;
};

export const useAssigneesQuery = ({
  isEnabled,
}: UseAssigneesQueryOptions): SWRResponse<readonly User[], Error> =>
  useSWR(isEnabled ? AssigneesKey : null, readAssignees, {
    keepPreviousData: true,
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });

const AssigneePopover: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { data: assignees } = useAssigneesQuery({ isEnabled: isOpen });
  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <AssigneeList assignees={assignees} />
    </Popover>
  );
};
```

A `load()` called from an event handler ties the read to one call site: every surface that shows the
same data repeats the call.

```tsx
// Disallowed: the handler starts the read, so every surface that shows the assignees repeats the
// call, and two of them open together load the list twice.
const AssigneePopover: FC = () => {
  const { data, load } = useFetcher<AssigneesResult>();
  const handleOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      void load(AssigneesResourcePath);
    }
  };
  return (
    <Popover onOpenChange={handleOpenChange}>
      <AssigneeList assignees={data?.assignees} />
    </Popover>
  );
};

// Correct: the open flag keys the read, so the handler only records the state.
const AssigneePopover: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { data: assignees } = useAssigneesQuery({ isEnabled: isOpen });
  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <AssigneeList assignees={assignees} />
    </Popover>
  );
};
```

An effect that calls `load()` when a flag turns true is the relay
[Event Side Effects](../effects/event-side-effects.md) disallows, and it is an effect used as
control flow, which [Effect Last Resort](../effects/effect-last-resort.md) disallows.

```tsx
// Disallowed: the handler sets a flag, and an effect starts the read from the flag.
const AssigneePopover: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { data, load } = useFetcher<AssigneesResult>();
  useEffect(() => {
    if (isOpen) {
      void load(AssigneesResourcePath);
    }
  }, [isOpen, load]);
  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <AssigneeList assignees={data?.assignees} />
    </Popover>
  );
};

// Correct: the open flag keys the read, so no effect runs.
const AssigneePopover: FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const { data: assignees } = useAssigneesQuery({ isEnabled: isOpen });
  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <AssigneeList assignees={assignees} />
    </Popover>
  );
};
```

### The Shared Cache Key

`useSWR` stores each answer under its key, so two consumers that pass the same key share one cache
entry, and their reads that start together are one request. A read therefore has one key, declared
once in the module of the hook that owns the read, and every consumer calls that hook. A consumer
that reads the same route under a key of its own fetches the value a second time, which
[Async Concurrency](../../async-concurrency.md) rules out for a value several places need. A key
that carries an argument is a tuple of the read's name and the argument, such as
`['order-search', term]`, so each argument has an entry of its own.

```tsx
interface AssigneeMenuProps {
  readonly isOpen: boolean;
}

// Disallowed: the menu reads the same route under a key of its own, so the popover and the menu
// each fetch the list.
const AssigneeMenu: FC<AssigneeMenuProps> = ({ isOpen }) => {
  const { data: assignees } = useSWR(isOpen ? 'assignee-menu' : null, readAssignees);
  return <AssigneeMenuItems assignees={assignees} />;
};

// Correct: the menu calls the hook that owns the read, so it shares the popover's cache entry.
const AssigneeMenu: FC<AssigneeMenuProps> = ({ isOpen }) => {
  const { data: assignees } = useAssigneesQuery({ isEnabled: isOpen });
  return <AssigneeMenuItems assignees={assignees} />;
};
```

### The `useSWR` Options

The hook passes `useSWR` three options, each chosen for a read that follows an interaction:

| Option               | Value   | Reason                                                                                   |
| -------------------- | ------- | ---------------------------------------------------------------------------------------- |
| `keepPreviousData`   | `true`  | The previous answer stays on screen while the next key's answer loads                    |
| `revalidateOnFocus`  | `false` | The interaction's state decides when the read runs, and the window's focus is no part    |
| `shouldRetryOnError` | `false` | The resource client returns a typed failure, and a client keeps no retry loop of its own |

### The Resource Route

The resource route computes the answer on the server, and the answer's values reach the component as
sent, per [Server First](../../../architecture/server-first.md). One interaction's query is one
request to one resource route, and the hook derives no fact from the answer and filters and joins
nothing. A hook that narrows a wider payload on the client has moved a decision the server owns into
the browser.
