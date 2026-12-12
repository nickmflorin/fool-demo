import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { NowKind } from './progress.ts';

import { panel } from './chrome.ts';
import { fit } from './grid.ts';
import { nowKindOf, NowStyle } from './progress.ts';
import { developerColor, Palette } from './theme.ts';

const NowKinds = Object.keys(NowStyle) as NowKind[];

export const teamRows = (ctx: FrameContext): number => ctx.state.developers.length + 3;

/**
 * One row per developer: what their fleet is doing, how many agents, and how little they typed.
 */
export const drawTeam = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const { state } = ctx;
  const fleets = state.developers.filter(developer =>
    state.agents.some(agent => agent.developer === developer.login),
  ).length;
  const typed = state.developers.reduce((sum, developer) => sum + developer.prompts, 0);
  const people = state.developers.length;
  const fleetText =
    fleets === 0
      ? 'no fleet started yet'
      : fleets === people
        ? 'everyone runs a fleet'
        : `${fleets} of ${people} run a fleet`;
  const typedText =
    typed === 0 ? 'nothing typed yet' : `${typed} sentence${typed === 1 ? '' : 's'} typed`;
  panel(grid, rect, [
    { bold: true, fg: Palette.title, text: 'THE TEAM' },
    { fg: Palette.muted, text: `  ${fleetText} · ${typedText}` },
  ]);
  const x = rect.x + 2;
  const w = rect.w - 4;
  const nameW = Math.min(
    14,
    4 + Math.max(4, ...state.developers.map(developer => developer.name.length)),
  );
  // The doing column keeps at least this much; the counts give way, the least telling first.
  const doingMin = 26;
  const openW = w - nameW >= doingMin + 6 + 8 + 10 ? 6 : 0;
  const typedW = w - nameW - openW >= doingMin + 8 + 10 ? 10 : 0;
  const mergedW = w - nameW - openW - typedW >= doingMin + 8 ? 8 : 0;
  const doingW = w - nameW - openW - mergedW - typedW;
  const tailX = x + nameW + doingW;
  const header = { fg: Palette.faint };
  grid.put(x + nameW, rect.y + 1, fit('THE FLEET IS', doingW), header);
  if (openW > 0) {
    grid.put(tailX, rect.y + 1, '  OPEN', header);
  }
  if (mergedW > 0) {
    grid.put(tailX + openW, rect.y + 1, '  MERGED', header);
  }
  if (typedW > 0) {
    grid.put(tailX + openW + mergedW, rect.y + 1, '  TYPED', header);
  }

  state.developers.forEach((developer, index) => {
    const y = rect.y + 2 + index;
    if (y >= rect.y + rect.h - 1) {
      return;
    }
    const color = developerColor(state, developer.login);
    const fleet = state.agents.filter(agent => agent.developer === developer.login);
    const working = fleet.filter(agent => agent.finished === null);
    const prs = Object.values(state.pullRequests).filter(row => row.author === developer.login);
    const open = prs.filter(row => !row.merged).length;
    const merged = prs.filter(row => row.merged).length;
    grid.put(x, y, '▇▇', { fg: color });
    grid.put(x + 3, y, fit(developer.name, nameW - 3), { bold: true, fg: Palette.title });

    const counts = NowKinds.map(kind => ({
      count: working.filter(agent => nowKindOf(agent) === kind).length,
      kind,
    }))
      .filter(entry => entry.count > 0)
      .sort((a, b) => b.count - a.count);
    const doing: Segment[] =
      counts.length > 0
        ? [
            { bold: true, fg: Palette.text, text: `${NowStyle[counts[0]!.kind].short} ` },
            ...counts.flatMap(entry => [
              { bold: true, fg: NowStyle[entry.kind].color, text: NowStyle[entry.kind].glyph },
              { fg: Palette.text, text: `${entry.count}  ` },
            ]),
          ]
        : fleet.length === 0
          ? [
              {
                fg: Palette.faint,
                text:
                  developer.prompts === 0
                    ? doingW > 24
                      ? 'no fleet: works by hand'
                      : 'works by hand'
                    : 'starting up',
              },
            ]
          : [
              {
                fg: Palette.muted,
                text: state.summaryDisplay === null ? 'between jobs' : 'finished, hands still off',
              },
            ];
    grid.segments(x + nameW, y, doing, doingW - 1);

    const typedText =
      developer.prompts === 0
        ? 'nothing'
        : `${developer.prompts} prompt${developer.prompts === 1 ? '' : 's'}`;
    if (openW > 0) {
      grid.put(tailX, y, String(open).padStart(openW), {
        bold: true,
        fg: open > 0 ? Palette.text : Palette.faint,
      });
    }
    if (mergedW > 0) {
      grid.put(tailX + openW, y, String(merged).padStart(mergedW), {
        bold: true,
        fg: merged > 0 ? Palette.green : Palette.faint,
      });
    }
    if (typedW > 0) {
      grid.put(tailX + openW + mergedW, y, `  ${typedText}`, { fg: Palette.muted });
    }
  });
};
