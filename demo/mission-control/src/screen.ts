import { Writable } from 'node:stream';

import type { Grid } from './render/grid.ts';

import { MouseOff, MouseOn } from './mouse.ts';

const Esc = '\x1b[';

/**
 * Seconds a drag must pause before the screen is cleared and drawn again at the new size.
 */
const ResizeSettleMs = 60;

/**
 * The terminal the control room owns while it runs: the alternate screen, so nothing of the shell shows and nothing
 * scrolls back to it, painted one whole frame at a time. Ink only reads keys; it writes into a stream nobody sees,
 * because its line-diffing leaves pieces of old frames behind when the window is resized.
 */
export class Screen {
  private entered = false;
  private last = '';
  private mouse = false;
  private settle: NodeJS.Timeout | null = null;

  constructor(private readonly out: NodeJS.WriteStream = process.stdout) {}

  /**
   * A stream with the terminal's size that swallows what is written to it, for Ink to render into.
   */
  static sink(out: NodeJS.WriteStream = process.stdout): NodeJS.WriteStream {
    const sink = new Writable({
      write: (_chunk, _encoding, done) => done(),
    }) as unknown as NodeJS.WriteStream;
    Object.defineProperty(sink, 'columns', { get: () => out.columns });
    Object.defineProperty(sink, 'rows', { get: () => out.rows });
    Object.defineProperty(sink, 'isTTY', { value: false });
    return sink;
  }

  /**
   * Paints the whole frame in one synchronized write, every row from its first column, nothing past the terminal's edge.
   */
  draw(grid: Grid): void {
    if (!this.entered || this.settle !== null) {
      return;
    }
    const cols = this.out.columns ?? grid.cols;
    const rows = this.out.rows ?? grid.rows + 1;
    const lines = grid.toAnsi(cols).split('\n').slice(0, rows);
    const frame =
      lines.map((line, index) => `${Esc}${index + 1};1H${line}${Esc}0m${Esc}K`).join('') +
      `${Esc}0m${Esc}J`;
    if (frame === this.last) {
      return;
    }
    this.last = frame;
    this.out.write(`${Esc}?2026h${frame}${Esc}?2026l`);
  }

  enter(): void {
    if (this.entered) {
      return;
    }
    this.entered = true;
    // Alternate screen, cursor hidden, no mouse reporting, and no wheel turned into arrow keys (alternate scroll mode).
    this.out.write(`${Esc}?1049h${Esc}?25l${MouseOff}${Esc}?1007l${Esc}2J${Esc}3J${Esc}H`);
    this.out.on('resize', this.resized);
    const restoreAndExit = (code: number) => (): void => {
      this.leave();
      process.exit(code);
    };
    process.once('SIGINT', restoreAndExit(130));
    process.once('SIGTERM', restoreAndExit(143));
    process.once('SIGHUP', restoreAndExit(129));
    process.once('uncaughtException', error => {
      this.leave();
      process.stderr.write(`${error.stack ?? String(error)}\n`);
      process.exit(1);
    });
    process.once('exit', () => this.leave());
  }

  /**
   * Gives the terminal back exactly as it was: the shell's screen, and the cursor.
   */
  leave(): void {
    if (!this.entered) {
      return;
    }
    this.entered = false;
    this.out.off('resize', this.resized);
    if (this.settle !== null) {
      clearTimeout(this.settle);
    }
    this.mouse = false;
    this.out.write(`${MouseOff}${Esc}0m${Esc}?25h${Esc}?1049l`);
  }

  /**
   * Called once a resize has settled, so the caller draws the next frame at the new size at once.
   */
  onResize: () => void = () => {};

  /**
   * Turns mouse reporting on or off, inside the alternate screen only.
   */
  setMouse(on: boolean): void {
    if (!this.entered || on === this.mouse) {
      return;
    }
    this.mouse = on;
    this.out.write(on ? MouseOn : MouseOff);
  }

  private readonly resized = (): void => {
    if (this.settle !== null) {
      clearTimeout(this.settle);
    }
    this.settle = setTimeout(() => {
      this.settle = null;
      this.last = '';
      this.out.write(`${Esc}0m${Esc}2J${Esc}3J${Esc}H`);
      this.onResize();
    }, ResizeSettleMs);
  };
}
