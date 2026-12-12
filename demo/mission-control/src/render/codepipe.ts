import type { FrameContext } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { FindingRow } from '../activity.ts';
import type { CodeStage } from '../events.ts';
import type { AgentRow } from '../state.ts';

import { StageName, ToolName } from '../activity.ts';
import { CodeStages } from '../events.ts';
import { baseName } from '../state.ts';

import { fit, squeeze, width } from './grid.ts';
import { agentLabel } from './inspector.ts';
import { developerColor, easeInOut, mix, Palette } from './theme.ts';

/**
 * The stages as the pipeline names them: the stage, then what runs there.
 */
const StageLabel: Record<CodeStage, { name: string; what: string }> = {
  'after-write': { name: 'after write', what: 'Prettier' },
  ci: { name: 'CI', what: 'Actions' },
  commit: { name: 'commit hook', what: 'all again' },
  push: { name: 'push', what: 'to the PR' },
  stop: { name: 'at stop', what: 'ESLint CSpell JSDoc' },
  'write-gate': { name: 'write gate', what: 'rules first' },
};

const FixedBy: Record<string, string> = {
  agent: 'agent',
  autofix: 'autofix',
  formatter: 'formatter',
};

/**
 * The tools in a word each, for a badge in a narrow column.
 */
const ToolShort: Record<string, string> = {
  CSpell: 'spell',
  ESLint: 'lint',
  JSDoc: 'doc',
  'JSDoc check': 'doc',
  Prettier: 'fmt',
  'rule check': 'rules',
  tests: 'test',
  'the tests': 'test',
  TypeScript: 'tsc',
};

/**
 * The first of the wordings that fits the room, or the empty string.
 */
const firstFit = (room: number, ...texts: string[]): string =>
  texts.find(text => width(text) <= room) ?? '';

/**
 * The same stages in a word each, for a narrow panel.
 */
const ShortLabel: Record<CodeStage, { name: string; what: string }> = {
  'after-write': { name: 'format', what: 'Prettier' },
  ci: { name: 'CI', what: 'Actions' },
  commit: { name: 'commit', what: 'hook' },
  push: { name: 'push', what: 'PR' },
  stop: { name: 'stop', what: 'ESLint' },
  'write-gate': { name: 'gate', what: 'rules' },
};

/**
 * Seconds the write's marker takes to slide to a stage it has just reached.
 */
const SlideSeconds = 0.6;

/**
 * Renders one agent's writes passing left to right through the checks, each finding a badge at the stage that caught it, struck through once fixed.
 */
export const drawCodePipeline = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  agent: AgentRow | undefined,
): void => {
  const { w, x, y: top } = rect;
  const last = top + rect.h - 1;
  if (agent === undefined) {
    grid.put(x, top, fit('No agent has written code yet.', w), { fg: Palette.muted });
    return;
  }
  const { display } = ctx;
  const dossier = ctx.state.activity.dossiers[agent.id];
  const color = developerColor(ctx.state, agent.developer);
  const writes = dossier?.writes ?? [];
  const files = writes.map(
    write =>
      `${baseName(write.file)}${write.count > 1 ? ` ×${write.count}` : ''}${write.writtenDisplay === null ? ' (held)' : ''}`,
  );
  grid.segments(
    x,
    top,
    [
      { bold: true, fg: color, text: agentLabel(agent, ctx.state.pullRequests) },
      { fg: Palette.muted, text: ` ${agent.type}  ` },
      {
        fg: files.length === 0 ? Palette.faint : Palette.text,
        text: files.length === 0 ? 'has not written yet' : files.join(' · '),
      },
    ],
    w,
  );
  if (rect.h < 3) {
    return;
  }

  const cw = Math.max(6, Math.floor(w / CodeStages.length));
  const reached = dossier?.reached ?? {};
  let frontier = -1;
  CodeStages.forEach((stage, index) => {
    if (reached[stage] !== undefined) {
      frontier = index;
    }
  });
  const findings = (dossier?.findings ?? [])
    .map(id => ctx.state.activity.findings[id])
    .filter((row): row is FindingRow => row !== undefined);
  const nameY = top + 1;
  const labels = cw - 3 >= 11 ? StageLabel : ShortLabel;
  // Too narrow for a word a stage: the names take turns on two rows, each free to run over its neighbour's column.
  const stagger = cw - 3 < 6;
  CodeStages.forEach((stage, index) => {
    const cx = x + index * cw;
    const at = reached[stage];
    const lit = at !== undefined;
    const here = findings.filter(finding => finding.stage === stage);
    const open = here.some(finding => finding.fixed === null);
    const newest = lit && display - at < 1.2;
    const tone = open ? Palette.amber : lit ? Palette.green : Palette.faint;
    const bg = newest
      ? mix(Palette.background, tone, 0.35 * (1 - (display - at) / 1.2))
      : undefined;
    grid.segments(
      cx,
      nameY + (stagger ? index % 2 : 0),
      [
        { bg, bold: true, fg: tone, text: lit ? '●' : '○' },
        { bg, bold: lit, fg: lit ? Palette.title : Palette.faint, text: ` ${labels[stage].name}` },
      ],
      stagger ? 2 * cw - 1 : cw - 1,
    );
    if (stagger) {
      return;
    }
    if (index < CodeStages.length - 1) {
      grid.put(cx + cw - 1, nameY, '›', { fg: index < frontier ? Palette.green : Palette.track });
    }
    if (rect.h >= 4) {
      grid.put(
        cx + 2,
        nameY + 1,
        firstFit(cw - 2, StageLabel[stage].what, ShortLabel[stage].what),
        { fg: Palette.faint },
      );
    }
  });

  // The write itself, a marker on the track that slides to each stage as the write reaches it.
  const trackY = nameY + (rect.h >= 4 ? 2 : 1);
  if (trackY > last) {
    return;
  }
  grid.put(x, trackY, '─'.repeat(Math.max(0, cw * CodeStages.length - 1)), { fg: Palette.track });
  if (frontier >= 0) {
    const stage = CodeStages[frontier]!;
    const previous = frontier === 0 ? 0 : frontier - 1;
    const k = easeInOut(Math.min(1, (display - reached[stage]!) / SlideSeconds));
    const position = Math.round((previous + (frontier - previous) * k) * cw + 1);
    grid.put(x, trackY, '━'.repeat(position), { fg: mix(color, Palette.background, 0.3) });
    grid.put(x + position, trackY, '▶', { bold: true, fg: color });
  }

  // Each stage's findings, as badges under it: what caught them and how many, struck through once fixed.
  let y = trackY + 1;
  const badgeRows = stagger ? 0 : Math.min(2, last - y + 1);
  CodeStages.forEach((stage, index) => {
    const cx = x + index * cw;
    const groups = new Map<string, FindingRow[]>();
    for (const finding of findings.filter(row => row.stage === stage)) {
      const key = ToolName[finding.tool];
      groups.set(key, [...(groups.get(key) ?? []), finding]);
    }
    [...groups.entries()].slice(0, badgeRows).forEach(([tool, rows], line) => {
      const fixed = rows.every(row => row.fixed !== null);
      const errors = rows.some(row => row.severity === 'error');
      const name = tool.replace(/^the /, '');
      const text = firstFit(
        cw - 1,
        `${rows.length} ${name}`,
        `${rows.length} ${ToolShort[name] ?? name}`,
        `${rows.length}${(ToolShort[name] ?? name).slice(0, 1)}`,
      );
      grid.put(
        cx,
        y + line,
        text,
        fixed
          ? { fg: Palette.faint, strike: true }
          : { bg: errors ? Palette.red : Palette.amber, bold: true, fg: Palette.ink },
      );
    });
  });
  y += badgeRows;

  // The findings themselves, newest first: where, what, and who fixed it.
  const shown = [...findings].reverse().slice(0, Math.max(0, last - y + 1));
  for (const finding of shown) {
    const fixed = finding.fixed;
    const fresh = fixed !== null && display - fixed.display < 1.5;
    const parts: Segment[] = [
      { fg: Palette.faint, text: `${StageName[finding.stage]}`.padEnd(12) },
      ...(finding.injected
        ? [{ bold: true, fg: Palette.violet, text: w >= 76 ? '⚑ planted ' : '⚑ ' }]
        : []),
      {
        bold: true,
        fg: finding.severity === 'error' ? Palette.red : Palette.amber,
        strike: fixed !== null,
        text: `${ToolName[finding.tool]} `,
      },
      { fg: Palette.text, strike: fixed !== null, text: `${finding.rule} ` },
      {
        fg: Palette.muted,
        strike: fixed !== null,
        text: `${baseName(finding.file)}:${finding.line}  `,
      },
      fixed === null
        ? { bold: true, fg: Palette.amber, text: ctx.state.finished ? '● left open' : '● open' }
        : {
            bg: fresh ? mix(Palette.background, Palette.green, 0.3) : undefined,
            bold: fresh,
            fg: Palette.green,
            text: `✓ ${FixedBy[fixed.by]}${fixed.stage === finding.stage ? '' : ` at ${StageName[fixed.stage]}`}`,
          },
    ];
    // The rule's name, then the file, give way in the middle, so the result at the end always shows.
    const rule = parts.findIndex(part => part.text === `${finding.rule} `);
    const total = parts.reduce((sum, part) => sum + width(part.text), 0);
    const short =
      total > w && finding.rule.includes('/')
        ? parts.map((part, at) => (at === rule ? { ...part, text: `${finding.rule.split('/').pop()} ` } : part))
        : parts;
    grid.segments(x, y, squeeze(squeeze(short, w, rule), w, rule + 1), w);
    y += 1;
  }
};
