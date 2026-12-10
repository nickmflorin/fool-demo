import type { StatuslineTheme } from '../toggles.mts';

type Rgb = readonly [red: number, green: number, blue: number];

interface PaletteColors {
  readonly dim: Rgb;
  readonly dirty: Rgb;
  readonly git: Rgb;
  readonly gray: Rgb;
  readonly model: Rgb;
  readonly pipe: Rgb;
  readonly pullRequest: Rgb;
  readonly rules: Rgb;
  readonly separator: Rgb;
  readonly text: Rgb;
}

const Escape = '\u001B';
const Reset = `${Escape}[0m`;
const Bold = `${Escape}[1m`;

const DarkColors: PaletteColors = {
  dim: [136, 135, 128],
  dirty: [239, 159, 39],
  git: [151, 196, 89],
  gray: [190, 190, 190],
  model: [156, 203, 250],
  pipe: [66, 65, 62],
  pullRequest: [196, 190, 250],
  rules: [93, 202, 165],
  separator: [95, 94, 90],
  text: [180, 178, 169],
};

const LightColors: PaletteColors = {
  dim: [136, 135, 128],
  dirty: [133, 79, 11],
  git: [59, 109, 17],
  gray: [170, 170, 170],
  model: [12, 70, 135],
  pipe: [205, 203, 196],
  pullRequest: [66, 56, 160],
  rules: [15, 110, 86],
  separator: [180, 178, 169],
  text: [95, 94, 90],
};

/**
 * Paints text for a terminal in the colors of one theme.
 */
export class Palette {
  public get bar(): string {
    return ` ${this.pipe('│')} `;
  }

  private readonly colors: PaletteColors;

  constructor(theme: StatuslineTheme) {
    this.colors = theme === 'light' ? LightColors : DarkColors;
  }

  private static paint(color: Rgb, text: string): string {
    return `${Escape}[38;2;${color[0]};${color[1]};${color[2]}m${text}${Reset}`;
  }

  public dim(text: string): string {
    return Palette.paint(this.colors.dim, text);
  }

  public dirty(text: string): string {
    return Palette.paint(this.colors.dirty, text);
  }

  public emphasis(text: string): string {
    return `${Bold}${Palette.paint(this.colors.text, text)}`;
  }

  public git(text: string): string {
    return Palette.paint(this.colors.git, text);
  }

  public gray(text: string): string {
    return Palette.paint(this.colors.gray, text);
  }

  /**
   * Builds the indent that starts a status line row.
   *
   * The terminal trims whitespace at the start of a row, so the spaces follow a reset escape, which
   * leaves them mid-line. Dropping the reset brings back a row pinned to the left edge.
   */
  public indent(width: number): string {
    return width > 0 ? `${Reset}${' '.repeat(width)}` : '';
  }

  public link(url: string, text: string): string {
    return `${Escape}]8;;${url}${Escape}\\${text}${Escape}]8;;${Escape}\\`;
  }

  public model(text: string): string {
    return Palette.paint(this.colors.model, text);
  }

  public pipe(text: string): string {
    return Palette.paint(this.colors.pipe, text);
  }

  public pullRequest(text: string): string {
    return Palette.paint(this.colors.pullRequest, text);
  }

  public rules(text: string): string {
    return Palette.paint(this.colors.rules, text);
  }

  public separator(text: string): string {
    return Palette.paint(this.colors.separator, text);
  }

  public text(text: string): string {
    return Palette.paint(this.colors.text, text);
  }
}
