import { describe, expect, it } from 'vitest';

import type { Line } from '../../mission-control/src/control/contract.ts';

import { applyLine, startRun } from '../../mission-control/src/control/state.ts';
import { renderControl } from '../../mission-control/src/render/control.ts';

const planOf = (pullRequests: readonly number[]): Line => ({
  closes: { issues: [1, 2], pullRequests },
  deletesBranches: [],
  discardsCommits: [],
  kind: 'plan',
});

/**
 * Draws the screen LIVE opens on, once the board's plan has been read.
 */
const screenOf = (pullRequests: readonly number[]): string =>
  renderControl({
    cols: 200,
    command: 'open',
    control: { name: 'spec', standIn: false },
    endedAt: null,
    phase: 'running',
    rows: 58,
    run: applyLine(startRun([]), planOf(pullRequests), 0),
    time: 1,
  }).toPlain();

describe('opening LIVE on a board an earlier run left', () => {
  it('says how many pull requests it left before any is closed', () => {
    expect(screenOf([11, 12, 13])).toContain(
      'An earlier run left 3 pull requests open. They are closed first: #11 #12 #13',
    );
    expect(screenOf([11])).toContain('left 1 pull request open. It is closed first: #11');
  });

  it('says nothing of one where none is left', () => {
    expect(screenOf([])).not.toContain('earlier run');
  });
});
