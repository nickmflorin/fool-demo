import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { ConversationSession } from '../../mission-control/src/entry/session.ts';
import type { RunEventBody, RunReality } from '../../mission-control/src/events.ts';
import type { Recording } from '../../mission-control/src/export/recording.ts';
import type { SpeedSpan } from '../../mission-control/src/export/timeline.ts';
import type { RunProfile } from '../../mission-control/src/profiles.ts';

import { engineBadge, stepEngine, withSpeed } from '../../mission-control/src/engine.ts';
import {
  conversationKey,
  drawConversation,
  startReplay,
  tickConversation,
} from '../../mission-control/src/entry/session.ts';
import { readRecording } from '../../mission-control/src/export/recording.ts';
import { replayWorld } from '../../mission-control/src/export/replay-world.ts';
import { landing, secondsUntil, speedAt } from '../../mission-control/src/export/timeline.ts';
import { createTypist } from '../../mission-control/src/export/typist.ts';
import { NoKey } from '../../mission-control/src/keys.ts';
import { BuiltInProfiles } from '../../mission-control/src/profiles.ts';
import { profileSegments } from '../../mission-control/src/render/chrome.ts';

const profileNamed = (wanted: string): RunProfile => {
  const profile = BuiltInProfiles.find(({ name }) => name === wanted);
  if (profile === undefined) {
    throw new Error(`no profile ${wanted}`);
  }
  return profile;
};

const Profiles = { live: profileNamed('live'), scripted: profileNamed('dev') };

const Real: RunReality = { agents: 'live', ci: 'simulated', github: 'real', profile: 'live' };

const StartMs = Date.parse('2026-12-11T14:00:00.000Z');

const started = (scenario: string, reality?: RunReality): RunEventBody => ({
  agentCap: 24,
  developers: [
    { login: 'nick', name: 'Nick' },
    { login: 'peer', name: 'Teammate' },
  ],
  kind: 'run.started',
  label: 'SIMULATED RUN',
  product: 'larder',
  ...(reality === undefined ? {} : { reality }),
  repo: 'nick/larder',
  runDate: '2026-12-11',
  scenario,
  session: 'live',
  teammate: 'peer',
  you: 'nick',
});

const said = (developer: string, text: string): RunEventBody => ({
  developer,
  kind: 'chat.prompt',
  text,
});

const turn = (developer: string, state: 'working' | 'yours'): RunEventBody => ({
  developer,
  kind: 'chat.turn',
  state,
});

const read = (id: string): RunEventBody => ({
  detail: 'Read issue 1',
  developer: 'nick',
  id,
  kind: 'chat.tool',
  state: 'done',
  tool: 'Bash',
});

/**
 * Returns the recording of a log that holds the given events at the given seconds.
 */
const recordingOf = (...events: (readonly [number, RunEventBody])[]): Recording => {
  const file = join(mkdtempSync(join(tmpdir(), 'recording-')), 'run.jsonl');
  writeFileSync(
    file,
    events
      .map(([seconds, body], seq) =>
        JSON.stringify({
          ...body,
          at: new Date(StartMs + seconds * 1000).toISOString(),
          seq,
          source: 'sessions',
        }),
      )
      .join('\n'),
  );
  return readRecording(file, Profiles);
};

const Talk = [
  [0, started('live', Real)],
  [20, said('nick', 'read issue 1 and plan the implementation')],
  [20, turn('nick', 'working')],
  [60, read('call-1')],
  [90, turn('nick', 'yours')],
  [100, said('nick', 'looks good, proceed')],
  [130, turn('nick', 'yours')],
] as const;

interface Film {
  moves: { at: number; detail: string }[];
  session: ConversationSession;
  step: () => number;
}

/**
 * Opens a recording as a film does, and steps it a tenth of a second of video at a time.
 */
const filmOf = (recording: Recording, speeds: readonly SpeedSpan[]): Film => {
  const session = startReplay(
    Profiles.live,
    { isRealTime: recording.isRealTime, speed: speedAt(speeds, 0, 1) },
    replayWorld(recording),
  );
  const type = createTypist(session, recording.words, (now, at) =>
    secondsUntil(speeds, now, at - session.world.time, 1),
  );
  const moves: Film['moves'] = [];
  let frame = 0;
  return {
    moves,
    session,
    step: () => {
      const at = frame / 10;
      session.engine.run = withSpeed(session.engine.run, speedAt(speeds, at, 1));
      session.engine.run = stepEngine(session.engine.run, 0.1);
      moves.push(...type(at));
      tickConversation(session, at);
      frame += 1;
      return at;
    },
  };
};

const promptsShown = ({ entry }: ConversationSession): string[] =>
  (entry.chat.conversations.at(0)?.entries ?? []).flatMap(shown =>
    shown.kind === 'prompt' ? [shown.text] : [],
  );

describe('what a log says of its own run', () => {
  it('calls real what the log says was', () => {
    expect(recordingOf(...Talk).profile).toStrictEqual({
      agents: 'live',
      ci: 'simulated',
      github: 'real',
      name: 'live',
    });
  });

  it('calls nothing real in a live log that does not say', () => {
    expect(
      recordingOf([0, started('live')], [1, said('nick', 'hi')], [2, read('call-1')]).profile,
    ).toStrictEqual({
      agents: 'recorded',
      ci: 'simulated',
      github: 'simulated',
      name: 'live',
    });
  });

  it('tags a run of real agents on a simulated GitHub as the rehearsal it is', () => {
    const { profile } = recordingOf([0, started('live', { ...Real, github: 'simulated' })]);
    const words = profileSegments(profile).map(({ text }) => text.trim());
    expect(words).toStrictEqual(
      expect.arrayContaining(['REHEARSAL', 'SIMULATED GITHUB', 'REAL AGENTS']),
    );
    expect(profileSegments(recordingOf(...Talk).profile).map(({ text }) => text)).not.toContain(
      ' REHEARSAL ',
    );
  });

  it('calls a log of the simulated engine simulated, whatever it is asked for', () => {
    expect(
      recordingOf([0, started('conversation')], [1, said('nick', 'hi')]).profile,
    ).toStrictEqual({ agents: 'scripted', ci: 'simulated', github: 'simulated', name: 'dev' });
  });

  it('opens no conversation on a log in which nobody talks', () => {
    expect(recordingOf([0, started('live')]).developers).toStrictEqual([]);
  });

  it('shows the live badges and the speed of the film in the header', () => {
    const { session } = filmOf(recordingOf(...Talk), [{ seconds: 0, speed: 12 }]);
    const { profile } = recordingOf(...Talk);
    expect(engineBadge(profile, session.engine.run)).toStrictEqual(profile);
    const header = drawConversation(session, { cols: 213, now: 0, profile, rows: 63 })
      .toPlain()
      .split('\n')
      .at(0);
    expect(header).toContain('REAL GITHUB');
    expect(header).toContain('REAL AGENTS');
    expect(header).toContain('×12');
  });
});

describe('the typing of a recorded run', () => {
  it('ends each prompt as the log has it sent, so it is never in the tile twice', () => {
    const film = filmOf(recordingOf(...Talk), [{ seconds: 0, speed: 2 }]);
    const tile = film.session.entry.tiles[0];
    const inputs: string[] = [];
    while (film.session.world.time < 20) {
      film.step();
      inputs.push(tile.input);
    }
    expect(inputs.at(-2)).toBe('read issue 1 and plan the implementation');
    expect(tile.input).toBe('');
    expect(promptsShown(film.session)).toStrictEqual(['read issue 1 and plan the implementation']);
    expect(film.moves.map(({ detail }) => detail)).toStrictEqual([
      'Nick: read issue 1 and plan the implementation',
    ]);
  });

  it('types faster, and says so, where the turn before left less than a person takes', () => {
    const film = filmOf(recordingOf(...Talk), [{ seconds: 0, speed: 20 }]);
    while (film.session.world.time < 100) {
      film.step();
    }
    expect(film.moves.at(-1)?.detail).toMatch(/^Nick: looks good, proceed \(typed in 0\.\ds; /);
    expect(promptsShown(film.session)).toHaveLength(2);
  });

  it('holds the words where they are while the film is paused', () => {
    const film = filmOf(recordingOf(...Talk), [{ seconds: 0, speed: 1 }]);
    while (film.session.world.time < 18) {
      film.step();
    }
    const typed = film.session.entry.tiles[0].input;
    const type = createTypist(film.session, recordingOf(...Talk).words, () => 2);
    type(30);
    tickConversation(film.session, 30);
    const before = film.session.entry.tiles[0].input;
    type(34);
    tickConversation(film.session, 34);
    expect(typed).not.toBe('');
    expect(film.session.entry.tiles[0].input).toBe(before);
  });

  it('answers a question with the words the log has, and shows it waiting until then', () => {
    const film = filmOf(
      recordingOf(
        [0, started('live')],
        [5, said('nick', 'go')],
        [10, { developer: 'nick', id: 'q1', kind: 'chat.question', prompt: 'Merge #12?' }],
        [20, { answer: 'not yet', developer: 'nick', id: 'q1', kind: 'chat.answered' }],
      ),
      [{ seconds: 0, speed: 1 }],
    );
    while (film.session.world.time < 12) {
      film.step();
    }
    expect(film.session.world.prompts().map(({ text }) => text)).toStrictEqual(['Merge #12?']);
    while (film.session.world.time < 19.7) {
      film.step();
    }
    expect(film.session.entry.tiles[0].input).toBe('not yet');
    while (film.session.world.time < 20) {
      film.step();
    }
    expect(film.session.world.prompts()).toStrictEqual([]);
    expect(film.session.world.finished).toBe(true);
  });

  it('flips through the same three views as a run being played', () => {
    const { session } = filmOf(recordingOf(...Talk), [{ seconds: 0, speed: 1 }]);
    const views = [false, false, true].map(shift => {
      conversationKey(session, '', { ...NoKey, shift, tab: true }, 0, 20);
      return session.engine.desk.view;
    });
    expect(views).toStrictEqual(['panels', 'agents', 'panels']);
  });
});

describe('a timeline that has to land', () => {
  const landed = landing(
    [
      { seconds: 10, speed: 1 },
      { seconds: 5, speed: 30 },
    ],
    [
      { run: 60, video: 6 },
      { run: 64, video: 8 },
    ],
  );

  it('reaches each landing on time and keeps to the given speeds after', () => {
    expect(landed).toStrictEqual([
      { seconds: 6, speed: 10 },
      { seconds: 2, speed: 2 },
      { seconds: 2, speed: 1 },
      { seconds: 5, speed: 30 },
    ]);
    expect(secondsUntil(landed, 0, 64, 1)).toBeCloseTo(8);
    expect(secondsUntil(landed, 7, 2 + 2 + 30, 1)).toBeCloseTo(4);
  });

  it('keeps a speed that holds to the end however short its span', () => {
    expect(landing([{ seconds: 0, speed: 3 }], [])).toStrictEqual([{ seconds: 0, speed: 3 }]);
    expect(secondsUntil([{ seconds: 0, speed: 3 }], 5, 9, 1)).toBe(3);
  });

  it('refuses typing times in another order than the log has', () => {
    expect(() =>
      landing(
        [],
        [
          { run: 5, video: 9 },
          { run: 8, video: 4 },
        ],
      ),
    ).toThrow('not in the order');
  });
});
