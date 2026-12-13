import { describe, expect, it } from 'vitest';

import { Rasterizer } from '../../mission-control/src/export/raster.ts';
import { parseSpotlights, spotlightAt } from '../../mission-control/src/export/timeline.ts';
import { deskLayout } from '../../mission-control/src/render/desk.ts';

describe('the spotlight of a film', () => {
  it('reads each stretch as two video times', () => {
    expect(parseSpotlights('0:41s-0:52s,1:10s-1:20.5s')).toStrictEqual([
      { from: 41, to: 52 },
      { from: 70, to: 80.5 },
    ]);
  });

  it.each(['0:41s', '0:52s-0:41s', '1s-2s-3s'])('refuses %s', text => {
    expect(() => parseSpotlights(text)).toThrow('a spotlight is written <from>-<to>');
  });

  it.each([
    { at: 9, strength: 0 },
    { at: 10, strength: 0 },
    { at: 15, strength: 1 },
    { at: 20, strength: 0 },
    { at: 21, strength: 0 },
  ])('is up by $strength at $at seconds', ({ at, strength }) => {
    expect(spotlightAt([{ from: 10, to: 20 }], at)).toBe(strength);
  });

  it('halves what lies outside the panel and leaves the panel as it was', () => {
    const raster = new Rasterizer(4, 2, 40, 40);
    const pixels = Buffer.alloc(40 * 40 * 3, 200);
    raster.spotlight(pixels, [{ h: 2, w: 2, x: 0, y: 0 }], 1);
    const middle = 20 * 40 * 3;
    expect(pixels[middle + 5 * 3]).toBe(200);
    expect(pixels[middle + 35 * 3]).toBe(100);
  });

  it('leaves every part it is given as it was, so a pause is read beside the panel', () => {
    const raster = new Rasterizer(4, 4, 40, 80);
    const pixels = Buffer.alloc(40 * 80 * 3, 200);
    raster.spotlight(
      pixels,
      [
        { h: 1, w: 2, x: 0, y: 1 },
        { h: 1, w: 4, x: 0, y: 3 },
      ],
      1,
    );

    const right = (row: number): number | undefined =>
      pixels[((row + 0.5) * raster.cellH * 40 + 25) * 3];

    expect(right(1)).toBe(100);
    expect(right(3)).toBe(200);
  });
});

describe('the desk before the first review', () => {
  it('gives the rows of the reviews to the story', () => {
    const { rects } = deskLayout(213, 63, { isOver: false, pulls: true, reviews: false });
    expect(rects.reviews).toBeUndefined();
    expect((rects.story?.h ?? 0) + (rects.pulls?.h ?? 0)).toBe(rects.rules?.h);
  });

  it('gives their columns to the rules in a small terminal', () => {
    const { rects } = deskLayout(118, 34, { isOver: false, pulls: true, reviews: false });
    expect(rects.reviews).toBeUndefined();
    expect((rects.rules?.w ?? 0) + (rects.code?.w ?? 0)).toBe(118);
  });
});
