import { describe, expect, it } from 'vitest';

import type { RunProfile } from '../../mission-control/src/profiles.ts';

import { shownProfile } from '../../mission-control/src/agents/live.ts';
import { drawEngine } from '../../mission-control/src/engine.ts';
import { loadPreset } from '../../mission-control/src/entry/presets.ts';
import {
  drawConversation,
  startConversation,
  startLiveConversation,
} from '../../mission-control/src/entry/session.ts';
import { BuiltInProfiles } from '../../mission-control/src/profiles.ts';

import { scriptedLiveWorld } from './live-world.mts';

const profileNamed = (name: string): RunProfile => {
  const profile = BuiltInProfiles.find(candidate => candidate.name === name);
  if (profile === undefined) {
    throw new Error(`demo/profiles holds no ${name}.`);
  }
  return profile;
};

const Size = { cols: 200, rows: 58 };

/**
 * Opens the conversations and returns the rows of the tiles and of the panels, as text.
 */
const opened = (name: string, isRehearsal: boolean): { panels: string[]; tiles: string[] } => {
  const profile = profileNamed(name);
  const session =
    startConversation(profile, null) ?? startLiveConversation(profile, null, scriptedLiveWorld());
  const shown = shownProfile(profile, isRehearsal);
  return {
    panels: drawEngine(session.engine.run, {
      ...Size,
      desk: session.engine.desk,
      focused: false,
      paused: false,
      profile: shown,
      selected: null,
    })
      .toPlain()
      .split('\n'),
    tiles: drawConversation(session, { ...Size, now: 0, profile: shown })
      .toPlain()
      .split('\n'),
  };
};

describe('the tiles', () => {
  it.each(['dev', 'live'])('name each developer with their login in %s', name => {
    expect(opened(name, false).tiles.find(row => row.includes('■'))).toMatch(
      /■ ▶ Nick @nickmflorin .*■ Teammate @nicksfriend-ai /,
    );
  });
});

describe('a prompt of preset 1', () => {
  it.each(['dev', 'live'])('names the other developer as their tile does in %s', name => {
    const profile = profileNamed(name);
    const preset = loadPreset('1');
    const { entry } =
      startConversation(profile, preset) ??
      startLiveConversation(profile, preset, scriptedLiveWorld());
    expect(
      entry.tiles.map(({ turns }) => turns.map(({ prompt }) => prompt).join(' ')),
    ).toStrictEqual([
      expect.stringContaining(`my teammate @${entry.tiles.at(1)?.login} is working on`),
      expect.stringContaining(`@${entry.tiles.at(0)?.login} is fixing`),
    ]);
  });
});

describe('the header', () => {
  it('marks a rehearsal of LIVE in both views, and calls no part of it real', () => {
    const { panels, tiles } = opened('live', true);
    for (const header of [panels.at(0), tiles.at(0)]) {
      expect(header).toContain('LIVE  REHEARSAL ');
      expect(header).not.toContain('REAL');
    }
  });

  it.each(['dev', 'live'])('marks no rehearsal in %s itself', name => {
    expect(opened(name, false).tiles.at(0)).not.toContain('REHEARSAL');
  });

  it('marks no rehearsal in DEV, which has nothing real to stand in for', () => {
    expect(opened('dev', true).tiles.at(0)).not.toContain('REHEARSAL');
  });
});
