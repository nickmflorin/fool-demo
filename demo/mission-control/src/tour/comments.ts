import { extname } from 'node:path';

/**
 * Defines one way a language writes a comment, which runs to the end of its line where it has no
 * closing mark.
 */
interface CommentMark {
  close: null | string;
  open: string;
}

const Script: readonly CommentMark[] = [
  { close: '*/', open: '/*' },
  { close: null, open: '//' },
];

const Hash: readonly CommentMark[] = [{ close: null, open: '#' }];

const MarksByExtension: ReadonlyMap<string, readonly CommentMark[]> = new Map([
  ['.js', Script],
  ['.md', [{ close: '-->', open: '<!--' }]],
  ['.mjs', Script],
  ['.mts', Script],
  ['.sh', Hash],
  ['.ts', Script],
  ['.tsx', Script],
  ['.yaml', Hash],
  ['.yml', Hash],
]);

/**
 * Finds the numbers of a file's lines that hold a comment and nothing else.
 */
export const commentLines = (file: string, lines: readonly string[]): Set<number> => {
  const marks = MarksByExtension.get(extname(file)) ?? [];
  const found = new Set<number>();
  let close: null | string = null;
  for (const [index, line] of lines.entries()) {
    const text = line.trim();
    const mark = marks.find(({ open }) => text.startsWith(open));
    if (close !== null || mark !== undefined) {
      found.add(index + 1);
    }
    close ??= mark?.close ?? null;
    if (close !== null && text.includes(close)) {
      close = null;
    }
  }
  return found;
};
