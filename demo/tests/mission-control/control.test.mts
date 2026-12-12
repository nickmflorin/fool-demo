import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { PlanLine } from '../../mission-control/src/control/contract.ts';
import type { ControlModel } from '../../mission-control/src/render/control.ts';

import { createLiveRuns } from '../../mission-control/src/control/real.ts';
import { startRun } from '../../mission-control/src/control/state.ts';
import { BuiltInProfiles } from '../../mission-control/src/profiles.ts';
import { renderControl } from '../../mission-control/src/render/control.ts';

const nothing: PlanLine = {
  closes: { issues: [], pullRequests: [] },
  deletesBranches: [],
  discardsCommits: [],
  kind: 'plan',
};

const footerOf = (command: ControlModel['command'], plan: null | PlanLine): string =>
  renderControl({
    cols: 200,
    command,
    control: { name: 'stand-in', standIn: true },
    endedAt: null,
    phase: 'confirm',
    profile: { agents: 'live', ci: 'simulated', github: 'real', name: 'live' },
    rows: 58,
    run: { ...startRun([]), plan },
    time: 1,
  })
    .cells.at(-1)
    ?.map(({ ch }) => ch)
    .join('')
    .trim() ?? '';

describe('the keys under a confirmation', () => {
  it('name the command they carry out', () => {
    expect(footerOf('seed', null)).toBe('y seed  any other key back');
    expect(footerOf('reset', { ...nothing, closes: { issues: [1], pullRequests: [] } })).toBe(
      'y reset  any other key back',
    );
  });

  it('offer only the way back where a reset has nothing to remove', () => {
    expect(footerOf('reset', nothing)).toBe('any key back');
  });
});

describe('the repository live agents would work on', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'live-runs-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true });
  });

  it('is none where the profile is in no file of demo/profiles', () => {
    const runs = createLiveRuns(
      directory,
      () => ({ ...BuiltInProfiles[0], name: 'kept-elsewhere' }),
      directory,
    );
    expect(runs.repository()).toBeNull();
  });
});
