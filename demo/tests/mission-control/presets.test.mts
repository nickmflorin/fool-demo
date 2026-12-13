import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { typingTimes } from '../../mission-control/src/entry/presenter.ts';
import { fillPrompts, loadPreset } from '../../mission-control/src/entry/presets.ts';
import { promptSeconds } from '../../mission-control/src/entry/typing.ts';

const turn = (prompt: string, delay?: number) => ({
  ...(delay === undefined ? {} : { delay }),
  prompt,
});

const names = { presenter: '@nick', teammate: '@friend' };

type Turn = ReturnType<typeof turn>;

const preset = (nick: Turn[], teammate: Turn[]) => ({
  developers: [
    { name: 'Nick', turns: nick },
    { name: 'Teammate', turns: teammate },
  ],
  mode: 'dev',
  name: 'spec',
  seed: 7,
});

describe('a preset', () => {
  let directory = '';

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'presets-'));
  });

  afterEach(() => {
    rmSync(directory, { recursive: true });
  });

  const load = (content: object) => {
    writeFileSync(join(directory, 'spec.json'), JSON.stringify(content));
    return loadPreset('spec', directory);
  };

  describe('loading a preset', () => {
    it.each(['1', '2'])('reads preset %s, with a prompt for each developer', name => {
      expect(loadPreset(name).developers.every(({ turns }) => turns.length > 0)).toBe(true);
    });

    it('names the presets there are where one is missing', () => {
      load(preset([], []));
      expect(() => loadPreset('other', directory)).toThrow(
        /No preset named "other".*Presets: spec/,
      );
    });

    it('says which part of a preset is wrong', () => {
      expect(() => load(preset([{ prompt: '' }], []))).toThrow(/developers\.0\.turns\.0\.prompt/);
    });

    it('refuses a third developer', () => {
      const two = preset([], []);
      expect(() =>
        load({ ...two, developers: [...two.developers, { name: 'Nick', turns: [] }] }),
      ).toThrow(/developers/);
    });
  });

  describe('the issues a prompt names', () => {
    it('are written with the numbers the board gave them', () => {
      const numbered = fillPrompts(
        load(preset([turn('pick up {{expiry-window}}')], [])),
        [{ key: 'expiry-window', number: 81 }],
        names,
      );
      expect(numbered.developers.at(0)?.turns.at(0)?.prompt).toBe('pick up 81');
    });

    it('must be on the board', () => {
      expect(() => fillPrompts(load(preset([turn('pick up {{gone}}')], [])), [], names)).toThrow(
        'Preset spec, Nick: No seeded issue has the key "gone".',
      );
    });
  });

  describe('when each developer starts typing', () => {
    it('starts the second developer a second after the first prompt is sent', () => {
      expect(typingTimes(load(preset([turn('one')], [turn('two')])))).toStrictEqual([
        { at: 1, name: 'Nick' },
        { at: 2 + promptSeconds('one'), name: 'Teammate' },
      ]);
    });

    it('waits as long as a turn says', () => {
      expect(
        typingTimes(load(preset([turn('one', 4)], [turn('two', 0)]))).map(({ at }) => at),
      ).toStrictEqual([4, 4 + promptSeconds('one')]);
    });

    it('takes the times it is given first', () => {
      expect(
        typingTimes(load(preset([turn('one')], [turn('two')])), [10]).map(({ at }) => at),
      ).toStrictEqual([10, 11 + promptSeconds('one')]);
    });

    it('leaves out a developer with nothing to say', () => {
      expect(typingTimes(load(preset([], [turn('two')])))).toStrictEqual([
        { at: 1, name: 'Teammate' },
      ]);
    });
  });
});
