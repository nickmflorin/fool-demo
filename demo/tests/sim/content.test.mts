import { describe, expect, it } from 'vitest';

import type { SimEvent } from '../../sim/events.mts';

import { LibraryCounts, PlantedLintDefects } from '../../sim/catalogue.mts';
import { recordRun } from '../../sim/record.mts';
import { Nick } from '../../sim/scenario.mts';
import { createWorld } from '../../sim/world.mts';

import { childrenOf, eventsOf, named, run, runUntil } from './helpers.mts';

const VideoPauses = ['selfReviewPosted', 'plantedCiFailure', 'mergePrompt'] as const;

const teamRun = (() => {
  let cache: null | SimEvent[] = null;
  return () => {
    if (cache === null) {
      ({ events: cache } = recordRun({ pausePoints: VideoPauses, scenario: 'team', seed: 7 }));
    }
    return cache;
  };
})();

const sceneFourteen = (() => {
  let cache: null | SimEvent[] = null;
  return () => {
    if (cache === null) {
      const world = createWorld({
        mode: 'autonomous',
        pausePoints: VideoPauses,
        scenario: 'team',
        seed: 7,
      });
      const events = run(world, 60);
      world.setMode('manual');
      world.submit({ developer: Nick, do: 'workOnIssues', issues: [2], options: [] });
      const ciPrompt = () => world.prompts().find(prompt => prompt.text.includes('CI failed'));
      events.push(...runUntil(world, () => ciPrompt() !== undefined, 60));
      world.answer(ciPrompt()?.id ?? '', 'once');
      events.push(...run(world, 1));
      cache = events;
    }
    return cache;
  };
})();

describe('the team run the video narrates', () => {
  it('fans every review out to three lenses, two rule slices and the test reviewer', () => {
    expect(
      new Set(
        named(teamRun(), 'pr-reviewer').map(reviewer =>
          childrenOf(teamRun(), reviewer.id)
            .filter(node => node.name !== 'pr-finding-refuter')
            .map(node => node.label)
            .join(' | '),
        ),
      ),
    ).toStrictEqual(
      new Set([
        'lens: correctness | lens: error handling | lens: naming | rules A · 38 rules | ' +
          'rules B · 33 rules | tests',
      ]),
    );
  });

  it("sends a self-review's serious findings to refuters", () => {
    expect(
      named(teamRun(), 'pr-self-reviewing').some(skill =>
        childrenOf(teamRun(), skill.id).some(
          reviewer => named(childrenOf(teamRun(), reviewer.id), 'pr-finding-refuter').length > 0,
        ),
      ),
    ).toBe(true);
  });

  it('runs the typecheck only at push and in CI, never at the end of a turn', () => {
    expect(
      eventsOf(teamRun(), 'finding.raised')
        .filter(event => event.tool === 'typescript')
        .map(event => event.stage),
    ).not.toContain('stop');
  });

  it('holds a spec on the testing rules and a source file on another topic', () => {
    expect(
      eventsOf(teamRun(), 'gate.held').filter(
        event =>
          event.file.includes('/tests/') !==
          event.rules.every(rule => rule.id.includes('/testing/')),
      ),
    ).toStrictEqual([]);
  });

  it("first holds the presenter's work on a source file, on two error-handling rules", () => {
    expect(eventsOf(teamRun(), 'gate.held').at(0)).toMatchObject({
      file: 'packages/pantry/src/reorder.mts',
      rules: [
        { id: 'code-quality/error-handling/custom-errors' },
        { id: 'code-quality/error-handling/result-pattern' },
      ],
    });
  });

  it('plants an ESLint finding at stop on the presenter, marked on its raise and its fix', () => {
    const raised = eventsOf(teamRun(), 'finding.raised').find(
      event => event.injected === true && PlantedLintDefects.includes(event.defect ?? ''),
    );
    expect(
      eventsOf(teamRun(), 'finding.fixed').find(event => event.id === raised?.id),
    ).toMatchObject({ defect: raised?.defect, injected: true });
  });

  it("names a conflicting file, or nothing, as a pull request's conflict", () => {
    expect(
      eventsOf(teamRun(), 'pr.state').filter(
        event => event.conflict !== '' && !event.conflict.includes('/'),
      ),
    ).toStrictEqual([]);
  });

  it('never counts more rules under a topic than the library holds', () => {
    expect(
      eventsOf(teamRun(), 'node.rules').flatMap(event =>
        Object.entries(event.topics).filter(
          ([topic, count]) => count > (LibraryCounts[topic] ?? Infinity),
        ),
      ),
    ).toStrictEqual([]);
  });

  it('rebases the stacked pull request through a conflict', () => {
    expect(
      eventsOf(teamRun(), 'node.step').some(event =>
        /^rebased #15 onto feat\/.*, resolved /.test(event.text),
      ),
    ).toBe(true);
  });

  it('pauses on the first self-review, then on the planted CI failure', () => {
    expect(eventsOf(teamRun(), 'run.paused').map(event => event.reason)).toStrictEqual([
      'review posted on #20',
      'CI failed on #26: shopping list > totals the lines, then rounds once',
    ]);
  });
});

describe('scene 14, in manual mode', () => {
  it('pauses on a merge waiting on the presenter once they answer the failed CI run', () => {
    expect(eventsOf(sceneFourteen(), 'run.paused').at(-1)).toMatchObject({
      reason: expect.stringContaining('merge it') as string,
    });
  });
});
