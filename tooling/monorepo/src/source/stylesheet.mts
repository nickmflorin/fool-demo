const LineCommentStylesheet = /\.s[ac]ss$/;

const Whitespace = /\s/;

const Quotes: ReadonlySet<string> = new Set(['"', "'"]);

interface StylesheetComment {
  readonly anchor: number;
  readonly end: number;
  readonly start: number;
  readonly text: string;
}

interface StylesheetScanOptions {
  readonly path: string;
}

export interface StylesheetScan {
  readonly code: string;
  readonly comments: readonly StylesheetComment[];
}

const endOfComment = (text: string, start: number): number => {
  if (text.startsWith('/*', start)) {
    const close = text.indexOf('*/', start + 2);
    return close === -1 ? -1 : close + 2;
  }
  const newline = text.indexOf('\n', start);
  return newline === -1 ? text.length : newline;
};

const endOfQuoted = (text: string, start: number): number => {
  for (let index = start + 1; index < text.length; index += 1) {
    if (text.charAt(index) === '\\') {
      index += 1;
    } else if (text.charAt(index) === text.charAt(start)) {
      return index + 1;
    } else if (text.charAt(index) === '\n') {
      return index;
    }
  }
  return -1;
};

const isUnquotedUrl = (text: string, open: number): boolean => {
  if (text.slice(open - 3, open).toLowerCase() !== 'url') {
    return false;
  }
  let index = open + 1;
  while (index < text.length && Whitespace.test(text.charAt(index))) {
    index += 1;
  }
  return !Quotes.has(text.charAt(index));
};

const endOfUnquotedUrl = (text: string, open: number): number => {
  const close = text.indexOf(')', open);
  return close === -1 ? -1 : close + 1;
};

/**
 * Splits a stylesheet's text into its code and its comments, or returns null where a comment, a
 * string or an unquoted URL is left open.
 *
 * Each comment returned carries its `start` and `end` offsets in the text.
 */
export const scanStylesheet = (
  text: string,
  { path }: StylesheetScanOptions,
): null | StylesheetScan => {
  const hasLineComments = LineCommentStylesheet.test(path);
  const isIndented = path.endsWith('.sass');
  const comments: StylesheetComment[] = [];
  let code = '';
  let significant = 0;
  let index = 0;
  while (index < text.length) {
    const char = text.charAt(index);
    const isBlockComment = text.startsWith('/*', index);
    if (isBlockComment || (hasLineComments && text.startsWith('//', index))) {
      const end = endOfComment(text, index);
      if (end === -1) {
        return null;
      }
      comments.push({ anchor: significant, end, start: index, text: text.slice(index, end) });
      code += isBlockComment && !isIndented && !code.endsWith(' ') ? ' ' : '';
      index = end;
    } else if (Quotes.has(char) || (char === '(' && isUnquotedUrl(text, index))) {
      const end = char === '(' ? endOfUnquotedUrl(text, index) : endOfQuoted(text, index);
      if (end === -1) {
        return null;
      }
      code += text.slice(index, end);
      significant += end - index;
      index = end;
    } else {
      const end = char === '\\' ? index + 2 : index + 1;
      const isSpace = Whitespace.test(char);
      if (!isSpace || isIndented) {
        code += text.slice(index, end);
      } else if (!code.endsWith(' ')) {
        code += ' ';
      }
      significant += isSpace ? 0 : end - index;
      index = end;
    }
  }
  return { code: isIndented ? code : code.trim(), comments };
};
