import type { FrameContext, ProfileBadge } from './context.ts';
import type { Rect } from './effects.ts';
import type { Grid, Segment } from './grid.ts';
import type { Dossier, FindingRow } from '../activity.ts';
import type { CodeStage } from '../events.ts';
import type { PullRequestRow } from '../state.ts';
import type { Writer } from './writers.ts';

import { isFixed, StageName, ToolName } from '../activity.ts';
import { CodeStages } from '../events.ts';
import { lookup } from '../lookup.ts';
import { tally } from '../outcome.ts';
import { baseName, plainRule, plural } from '../words.ts';

import { fit, squeeze, width } from './grid.ts';
import { agentLabel, pullRequestOf } from './inspector.ts';
import { GuardMarks } from './marks.ts';
import { developerColor, easeInOut, mix, Palette } from './theme.ts';
import { writersOf } from './writers.ts';

/**
 * The stages as the pipeline names them: the stage, then what runs there.
 */
const StageLabel: Record<CodeStage, { name: string; what: string }> = {
  'after-write': { name: 'after write', what: 'Prettier' },
  ci: { name: 'CI', what: 'every test' },
  commit: { name: 'commit hook', what: 'all again' },
  push: { name: 'push', what: 'to the PR' },
  stop: { name: 'at stop', what: 'lint spelling docs' },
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

const dossierOf = (ctx: FrameContext, id: string): Dossier | undefined =>
  ctx.state.activity.dossiers[id];

const findingOf = (ctx: FrameContext, id: string): FindingRow | undefined =>
  ctx.state.activity.findings[id];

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
  ci: { name: 'CI', what: 'every test' },
  commit: { name: 'commit', what: 'hook' },
  push: { name: 'push', what: 'PR' },
  stop: { name: 'stop', what: 'ESLint' },
  'write-gate': { name: 'gate', what: 'rules' },
};

/**
 * Seconds the write's marker takes to slide to a stage it has just reached.
 */
const SlideSeconds = 0.6;

const CiWord = {
  failing: 'failing',
  none: 'starting',
  passing: 'clean',
  pending: 'running',
} as const satisfies Record<PullRequestRow['checks'], string>;

/**
 * Defines how a stage looks for what is said of it: its color and its mark.
 */
const WordLook = {
  clean: { color: Palette.green, mark: '✓' },
  failing: { color: Palette.red, mark: '✗' },
  held: { color: Palette.amber, mark: GuardMarks.held.icon },
  running: { color: Palette.amber, mark: '▶' },
  starting: { color: Palette.amber, mark: '▶' },
} as const satisfies Record<
  'held' | (typeof CiWord)[keyof typeof CiWord],
  { color: string; mark: string }
>;

/**
 * Defines how a problem planted for the demo is marked. A run whose agents are simulated says so in
 * the header, so only a real one marks each.
 */
const PlantedWord = {
  live: '⚑ planted for the demo ',
  recorded: '⚑ planted for the demo ',
  scripted: '',
} as const satisfies Record<NonNullable<ProfileBadge['agents']>, string>;

/**
 * Returns what is said of the stages a writer's own checks do not tell: the gate while it holds a
 * write for its rules, then what its log tells of the commit and the push, and the CI run of the
 * pull request its writes went out on.
 */
const stagesBeside = (
  ctx: FrameContext,
  { id, isOver, pushedTo, told }: Writer,
): Partial<Record<CodeStage, keyof typeof WordLook>> => {
  if (!isOver && dossierOf(ctx, id)?.writes.some(write => write.writtenDisplay === null) === true) {
    return { 'write-gate': 'held' };
  }
  const row = pushedTo === null ? undefined : lookup(ctx.state.pullRequests, pushedTo);
  /* A draft starts no CI run, and neither does a pull request stacked on another, so
     nothing is said of one until it is ready and sits on main. */
  return row === undefined
    ? told
    : {
        ...told,
        ...(row.isDraft || row.base !== 'main' ? {} : { ci: CiWord[row.checks] }),
        push: 'clean',
      };
};

/**
 * Returns the columns a row of a list gives its name, between its mark and its count: twelve, or as
 * many as leave a count of two digits whole.
 */
const nameRoom = (w: number): number => Math.min(12, w - width('✓  99 fixed'));

/**
 * Draws the checks as a list, one stage a row with what it caught, then the tools that caught
 * something, for a panel too narrow to set the stages side by side.
 */
const drawStageList = (
  grid: Grid,
  rect: Rect,
  findings: readonly FindingRow[],
  reached: Partial<Record<CodeStage, number>>,
  beside: ReturnType<typeof stagesBeside>,
  over: boolean,
  told: Partial<Record<CodeStage, string>> = {},
): void => {
  CodeStages.forEach((stage, index) => {
    const here = findings.filter(finding => finding.stage === stage);
    const open = here.filter(finding => finding.fixed === null).length;
    const lit = reached[stage] !== undefined || beside[stage] !== undefined;
    const look = lit
      ? WordLook[open > 0 ? 'held' : (beside[stage] ?? 'clean')]
      : { color: Palette.faint, mark: over ? '–' : '·' };
    const caught =
      here.length === 0
        ? lit
          ? (beside[stage] ?? 'clean')
          : over
            ? 'not run'
            : 'waits'
        : open > 0
          ? `${open} open`
          : `${here.length} fixed`;
    grid.segments(
      rect.x,
      rect.y + index,
      [
        {
          bold: true,
          fg: look.color,
          text: look.mark,
        },
        {
          fg: lit ? Palette.title : Palette.faint,
          text: ` ${StageLabel[stage].name}`.padEnd(1 + nameRoom(rect.w)),
        },
        { fg: here.length > 0 ? Palette.text : Palette.faint, text: ` ${told[stage] ?? caught}` },
      ],
      rect.w,
    );
  });
  // Each tool that caught something, with how many, the latest first.
  const first = rect.y + CodeStages.length + 1;
  [...new Set([...findings].reverse().map(finding => finding.tool))]
    .slice(0, Math.max(0, rect.y + rect.h - first))
    .forEach((tool, index) => {
      const caught = findings.filter(finding => finding.tool === tool);
      const open = caught.filter(finding => finding.fixed === null).length;
      grid.segments(
        rect.x,
        first + index,
        [
          open > 0
            ? { ...GuardMarks.finding.style, text: `${GuardMarks.finding.icon} ` }
            : { fg: Palette.green, text: '✓ ' },
          {
            bold: true,
            fg: Palette.text,
            text: ToolName[tool].replace(/^the /, '').padEnd(nameRoom(rect.w)),
          },
          {
            fg: Palette.muted,
            text: open > 0 ? ` ${open} open` : ` ${caught.length} fixed`,
          },
        ],
        rect.w,
      );
    });
};

/**
 * Describes what the checks caught on one pull request, whichever of its agents wrote it.
 */
interface CaughtRow {
  developer: string;
  findings: FindingRow[];
  name: string;
}

/**
 * Returns the change a finding was made on: the pull request, else the issue its agent works on,
 * else 'other' for one the log ties to neither.
 */
const changeOf = (ctx: FrameContext, finding: FindingRow): Omit<CaughtRow, 'findings'> => {
  const agent = ctx.state.agents.find(entry => entry.id === finding.agentId);
  const number =
    agent === undefined ? finding.pullRequest : pullRequestOf(agent, ctx.state.pullRequests);
  const pull = number === null ? undefined : lookup(ctx.state.pullRequests, number);
  return {
    developer: agent?.developer ?? pull?.author ?? '',
    name: number === null ? (agent === undefined ? 'other' : agentLabel(agent)) : `#${number}`,
  };
};

/**
 * Returns what was caught on each pull request, by number, every finding in exactly one row.
 */
const caughtByChange = (ctx: FrameContext, findings: readonly FindingRow[]): CaughtRow[] => {
  const rows = new Map<string, CaughtRow>();
  for (const finding of findings) {
    const change = changeOf(ctx, finding);
    const row = rows.get(change.name) ?? { ...change, findings: [] };
    row.findings.push(finding);
    rows.set(change.name, row);
  }
  return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
};

/**
 * Says how many findings are fixed, or how many are open while any is.
 */
const countOf = (findings: readonly FindingRow[]): string => {
  const open = findings.filter(finding => finding.fixed === null).length;
  return open > 0 ? `${open} open` : `${findings.filter(isFixed).length} fixed`;
};

/**
 * Renders what every check caught over the whole run, for once no agent writes any more: the
 * stages, the tools, then the pull requests they caught something in.
 */
export const drawCodeTotals = (grid: Grid, ctx: FrameContext, rect: Rect): void => {
  const { activity } = ctx.state;
  const wrote = writersOf(ctx.state);
  /* A test that failed on a change that merged passed before it did, though no check says who fixed
     it. */
  const merged = Object.values(ctx.state.pullRequests).every(row => row.merged);
  const findings = Object.values(activity.findings).map(
    (finding): FindingRow =>
      merged && finding.fixed === null && ToolName[finding.tool] === ToolName.tests
        ? {
            ...finding,
            fixed: { by: 'agent', display: finding.raisedDisplay, stage: finding.stage },
          }
        : finding,
  );
  grid.segments(
    rect.x,
    rect.y,
    [
      { bold: true, fg: Palette.title, text: 'THE RUN' },
      { fg: Palette.muted, text: `  ${plural(wrote.length, 'agent')}` },
    ],
    rect.w,
  );
  const reached: Dossier['reached'] = wrote.reduce(
    (stages, { id }) => ({ ...stages, ...dossierOf(ctx, id)?.reached }),
    {},
  );
  const { failed = 0 } = tally(activity.ciRuns.map(run => run.state));
  const caught = caughtByChange(ctx, findings);
  const listH = CodeStages.length + 1 + new Set(findings.map(finding => finding.tool)).size + 1;
  // The row under the title gives way where the pull requests need it.
  const top = rect.y + (2 + listH + caught.length > rect.h ? 1 : 2);
  drawStageList(
    grid,
    { ...rect, h: rect.y + rect.h - top, y: top },
    findings,
    { ...reached, ...(activity.ciRuns.length > 0 ? { ci: 0, push: 0 } : {}) },
    {},
    true,
    failed > 0 ? { ci: `${failed} fixed` } : {},
  );
  const y = top + listH;
  const room = Math.max(0, rect.y + rect.h - y);
  const shown = caught.length > room ? caught.slice(0, Math.max(0, room - 1)) : caught;
  if (shown.length < caught.length && room > 0) {
    const rest = caught.slice(shown.length);
    grid.put(
      rect.x,
      y + shown.length,
      fit(
        `… ${rest.length} more`.padEnd(2 + nameRoom(rect.w)) +
          ` ${countOf(rest.flatMap(row => row.findings))}`,
        rect.w,
      ),
      { fg: Palette.muted },
    );
  }
  shown.forEach(({ developer, findings: own, name }, index) => {
    grid.segments(
      rect.x,
      y + index,
      [
        { fg: developerColor(ctx.state, developer), text: '■ ' },
        { fg: Palette.text, text: fit(name, nameRoom(rect.w)) },
        { fg: Palette.muted, text: ` ${countOf(own)}` },
      ],
      rect.w,
    );
  });
};

/**
 * Returns the rows a writer's checks take side by side: its name, the stages, the track, up to two
 * rows of badges, then a row for each thing caught.
 */
export const pipelineHeight = (ctx: FrameContext, { id }: Writer): number =>
  6 + (dossierOf(ctx, id)?.findings.length ?? 0);

/**
 * Renders one writer's work passing left to right through the checks, each finding a badge at the
 * stage that caught it, struck through once fixed.
 */
export const drawCodePipeline = (
  grid: Grid,
  ctx: FrameContext,
  rect: Rect,
  writer: undefined | Writer,
): void => {
  const { w, x, y: top } = rect;
  const last = top + rect.h - 1;
  if (writer === undefined) {
    grid.put(x, top, fit('No code written yet.', w), {
      fg: Palette.muted,
    });
    return;
  }
  const { display } = ctx;
  const dossier = dossierOf(ctx, writer.id);
  const color = developerColor(ctx.state, writer.developer);
  const writes = dossier?.writes ?? [];
  const files = writes.map(
    write =>
      `${baseName(write.file)}${write.count > 1 ? ` ×${write.count}` : ''}` +
      `${write.writtenDisplay === null ? ' (held)' : ''}`,
  );
  grid.segments(
    x,
    top,
    [
      { bold: true, fg: color, text: writer.label },
      { fg: Palette.muted, text: w < 60 ? '' : ` ${writer.role}  ` },
      w < 60
        ? { fg: Palette.muted, text: ` ${writer.role.replace('issue-', '')}` }
        : {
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
  const beside = stagesBeside(ctx, writer);
  let frontier = -1;
  let frontierAt = 0;
  CodeStages.forEach((stage, index) => {
    const reachedAt = writer.reached[stage];
    if (reachedAt !== undefined) {
      frontier = index;
      frontierAt = reachedAt;
    } else if (beside[stage] !== undefined) {
      frontier = index;
    }
  });
  const findings = (dossier?.findings ?? [])
    .map(id => findingOf(ctx, id))
    .filter((row): row is FindingRow => row !== undefined);
  if (w < 60 && rect.h >= 10) {
    drawStageList(
      grid,
      { ...rect, h: rect.h - 2, y: top + 2 },
      findings,
      writer.reached,
      beside,
      writer.isOver,
    );
    return;
  }
  const nameY = top + 1;
  const labels = cw - 3 >= 11 ? StageLabel : ShortLabel;
  /* Too narrow for a word a stage: the names take turns on two rows, each free to run over its
     neighbour's column. */
  const stagger = cw - 3 < 6;
  CodeStages.forEach((stage, index) => {
    const cx = x + index * cw;
    const at = writer.reached[stage];
    const lit = at !== undefined || beside[stage] !== undefined;
    const here = findings.filter(finding => finding.stage === stage);
    const newest = at !== undefined && display - at < 1.2;
    const tone = lit
      ? here.some(finding => finding.fixed === null)
        ? Palette.amber
        : WordLook[beside[stage] ?? 'clean'].color
      : Palette.faint;
    const bg = newest
      ? mix(Palette.background, tone, 0.35 * (1 - (display - at) / 1.2))
      : undefined;
    grid.segments(
      cx,
      nameY + (stagger ? index % 2 : 0),
      [
        { bg, bold: true, fg: tone, text: lit ? '✓' : GuardMarks.later.icon },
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
    const previous = frontier === 0 ? 0 : frontier - 1;
    const k = easeInOut(Math.min(1, (display - frontierAt) / SlideSeconds));
    const position = Math.round((previous + (frontier - previous) * k) * cw + 1);
    grid.put(x, trackY, '━'.repeat(position), { fg: mix(color, Palette.background, 0.3) });
    grid.put(x + position, trackY, '▶', { bold: true, fg: color });
  }

  /* Each stage's findings, as badges under it: what caught them and how many, struck through once
     fixed. */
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
    const ruleName = plainRule(finding.rule);
    const parts: Segment[] = [
      { fg: Palette.faint, text: `${StageName[finding.stage]}`.padEnd(12) },
      ...(finding.injected
        ? [{ bold: true, fg: Palette.violet, text: PlantedWord[ctx.profile?.agents ?? 'live'] }]
        : []),
      {
        bold: true,
        fg: finding.severity === 'error' ? Palette.red : Palette.amber,
        strike: fixed !== null,
        text: `${ToolName[finding.tool]} `,
      },
      { fg: Palette.text, strike: fixed !== null, text: `${ruleName} ` },
      {
        fg: Palette.muted,
        strike: fixed !== null,
        text: `${baseName(finding.file)}:${finding.line}  `,
      },
      fixed === null
        ? {
            bold: true,
            fg: Palette.amber,
            text: `${GuardMarks.finding.icon} ${ctx.state.finished ? 'left open' : 'open'}`,
          }
        : {
            bg: fresh ? mix(Palette.background, Palette.green, 0.3) : undefined,
            bold: fresh,
            fg: Palette.green,
            text:
              `✓ ${FixedBy[fixed.by]}` +
              `${fixed.stage === finding.stage ? '' : ` at ${StageName[fixed.stage]}`}`,
          },
    ];
    /* The rule's name, then the file, give way in the middle, so the result at the end always
       shows. */
    const rule = parts.findIndex(part => part.text === `${ruleName} `);
    const total = parts.reduce((sum, part) => sum + width(part.text), 0);
    const short =
      total > w && finding.rule.includes('/')
        ? parts.map((part, at) =>
            at === rule ? { ...part, text: `${finding.rule.split('/').pop()} ` } : part,
          )
        : parts;
    grid.segments(x, y, squeeze(squeeze(short, w, rule), w, rule + 1), w);
    y += 1;
  }
};
