---
description: 'A context publishes values that change at different rates through separate contexts'
paths:
  - '**/*.tsx'
select:
  acts: ['fence', 'design-document']
  anticipates: ['<react-workspace>/**/*.<typescript>']
  exclude: ['<spec-file>']
enforcement:
  - type: 'review'
    reviewers: ['claude']
    classifications: ['performance.render', 'architecture.state']
  - type: 'hold'
---

<!-- Parity: keep in sync with docs/wiki/practices/code-quality/react/re-renders/context-change-rates.md -->

# A Context Publishes Values That Change at Different Rates Apart

A context publishes values that change at different rates through separate contexts.

- **Publish a setting fixed for the session in one context, and the state that changes in another.**
  A consumer reading only the setting then never re-renders when the state changes.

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
