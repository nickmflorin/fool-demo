/**
 * Defines the characters after which a `/` opens a regex literal rather than dividing.
 *
 * The characters `<` and `>` are left out although a literal can follow either, because in a `.tsx`
 * file the `/` of a closing tag follows `<` on every line of markup, and reading those as openers
 * blanks the markup between two tags.
 */
const RegexOpeners = '(,=:[!&|?{;+-*%~^';

const RegexKeyword =
  /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw|new|do|else|await|yield)$/;

const opensRegex = (scanned: string): boolean => {
  const before = scanned.trimEnd();
  if (before === '') {
    return true;
  }
  return RegexOpeners.includes(before.slice(-1)) || RegexKeyword.test(before);
};

const blank = (text: string): string => text.replaceAll(/[^\n]/g, ' ');

const lineEnd = (text: string, start: number): number => {
  const end = text.indexOf('\n', start);
  return end === -1 ? text.length : end;
};

const quoteEnd = (text: string, start: number): number => {
  const quote = text.charAt(start);
  let index = start + 1;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === quote) {
      return index;
    }
    if (char === '\n') {
      return -1;
    }
    index += 1;
  }
  return -1;
};

const regexEnd = (text: string, start: number): number => {
  let index = start + 1;
  let inClass = false;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === '\\') {
      index += 2;
      continue;
    }
    if (char === '\n') {
      return -1;
    }
    if (inClass) {
      inClass = char !== ']';
    } else if (char === '[') {
      inClass = true;
    } else if (char === '/') {
      return index;
    }
    index += 1;
  }
  return -1;
};

interface Scan {
  /**
   * The index just past the last character the scan consumed.
   */
  readonly end: number;
  /**
   * The scanned text, with every literal's contents blanked.
   */
  readonly view: string;
}

const scanTemplate = (text: string, start: number): Scan => {
  let view = '`';
  let index = start + 1;
  while (index < text.length) {
    const char = text.charAt(index);
    if (char === '\\') {
      view += blank(text.slice(index, index + 2));
      index += 2;
    } else if (char === '`') {
      return { end: index + 1, view: `${view}\`` };
    } else if (text.startsWith('${', index)) {
      const expression = scanCode(text, { insideExpression: true, start: index + 2 });
      view += `\${${expression.view}}`;
      index = expression.end + 1;
    } else {
      view += char === '\n' ? char : ' ';
      index += 1;
    }
  }
  return { end: index, view };
};

interface ScanOptions {
  /**
   * Whether the scan is inside a template's `${…}`, where the `}` closing it ends the scan.
   */
  readonly insideExpression: boolean;
  readonly start: number;
}

const scanCode = (text: string, { insideExpression, start }: ScanOptions): Scan => {
  let view = '';
  let depth = 0;
  let index = start;
  while (index < text.length) {
    const char = text.charAt(index);
    const pair = text.slice(index, index + 2);
    if (pair === '//') {
      const stop = lineEnd(text, index);
      view += text.slice(index, stop);
      index = stop;
    } else if (pair === '/*') {
      const close = text.indexOf('*/', index + 2);
      const stop = close === -1 ? text.length : close + 2;
      view += text.slice(index, stop);
      index = stop;
    } else if (char === "'" || char === '"') {
      const close = quoteEnd(text, index);
      view += close === -1 ? char : `${char}${blank(text.slice(index + 1, close))}${char}`;
      index = close === -1 ? index + 1 : close + 1;
    } else if (char === '`') {
      const template = scanTemplate(text, index);
      view += template.view;
      index = template.end;
    } else if (char === '/' && opensRegex(view) && regexEnd(text, index) !== -1) {
      const close = regexEnd(text, index);
      view += `/${blank(text.slice(index + 1, close))}/`;
      index = close + 1;
    } else if (insideExpression && char === '}' && depth === 0) {
      return { end: index, view };
    } else {
      if (char === '{') {
        depth += 1;
      } else if (char === '}') {
        depth -= 1;
      }
      view += char;
      index += 1;
    }
  }
  return { end: index, view };
};

/**
 * Reads a node file's text as its code alone: the contents of every string, template and regex
 * literal are blanked to spaces, and everything else, comments included, is kept in place.
 *
 * A scan over the raw text reads a literal's contents as code, so a fixture held in a string or a
 * template reads as the constructs it spells rather than as text. Blanking keeps every line's
 * length and the line count, so an offset into the view is an offset into the file.
 *
 * @returns {string} The view, the same length as the text.
 */
export const blankLiterals = (text: string): string =>
  scanCode(text, { insideExpression: false, start: 0 }).view;

/**
 * Removes every comment from a node file's code.
 *
 * English in a comment spells words such as `as` or `any`, which must not read as the code
 * constructs those words also name.
 */
export const withoutComments = (code: string): string =>
  code.replaceAll(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
