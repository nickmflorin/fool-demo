import { describe, expect, it } from 'vitest';

import type { Segment } from '../../mission-control/src/render/grid.ts';

import { guardLegend, kindLegend, markedName } from '../../mission-control/src/render/marks.ts';
import { DeveloperColors, KindColors, Terminal } from '../../mission-control/src/render/theme.ts';

const textOf = (parts: readonly Segment[]): string => parts.map(({ text }) => text).join('');

describe('the marks', () => {
  it('give no kind a developer’s hue or a status color', () => {
    const taken: readonly string[] = [...DeveloperColors, ...Object.values(Terminal)];
    expect(Object.values(KindColors).filter(color => taken.includes(color))).toStrictEqual([]);
  });

  it('name a thing after its icon, in the hue laid over it', () => {
    const session = markedName('session', 'Nick', { fg: DeveloperColors[0] });
    expect(textOf(session)).toBe('◉ Nick');
    expect(session.every(({ fg }) => fg === DeveloperColors[0])).toBe(true);
  });

  it('explain every kind and every state', () => {
    expect(textOf(kindLegend())).toBe('◉ session  ● agent  ◆ skill  § rule');
    expect(textOf(guardLegend())).toBe('⏸ held  ✗ finding  ✓ fixed  ✓ clean  ○ not yet');
  });
});
