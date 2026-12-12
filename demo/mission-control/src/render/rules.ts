import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid } from './grid.ts';
import type { TreeNode } from '../tree.ts';

import { plural } from '../words.ts';

import { fit } from './grid.ts';
import { developerColor, Palette } from './theme.ts';
import { ancestry, rulesLoaded, shownName } from './tree.ts';

/**
 * Seconds an agent counts as reading a topic after it last read a rule of it.
 */
const ReadingSeconds = 3;

const shownTopic = (topic: string): string => topic.replace(/^Code /, '');

/**
 * Draws who read what, newest first: each agent, how many rules it read and on which topics.
 */
const drawReaders = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const readers = Object.values(ctx.state.tree.nodes)
    .flatMap(node => {
      switch (node.kind) {
        case 'agent':
          return rulesLoaded(node) > 0 ? [node] : [];
        case 'session':
        case 'skill':
        case 'step':
          return [];
      }
    })
    .sort((a, b) => b.started - a.started);
  if (readers.length === 0 || rect.h < 2) {
    return;
  }
  const short = rect.w < 42;
  grid.put(rect.x, rect.y, short ? 'READ BY, NEWEST FIRST' : 'WHO READ WHAT, NEWEST FIRST', {
    bold: true,
    fg: Palette.title,
  });
  readers.slice(0, rect.h - 1).forEach((node, index) => {
    const topics = Object.entries(node.topics)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([topic, count]) => `${shownTopic(topic)} ${count}`);
    grid.segments(
      rect.x,
      rect.y + 1 + index,
      [
        { fg: developerColor(ctx.state, node.developer), text: '■ ' },
        {
          bold: node.ended === null,
          fg: node.ended === null ? Palette.text : Palette.muted,
          text: short ? fit(workOf(ctx, node), rect.w - 5) : fit(workOf(ctx, node), 44).padEnd(46),
        },
        ...(short
          ? [{ fg: Palette.text, text: String(rulesLoaded(node)).padStart(3) }]
          : [
              { fg: Palette.text, text: plural(rulesLoaded(node), 'rule').padEnd(10) },
              { fg: Palette.muted, text: topics.join(' · ') },
            ]),
      ],
      rect.w,
    );
  });
};

/**
 * Names an agent after the number of the issue or pull request it was launched on.
 */
const workOf = (ctx: FrameContext, node: TreeNode): string => {
  const session = ancestry(ctx.state.tree, node)
    .map(above => /#\d+/.exec(`${above.label ?? ''} ${above.name}`)?.[0])
    .findLast(number => number !== undefined);
  return [session, shownName(node)].filter(text => text !== undefined).join(' ');
};

/**
 * Draws the rules loaded across the run, by topic, as bars that only grow, with the agents reading
 * each topic now.
 */
export const drawRules = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const { tree } = ctx.state;
  const topics = Object.entries(tree.topics).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
  const short = rect.w < 42;
  let y = rect.y;
  if (rect.h >= 4) {
    grid.put(
      rect.x,
      y,
      fit(
        short
          ? rect.w < 21
            ? 'amber: read now'
            : 'amber: being read now'
          : 'Agents read rules for what they touch just before they write.',
        rect.w,
      ),
      {
        fg: Palette.muted,
      },
    );
    y += 1;
  }
  if (topics.length === 0) {
    grid.put(rect.x, y, fit('No rule read yet.', rect.w), { fg: Palette.faint });
    return;
  }
  const nameW = Math.min(
    18,
    rect.w - 4,
    Math.max(...topics.map(([topic]) => shownTopic(topic).length)) + 1,
  );
  const most = topics[0][1];
  const nowW = short ? 0 : 13;
  const spare = rect.w - nameW - 4 - nowW;
  // Too narrow for a bar worth comparing, the count stands alone and takes the bar's color.
  const barW = spare < 3 ? 0 : spare;
  const room = rect.y + rect.h - y;
  const shown = topics.length > room ? topics.slice(0, room - 1) : topics;
  for (const [topic, count] of shown) {
    const readers = Object.entries(tree.reading[topic] ?? {}).filter(
      ([id, at]) =>
        ctx.display - at < ReadingSeconds &&
        ctx.display >= at &&
        Object.hasOwn(tree.nodes, id) &&
        tree.nodes[id].ended === null,
    ).length;
    const filled = barW === 0 ? 0 : Math.max(1, Math.round((count / most) * barW));
    grid.segments(
      rect.x,
      y,
      [
        { fg: Palette.text, text: fit(shownTopic(topic), nameW) },
        { fg: readers > 0 ? Palette.amber : Palette.text, text: '█'.repeat(filled) },
        { fg: barW === 0 && readers > 0 ? Palette.amber : Palette.text, text: ` ${count}` },
        ...(readers > 0 && !short
          ? [
              {
                fg: Palette.amber,
                text: `  ← ${readers} reading`,
              },
            ]
          : []),
      ],
      rect.w,
    );
    y += 1;
  }
  if (shown.length < topics.length) {
    grid.put(rect.x, y, fit(`… ${topics.length - shown.length} more topics`, rect.w), {
      fg: Palette.faint,
    });
    return;
  }
  drawReaders(grid, ctx, { ...rect, h: rect.y + rect.h - y - 1, y: y + 1 });
};
