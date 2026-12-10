<!-- Rule-sync: 667d4e2d8ec2 -->

# A Context Publishes Values That Change at Different Rates Apart

A context publishes values that change at different rates through separate contexts.

## Content

A consumer of a context re-renders whenever the context's value changes identity, whichever member
it reads. A provider that memoizes one value holding a setting fixed for the session beside state
that changes many times a second therefore re-renders every reader of the setting at the rate of the
state, and no consumer can opt out from where it stands. Publishing the setting and the state
through separate contexts gives each reader a subscription that changes exactly when what it reads
does.

This is the producer's half of
[A Component Subscribes to the Coarsest Value Its Render Needs](./render-subscriptions.md): a
consumer can only subscribe as coarsely as the context publishes.

```tsx
interface PlayerSettings {
  readonly isCaptionsEnabled: boolean;
}

interface PlayerProviderProps extends PlayerSettings {
  readonly children: ReactNode;
}

interface PlayerState extends PlayerSettings {
  readonly playback: Playback;
}

// Disallowed: the setting and the playback state share one value, so a consumer reading only the
// setting re-renders on every playback change.
const PlayerContext = createContext<PlayerState | null>(null);

const PlayerProvider: FC<PlayerProviderProps> = ({ children, isCaptionsEnabled }) => {
  const playback = usePlayback();
  const value = useMemo(() => ({ isCaptionsEnabled, playback }), [isCaptionsEnabled, playback]);
  return <PlayerContext value={value}>{children}</PlayerContext>;
};

// Correct: the setting and the playback state are published apart, so a consumer reading only the
// setting renders only when the setting changes.
const PlayerSettingsContext = createContext<PlayerSettings | null>(null);
const PlaybackContext = createContext<Playback | null>(null);

const PlayerProvider: FC<PlayerProviderProps> = ({ children, isCaptionsEnabled }) => {
  const playback = usePlayback();
  const settings = useMemo(() => ({ isCaptionsEnabled }), [isCaptionsEnabled]);
  return (
    <PlayerSettingsContext value={settings}>
      <PlaybackContext value={playback}>{children}</PlaybackContext>
    </PlayerSettingsContext>
  );
};
```

### What Belongs Here

This page sets how a provider splits the values it publishes when they change at different rates.

### What Does Not

Two neighboring subjects have pages of their own:

- **Which value a component's render subscribes to**:
  [A Component Subscribes to the Coarsest Value Its Render Needs](./render-subscriptions.md)
- **How a function published through a context is named**:
  [Hook Callback Naming](../custom-hooks/hook-callback-naming.md)
