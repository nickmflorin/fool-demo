import { PassThrough } from 'node:stream';

/**
 * One mouse report from the terminal, in 0-based cells.
 */
export interface MouseEvent {
  /**
   * 0 left, 1 middle, 2 right; for a wheel, -1 up and 1 down.
   */
  button: number;
  kind: 'down' | 'move' | 'up' | 'wheel';
  x: number;
  y: number;
}

const Sgr = /\x1b\[<(\d+);(\d+);(\d+)([Mm])/g;
/**
 * A tail that could still grow into a mouse report: held until the next chunk or the flush timer.
 */
const Partial = /\x1b(\[(<[\d;]*)?)?$/;
/**
 * Milliseconds a lone escape waits for the rest of a sequence before it goes to Ink as the Escape key.
 */
const FlushMs = 15;
/**
 * Milliseconds a started mouse report (`ESC [ <`, which no key sends) waits for its end.
 */
const ReportFlushMs = 250;

/**
 * Parses the mouse reports out of `text`, returning them and what is left for the keyboard.
 */
export const splitMouse = (text: string): { events: MouseEvent[]; rest: string } => {
  const events: MouseEvent[] = [];
  const rest = text.replace(Sgr, (_match, code: string, col: string, row: string, end: string) => {
    const b = Number(code);
    const x = Number(col) - 1;
    const y = Number(row) - 1;
    if (b & 64) {
      events.push({ button: (b & 1) === 1 ? 1 : -1, kind: 'wheel', x, y });
    } else if (b & 32) {
      events.push({ button: b & 3, kind: 'move', x, y });
    } else {
      events.push({ button: b & 3, kind: end === 'M' ? 'down' : 'up', x, y });
    }
    return '';
  });
  return { events, rest };
};

/**
 * Defines the stdin Ink reads: the terminal's input with every SGR mouse report taken out and handed
 * to `onMouse`. A report split across two reads is put back together before it is parsed.
 */
export const mouseStdin = (
  source: NodeJS.ReadStream,
  onMouse: (event: MouseEvent) => void,
): NodeJS.ReadStream => {
  const proxy = new PassThrough() as unknown as NodeJS.ReadStream & PassThrough;
  let pending = '';
  let timer: NodeJS.Timeout | null = null;
  const flush = (): void => {
    timer = null;
    if (pending !== '') {
      proxy.write(pending);
    }
    pending = '';
  };
  source.setEncoding('utf8');
  source.on('data', (chunk: string) => {
    if (timer !== null) {
      clearTimeout(timer);
    }
    const { events, rest } = splitMouse(pending + chunk);
    for (const event of events) {
      onMouse(event);
    }
    const tail = Partial.exec(rest);
    pending = tail === null ? '' : tail[0];
    const now = tail === null ? rest : rest.slice(0, tail.index);
    if (now !== '') {
      proxy.write(now);
    }
    if (pending !== '') {
      timer = setTimeout(flush, pending.startsWith('\x1b[<') ? ReportFlushMs : FlushMs);
    }
  });
  Object.assign(proxy, {
    isTTY: true,
    ref: () => {
      source.ref();
      return proxy;
    },
    setRawMode: (on: boolean) => {
      source.setRawMode(on);
      return proxy;
    },
    unref: () => {
      source.unref();
      return proxy;
    },
  });
  return proxy;
};

/**
 * The escape sequences that turn every-motion SGR mouse reporting on and off.
 */
export const MouseOn = '\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h';
export const MouseOff = '\x1b[?1006l\x1b[?1003l\x1b[?1002l\x1b[?1000l';
