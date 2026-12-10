import type { Palette } from '../render/palette.mts';
import type { RulesUsageFigures, RulesUsageTotals } from '../rules-usage.mts';

const RulesLabel = 'rules';
const RowNameWidth = 8;
const SubagentsIndent = 2;
const ThousandTokens = 1000;
const HundredTokens = 100;

export interface RulesRowOptions {
  readonly gutter: number;
  readonly reportPath: string;
  readonly usage: RulesUsageTotals;
}

export interface RenderedRulesRows {
  readonly distinct: string;
  readonly primary: string;
  readonly subagents: string;
}

type RulesCells = Readonly<
  Record<'files' | 'loadedFiles' | 'loadedTokens' | 'readFiles' | 'readTokens' | 'tokens', string>
>;

interface RulesTableRowOptions {
  readonly figure: (column: keyof RulesCells) => string;
  readonly lead: string;
  readonly name: string;
}

/**
 * Renders the status line's rules rows, which report how many rule files a session loaded or read
 * and the tokens they are estimated to cost.
 */
export class RulesRow {
  private readonly gutter: number;
  private readonly reportPath: string;
  private readonly usage: RulesUsageTotals;

  constructor({ gutter, reportPath, usage }: RulesRowOptions) {
    this.gutter = gutter;
    this.reportPath = reportPath;
    this.usage = usage;
  }

  private static cellsOf(figures: RulesUsageFigures): RulesCells {
    return {
      files: String(figures.loadedFiles + figures.readFiles),
      loadedFiles: String(figures.loadedFiles),
      loadedTokens: RulesRow.formatTokens(figures.loadedTokens),
      readFiles: String(figures.readFiles),
      readTokens: RulesRow.formatTokens(figures.readTokens),
      tokens: RulesRow.formatTokens(figures.loadedTokens + figures.readTokens),
    };
  }

  private static formatTokens(tokens: number): string {
    if (tokens < ThousandTokens) {
      return String(Math.trunc(tokens));
    }
    const tenths = tokens / HundredTokens;
    const floor = Math.floor(tenths);
    const isTie = tenths - floor === 0.5;
    const rounded = isTie ? floor + (floor % 2) : Math.round(tenths);
    return `${(rounded / 10).toFixed(1)}k`;
  }

  private static tableRow(palette: Palette, { figure, lead, name }: RulesTableRowOptions): string {
    const slash = palette.dim('/');
    return [
      lead,
      palette.rules(name.padEnd(RowNameWidth)),
      ` ${figure('files')} ${palette.dim('files')}`,
      ` ${figure('tokens')} ${palette.dim('tok')}`,
      palette.bar,
      `${palette.dim('loaded')} ${figure('loadedFiles')} ${slash} ${figure('loadedTokens')}`,
      palette.bar,
      `${palette.dim('read')} ${figure('readFiles')} ${slash} ${figure('readTokens')}`,
    ].join('');
  }

  public render(palette: Palette): RenderedRulesRows {
    const reads = String(this.usage.summed.loadedFiles + this.usage.summed.readFiles);
    const tokens = RulesRow.formatTokens(
      this.usage.summed.loadedTokens + this.usage.summed.readTokens,
    );
    const primaryCells = RulesRow.cellsOf(this.usage.primary);
    const distinctCells = RulesRow.cellsOf(this.usage.distinct);
    const margin = Math.max(this.gutter, RulesLabel.length);

    const figureOf =
      (cells: RulesCells) =>
      (column: keyof RulesCells): string =>
        palette.emphasis(
          cells[column].padStart(
            Math.max(primaryCells[column].length, distinctCells[column].length),
          ),
        );
    return {
      distinct: RulesRow.tableRow(palette, {
        figure: figureOf(distinctCells),
        lead: palette.indent(margin),
        name: 'distinct',
      }),
      primary: RulesRow.tableRow(palette, {
        figure: figureOf(primaryCells),
        lead:
          palette.dim(palette.link(`file://${this.reportPath}`, RulesLabel)) +
          ' '.repeat(Math.max(0, this.gutter - RulesLabel.length)),
        name: 'primary',
      }),
      subagents:
        palette.indent(margin + SubagentsIndent) +
        palette.dim(
          `+${String(this.usage.subagents)} subagents: ${reads} reads, ${tokens} tok summed`,
        ),
    };
  }
}
