---
applyTo: 'apps/pantry-console/**/*.ts,apps/pantry-console/**/*.tsx,apps/pantry-console/**/*.mts,apps/pantry-console/**/*.cts,packages/auth/**/*.ts,packages/auth/**/*.tsx,packages/auth/**/*.mts,packages/auth/**/*.cts,packages/cms/**/*.ts,packages/cms/**/*.tsx,packages/cms/**/*.mts,packages/cms/**/*.cts,apps/kitchen/**/*.ts,apps/kitchen/**/*.tsx,apps/kitchen/**/*.mts,apps/kitchen/**/*.cts,apps/cookbook/**/*.ts,apps/cookbook/**/*.tsx,apps/cookbook/**/*.mts,apps/cookbook/**/*.cts,ui/**/*.ts,ui/**/*.tsx,ui/**/*.mts,ui/**/*.cts,**/*.tsx'
description:
  'Data a route renders is loaded in its loader, a query an interaction starts loads on the client
  through a keyed useSWR read of a resource route, useFetcher carries mutations and page data
  queried on page load, and nothing is fetched in an effect'
---

<!-- Generated from .rule-library/code-quality/react/performance/data-fetching-placement.md by `yarn rules:build` — edit the library file, never this one -->

# Fetch in Loaders; Query on Interaction With `useSWR`; Mutate and Poll With `useFetcher`

- **Load data needed to render in the route's `loader`.**
- **Load the data a user interaction asks for on the client, with `useSWR`, from a resource route**,
  as _A Query an Interaction Starts_ sets out.
- **Send a mutation through a route action, with a `Form` or `useFetcher`, and read page data
  queried on page load with `useFetcher`**, which participates in revalidation.
- **Never read with `useFetcher` the data a dialog, a popover or another surface does not need until
  it is open and visible.**
- **Never hand-roll `fetch` inside a `useEffect`**: it forfeits revalidation and error handling, and
  starts a client-side waterfall only after hydration.

## A Query an Interaction Starts

A query an interaction starts is a read that fires after the user opens a dialog, a popover, a
select or a menu, or types.

- **The query loads its data on the client, with `useSWR`, from a resource route.**
- **The read goes through the app's typed resource client, never through `fetch`.** The client lives
  in `resources/`, with one typed method per resource route, per
  `docs/wiki/practices/monorepo/structure/apps/frontend/layout.md`.
- **A hook named for the read owns the `useSWR` call**, and a component calls the hook.

### The Declarative Read

- **The hook takes an enabled flag, and passes `useSWR` a `null` key until the data is wanted.**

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

- **The key is built from the interaction's state**, such as the surface's open flag or the typed
  term, so a change of that state starts the read.
- **No event handler calls an imperative `load()`**, a `fetcher.load()` in `onOpenChange` included.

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

- **No effect calls `fetcher.load()` either.** A handler that sets state so that an effect starts
  the read is the relay `docs/wiki/practices/code-quality/react/effects/event-side-effects.md`
  disallows, and that effect is control flow, which
  `docs/wiki/practices/code-quality/react/effects/effect-last-resort.md` disallows.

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

- **A read has one key, declared once in the module of the hook that owns the read.**
- **A key that carries an argument is a tuple of the read's name and the argument**, such as
  `['order-search', term]`.
- **Every consumer of the read calls that hook**, so all of them share one cache entry, and reads
  that start together are one request.
- **A value several surfaces need is one read**, per
  `docs/wiki/practices/code-quality/async-concurrency.md`: no consumer reads it again under a key of
  its own.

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

The hook passes `useSWR` three options:

| Option               | Value   | Effect                                                                |
| -------------------- | ------- | --------------------------------------------------------------------- |
| `keepPreviousData`   | `true`  | The previous answer stays on screen while the next key's answer loads |
| `revalidateOnFocus`  | `false` | The read follows the interaction's state, never the window's focus    |
| `shouldRetryOnError` | `false` | The hook reports the failure the client returned, and nothing retries |

### The Resource Route

- **The resource route computes the answer on the server, and the answer's values reach the
  component as sent**, per `docs/wiki/practices/architecture/server-first.md`.
- **One interaction's query is one request to one resource route.**
- **The hook derives no fact from the answer, and filters and joins nothing.**
