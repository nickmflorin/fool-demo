/**
 * Defines the language tags a fenced code block is read as code under.
 */
export const CodeLanguage = Object.freeze({
  Bash: 'bash',
  Cjs: 'cjs',
  Css: 'css',
  Cts: 'cts',
  Go: 'go',
  Javascript: 'javascript',
  Js: 'js',
  Json: 'json',
  Jsx: 'jsx',
  Mjs: 'mjs',
  Mts: 'mts',
  Py: 'py',
  Python: 'python',
  Sass: 'sass',
  Scss: 'scss',
  Sh: 'sh',
  Shell: 'shell',
  Sql: 'sql',
  Toml: 'toml',
  Ts: 'ts',
  Tsx: 'tsx',
  Typescript: 'typescript',
  Yaml: 'yaml',
  Yml: 'yml',
  Zsh: 'zsh',
} as const);

export type CodeLanguage = (typeof CodeLanguage)[keyof typeof CodeLanguage];

/**
 * Defines the file extension a block tagged with each {@link CodeLanguage} is read as.
 *
 * Every spelling of one language reads as one extension, so a glob matching `*.ts` matches a block
 * tagged `typescript` as it matches one tagged `ts`, and `*.sh` matches `bash`, `shell` and `zsh`.
 */
export const CodeLanguageExtensions = {
  [CodeLanguage.Bash]: 'sh',
  [CodeLanguage.Cjs]: 'cjs',
  [CodeLanguage.Css]: 'css',
  [CodeLanguage.Cts]: 'cts',
  [CodeLanguage.Go]: 'go',
  [CodeLanguage.Javascript]: 'js',
  [CodeLanguage.Js]: 'js',
  [CodeLanguage.Json]: 'json',
  [CodeLanguage.Jsx]: 'jsx',
  [CodeLanguage.Mjs]: 'mjs',
  [CodeLanguage.Mts]: 'mts',
  [CodeLanguage.Py]: 'py',
  [CodeLanguage.Python]: 'py',
  [CodeLanguage.Sass]: 'sass',
  [CodeLanguage.Scss]: 'scss',
  [CodeLanguage.Sh]: 'sh',
  [CodeLanguage.Shell]: 'sh',
  [CodeLanguage.Sql]: 'sql',
  [CodeLanguage.Toml]: 'toml',
  [CodeLanguage.Ts]: 'ts',
  [CodeLanguage.Tsx]: 'tsx',
  [CodeLanguage.Typescript]: 'ts',
  [CodeLanguage.Yaml]: 'yaml',
  [CodeLanguage.Yml]: 'yml',
  [CodeLanguage.Zsh]: 'sh',
} as const satisfies Readonly<Record<CodeLanguage, string>>;

const FenceOpening = /^[ \t]*(?:`{3,}|~{3,})/;

const FenceClosing = /^[ \t]*(?:`{3,}|~{3,})[ \t]*$/;

/**
 * Defines the carriage return a line split on newlines keeps from a page with CRLF line endings.
 */
const TrailingCarriageReturn = /\r$/;

const AfterLanguageTag = /[^\w+-].*$/;

/**
 * Narrows a fenced code block's language tag to a {@link CodeLanguage}.
 */
export const isCodeLanguage = (tag: string): tag is CodeLanguage =>
  Object.values(CodeLanguage).some(language => language === tag);

/**
 * Defines a fenced code block whose tag names a {@link CodeLanguage}, read as a file of that
 * language.
 */
export interface FencedSnippet {
  /**
   * The text between the fences, the fences excluded.
   */
  readonly code: string;
  /**
   * The file extension the block is read as, from {@link CodeLanguageExtensions}.
   */
  readonly extension: string;
  readonly language: CodeLanguage;
}

/**
 * Defines one fenced code block of a markdown page, whatever its tag.
 */
export interface FencedBlock {
  /**
   * The text between the fences, the fences excluded.
   */
  readonly code: string;
  /**
   * The offset in the page one past the block's code.
   */
  readonly end: number;
  /**
   * The offset in the page of the first line inside the fences.
   */
  readonly start: number;
  /**
   * The first word after the opening fence, lowercased, or empty where the fence carries none.
   */
  readonly tag: string;
}

const snippetsOf = ({ code, tag }: FencedBlock): FencedSnippet[] =>
  isCodeLanguage(tag) ? [{ code, extension: CodeLanguageExtensions[tag], language: tag }] : [];

interface OpenBlock {
  readonly fence: string;
  readonly lines: string[];
  readonly start: number;
  readonly tag: string;
}

const blockOf = ({ lines, start, tag }: OpenBlock): FencedBlock => {
  const code = lines.join('\n');
  return { code, end: start + code.length, start, tag };
};

const closesBlock = (line: string, { fence }: Pick<OpenBlock, 'fence'>): boolean =>
  FenceClosing.test(line.replace(TrailingCarriageReturn, '')) && line.trim().startsWith(fence);

const openingOf = (line: string, { start }: { readonly start: number }): null | OpenBlock => {
  const opening = FenceOpening.exec(line);
  return opening === null
    ? null
    : {
        fence: opening[0].trimStart(),
        lines: [],
        start,
        tag: line.slice(opening[0].length).trimStart().replace(AfterLanguageTag, '').toLowerCase(),
      };
};

/**
 * Lists the fenced code blocks of a markdown page in page order, where a block left unclosed runs
 * to the end of the page.
 *
 * A block closes only on a fence of its opening's character at least as long as its opening, as
 * CommonMark specifies, so a block that shows a shorter fence keeps that fence as code.
 */
export const fencedBlocks = (markdown: string): FencedBlock[] => {
  const blocks: FencedBlock[] = [];
  let open: null | OpenBlock = null;
  let offset = 0;
  for (const line of markdown.split('\n')) {
    const next = offset + line.length + 1;
    if (open === null) {
      open = openingOf(line, { start: Math.min(next, markdown.length) });
    } else if (closesBlock(line, open)) {
      blocks.push(blockOf(open));
      open = null;
    } else {
      open.lines.push(line);
    }
    offset = next;
  }
  return open === null ? blocks : [...blocks, blockOf(open)];
};

/**
 * Defines where a line of a markdown page sits against its fenced code blocks: opening one, inside
 * one, closing one, or outside every one.
 */
export const FenceLineKind = Object.freeze({
  Closing: 'closing',
  Inside: 'inside',
  None: 'none',
  Opening: 'opening',
} as const);

export type FenceLineKind = (typeof FenceLineKind)[keyof typeof FenceLineKind];

/**
 * Defines whether a line of each {@link FenceLineKind} sits outside every fenced code block.
 */
export const OutsideFenceByLineKind = {
  [FenceLineKind.Closing]: false,
  [FenceLineKind.Inside]: false,
  [FenceLineKind.None]: true,
  [FenceLineKind.Opening]: false,
} as const satisfies Record<FenceLineKind, boolean>;

/**
 * Lists the {@link FenceLineKind} of each line of a markdown page, in line order, with fences
 * opened and closed as {@link fencedBlocks} reads them.
 *
 * One CommonMark reading serves every caller, where a toggle that flips on any fence line misreads
 * a four-backtick or tilde fence that holds an inner fence line.
 */
export const fenceLineKindsOf = (markdown: string): FenceLineKind[] => {
  let open: null | OpenBlock = null;
  return markdown.split('\n').map(line => {
    if (open === null) {
      open = openingOf(line, { start: 0 });
      return open === null ? FenceLineKind.None : FenceLineKind.Opening;
    }
    if (closesBlock(line, open)) {
      open = null;
      return FenceLineKind.Closing;
    }
    return FenceLineKind.Inside;
  });
};

/**
 * Reports whether a line looks like a fence line, read alone with no page around it.
 */
export const isFenceLine = (line: string): boolean => FenceOpening.test(line);

/**
 * Reports whether any line of a text looks like a fence line, for an edit fragment read with no
 * surrounding page.
 */
export const hasFenceLine = (text: string): boolean => text.split('\n').some(isFenceLine);

/**
 * Defines what {@link withoutFencedLines} puts in place of a fenced line: `empty` keeps each line
 * at its index, and `spaces` keeps every character at its offset.
 */
export type FencedLineFill = 'empty' | 'spaces';

const FencedLineBlankers = {
  empty: () => '',
  spaces: (line: string) => ' '.repeat(line.length),
} as const satisfies Record<FencedLineFill, (line: string) => string>;

interface WithoutFencedLinesOptions {
  readonly fill: FencedLineFill;
}

/**
 * Blanks every line of a markdown page that opens, sits inside or closes a fenced code block.
 *
 * A marker or a heading shown inside a fenced example is not a live one. A caller that searches the
 * cleaned text and indexes the original picks the fill that keeps the positions it reads.
 */
export const withoutFencedLines = (text: string, { fill }: WithoutFencedLinesOptions): string => {
  const kinds = fenceLineKindsOf(text);
  return text
    .split('\n')
    .map((line, index) => {
      const kind = kinds.at(index);
      return kind !== undefined && OutsideFenceByLineKind[kind]
        ? line
        : FencedLineBlankers[fill](line);
    })
    .join('\n');
};

/**
 * Lists the fenced code blocks of a markdown page whose tag names a {@link CodeLanguage}, each read
 * as a file of that language.
 */
export const fencedSnippets = (markdown: string): FencedSnippet[] =>
  fencedBlocks(markdown).flatMap(block => snippetsOf(block));
