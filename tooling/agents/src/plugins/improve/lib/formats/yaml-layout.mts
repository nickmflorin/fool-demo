import type { LayoutDoc } from './types.mts';

type Mode = 'break' | 'flat';

type Command = {
  readonly doc: LayoutDoc;
  readonly indent: number;
  readonly mode: Mode;
};

type StructuralDoc = Extract<
  LayoutDoc,
  { readonly kind: 'fill' | 'group' | 'if-break' | 'indent' }
>;

interface ExpandContext {
  readonly pending: readonly Command[];
  readonly position: number;
}

interface IfBreakParts {
  readonly broken: LayoutDoc;
  readonly flat: LayoutDoc;
}

const PrintWidth = 100;
const IndentWidth = 2;
const SingleSpace = /(?<!^| ) (?! |$)/u;
const TrailingBlanks = /[ \t]+$/;

/**
 * Defines a line break that prints as a space where its group fits on one line, and as a newline
 * otherwise.
 */
export const layoutLine: LayoutDoc = { kind: 'line', soft: false };
/**
 * Defines a line break that prints as nothing where its group fits on one line, and as a newline
 * otherwise.
 */
export const layoutSoftline: LayoutDoc = { kind: 'line', soft: true };

/**
 * Groups a layout so its line breaks print flat where the whole group fits on the line, and broken
 * otherwise.
 */
export const layoutGroup = (contents: LayoutDoc): LayoutDoc => ({ contents, kind: 'group' });

/**
 * Indents the line breaks inside a layout by one level.
 */
export const layoutIndent = (contents: LayoutDoc): LayoutDoc => ({ contents, kind: 'indent' });

/**
 * Selects one of two layouts by whether the enclosing group printed broken or flat.
 */
export const layoutIfBreak = ({ broken, flat }: IfBreakParts): LayoutDoc => ({
  broken,
  flat,
  kind: 'if-break',
});

export const joinLayouts = (separator: LayoutDoc, docs: readonly LayoutDoc[]): LayoutDoc[] =>
  docs.flatMap((doc, index) => (index === 0 ? [doc] : [separator, doc]));

/**
 * Builds a layout that wraps text at its single spaces, packing as many words per line as fit.
 */
export const fillLayoutWords = (text: string): LayoutDoc => ({
  kind: 'fill',
  parts: text === '' ? [] : joinLayouts(layoutLine, text.split(SingleSpace)),
});

const textWidth = (text: string): number => [...text].length;

const isDocList = (doc: LayoutDoc): doc is readonly LayoutDoc[] => Array.isArray(doc);

const childCommands = (command: Command, docs: readonly LayoutDoc[]): Command[] =>
  docs.toReversed().map(doc => ({ ...command, doc }));

const fitCommands = (command: Command, doc: StructuralDoc): Command[] => {
  switch (doc.kind) {
    case 'fill':
      return childCommands(command, doc.parts);
    case 'group':
    case 'indent':
      return [{ ...command, doc: doc.contents }];
    case 'if-break':
      return [{ ...command, doc: command.mode === 'break' ? doc.broken : doc.flat }];
  }
};

const fits = (next: Command, rest: readonly Command[], width: number): boolean => {
  let remaining = width;
  let restIndex = rest.length;
  const commands: Command[] = [next];
  while (remaining >= 0) {
    const command = commands.pop() ?? (restIndex > 0 ? rest[--restIndex] : undefined);
    if (command === undefined) {
      return true;
    }
    const { doc, mode } = command;
    if (typeof doc === 'string') {
      remaining -= textWidth(doc);
    } else if (isDocList(doc)) {
      commands.push(...childCommands(command, doc));
    } else if (doc.kind !== 'line') {
      commands.push(...fitCommands(command, doc));
    } else if (mode === 'break') {
      return true;
    } else if (!doc.soft) {
      remaining -= 1;
    }
  }
  return false;
};

const fillCommands = (command: Command, parts: readonly LayoutDoc[], width: number): Command[] => {
  const content = parts.at(0);
  const whitespace = parts.at(1);
  const secondContent = parts.at(2);
  if (content === undefined) {
    return [];
  }
  const flat = (doc: LayoutDoc): Command => ({ ...command, doc, mode: 'flat' });
  const broken = (doc: LayoutDoc): Command => ({ ...command, doc, mode: 'break' });
  const contentCommand = fits(flat(content), [], width) ? flat(content) : broken(content);
  if (whitespace === undefined || secondContent === undefined) {
    return [contentCommand];
  }
  const remaining: Command = { ...command, doc: { kind: 'fill', parts: parts.slice(2) } };
  if (fits(flat([content, whitespace, secondContent]), [], width)) {
    return [remaining, flat(whitespace), flat(content)];
  }
  return [remaining, broken(whitespace), contentCommand];
};

const printCommands = (
  command: Command,
  doc: StructuralDoc,
  { pending, position }: ExpandContext,
): Command[] => {
  switch (doc.kind) {
    case 'fill':
      return fillCommands(command, doc.parts, PrintWidth - position);
    case 'group': {
      const flat: Command = { ...command, doc: doc.contents, mode: 'flat' };
      const fitsFlat = command.mode === 'flat' || fits(flat, pending, PrintWidth - position);
      return [fitsFlat ? flat : { ...command, doc: doc.contents }];
    }
    case 'if-break':
      return [{ ...command, doc: command.mode === 'break' ? doc.broken : doc.flat }];
    case 'indent':
      return [{ ...command, doc: doc.contents, indent: command.indent + IndentWidth }];
  }
};

export const printLayout = (doc: LayoutDoc, startColumn: number): string => {
  let out = '';
  let position = startColumn;
  const commands: Command[] = [{ doc, indent: startColumn, mode: 'break' }];
  for (let command = commands.pop(); command !== undefined; command = commands.pop()) {
    const { doc: current, indent: level, mode } = command;
    if (typeof current === 'string') {
      out += current;
      position += textWidth(current);
    } else if (isDocList(current)) {
      commands.push(...childCommands(command, current));
    } else if (current.kind !== 'line') {
      commands.push(...printCommands(command, current, { pending: commands, position }));
    } else if (mode === 'break') {
      out = `${out.replace(TrailingBlanks, '')}\n${' '.repeat(level)}`;
      position = level;
    } else if (!current.soft) {
      out += ' ';
      position += 1;
    }
  }
  return out;
};
