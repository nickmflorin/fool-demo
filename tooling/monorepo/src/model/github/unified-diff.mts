import type {
  DiffChangeBlock,
  DiffFileSection,
  DiffHunkCursor,
  DiffHunkRange,
  DiffLineText,
  DiffReadState,
  DiffRenames,
  DiffTexts,
} from './types.mts';

import { Lazy } from '../base/lazy.mts';

/**
 * Defines the new-file line numbers a diff shows, keyed by file path.
 *
 * GitHub rejects an inline comment on any line outside the diff, so only these lines can carry one.
 */
export type DiffLines = ReadonlyMap<string, ReadonlySet<number>>;

const HunkHeaderPattern = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;

const TrailingTabPattern = /\t.*$/;

const GitHeaderPrefix = 'diff --git ';

const RenameFromPrefix = 'rename from ';

const RenameToPrefix = 'rename to ';

const QuotedPathPattern = /^"(.*)"$/;

// cspell:disable-next-line
const QuotedPathEscapePattern = /\\([0-7]{3}|["\\abfnrtv])/;

const QuotedPathEscapes = {
  '"': '"',
  '\\': '\\',
  a: '\u0007',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
  v: '\v',
} as const;

type QuotedPathEscape = keyof typeof QuotedPathEscapes;

const isQuotedPathEscape = (escape: string): escape is QuotedPathEscape =>
  Object.hasOwn(QuotedPathEscapes, escape);

const escapedBytesOf = (escape: string): Buffer =>
  isQuotedPathEscape(escape)
    ? Buffer.from(QuotedPathEscapes[escape])
    : Buffer.from([Number.parseInt(escape, 8)]);

/**
 * Reads a path git wrote in a diff header, undoing git's quoting where the path is quoted.
 *
 * Under its default `core.quotepath`, git quotes a path that holds a byte outside ASCII and writes
 * each such byte as an octal escape of the path's UTF-8 encoding, and it quotes `"`, `\` and
 * control characters whatever `core.quotepath` says. The escapes stand for bytes rather than
 * characters, so decoding each escape as a character of its own would split a multi-byte character.
 */
const unquotedPathOf = (path: string): string => {
  const quoted = QuotedPathPattern.exec(path)?.at(1);
  if (quoted === undefined) {
    return path;
  }
  return Buffer.concat(
    quoted
      .split(QuotedPathEscapePattern)
      .map((part, index) => (index % 2 === 0 ? Buffer.from(part) : escapedBytesOf(part))),
  ).toString();
};

const pathOf = (header: string, prefix: 'a/' | 'b/'): null | string => {
  const target = unquotedPathOf(header.slice(4).replace(TrailingTabPattern, ''));
  return target.startsWith(prefix) ? target.slice(prefix.length) : null;
};

const hunkEndOf = ({ count, start }: DiffHunkRange): number =>
  count === 0 ? start + 1 : start + count;

const emptySection = (): DiffFileSection => ({
  added: [],
  blocks: [],
  fromPath: null,
  hunkEnds: [],
  newLines: new Set(),
  oldToNew: new Map(),
  removed: [],
  rename: null,
  toPath: null,
});

const changeBlockOf = ({ cursor, section }: DiffReadState): DiffChangeBlock | undefined => {
  if (!cursor.inBlock) {
    section?.blocks.push({ added: [], removed: [] });
    cursor.inBlock = true;
  }
  return section?.blocks.at(-1);
};

const readBodyLine = (line: string, { cursor, section }: DiffReadState): void => {
  const marker = line.charAt(0);
  const text = line.slice(1);
  if (marker === '+') {
    const added = { line: cursor.newLine, text };
    section?.added.push(added);
    changeBlockOf({ cursor, section })?.added.push(added);
    section?.newLines.add(cursor.newLine);
    cursor.newLine += 1;
    cursor.newLeft -= 1;
  } else if (marker === '-') {
    const removed = { line: cursor.oldLine, text };
    section?.removed.push(removed);
    changeBlockOf({ cursor, section })?.removed.push(removed);
    section?.oldToNew.set(cursor.oldLine, null);
    cursor.oldLine += 1;
    cursor.oldLeft -= 1;
  } else {
    cursor.inBlock = false;
    section?.newLines.add(cursor.newLine);
    section?.oldToNew.set(cursor.oldLine, cursor.newLine);
    cursor.newLine += 1;
    cursor.newLeft -= 1;
    cursor.oldLine += 1;
    cursor.oldLeft -= 1;
  }
};

const readHunkHeader = (hunk: RegExpExecArray, { cursor, section }: DiffReadState): void => {
  const oldRange = { count: Number(hunk.at(2) ?? 1), start: Number(hunk.at(1)) };
  const newRange = { count: Number(hunk.at(4) ?? 1), start: Number(hunk.at(3)) };
  cursor.inBlock = false;
  cursor.newLeft = newRange.count;
  cursor.newLine = newRange.start;
  cursor.oldLeft = oldRange.count;
  cursor.oldLine = oldRange.start;
  section?.hunkEnds.push({ newEnd: hunkEndOf(newRange), oldEnd: hunkEndOf(oldRange) });
};

const sectionsOf = (diff: string): readonly DiffFileSection[] => {
  const sections: DiffFileSection[] = [];

  const opened = (): DiffFileSection => {
    const section = emptySection();
    sections.push(section);
    return section;
  };

  const cursor: DiffHunkCursor = {
    inBlock: false,
    newLeft: 0,
    newLine: 0,
    oldLeft: 0,
    oldLine: 0,
  };
  let current: DiffFileSection | null = null;
  let renameFrom: null | string = null;
  for (const line of diff.split('\n')) {
    if (cursor.oldLeft > 0 || cursor.newLeft > 0) {
      if (!line.startsWith('\\')) {
        readBodyLine(line, { cursor, section: current });
      }
      continue;
    }
    if (line.startsWith(GitHeaderPrefix)) {
      current = opened();
      renameFrom = null;
    } else if (line.startsWith(RenameFromPrefix)) {
      renameFrom = unquotedPathOf(line.slice(RenameFromPrefix.length));
    } else if (line.startsWith(RenameToPrefix) && current !== null && renameFrom !== null) {
      current.rename = { from: renameFrom, to: unquotedPathOf(line.slice(RenameToPrefix.length)) };
    } else if (line.startsWith('--- ') || line.startsWith('+++ ')) {
      current = current === null || current.hunkEnds.length > 0 ? opened() : current;
      if (line.startsWith('--- ')) {
        current.fromPath = pathOf(line, 'a/');
      } else {
        current.toPath = pathOf(line, 'b/');
      }
    } else {
      const hunk = HunkHeaderPattern.exec(line);
      if (hunk !== null) {
        readHunkHeader(hunk, { cursor, section: current });
      }
    }
  }
  return sections;
};

const linesOf = (sections: readonly DiffFileSection[]): DiffLines => {
  const lines = new Map<string, Set<number>>();
  for (const { newLines, toPath } of sections) {
    if (toPath !== null) {
      lines.set(toPath, new Set([...(lines.get(toPath) ?? []), ...newLines]));
    }
  }
  return lines;
};

const oldPathOf = ({ fromPath, rename }: DiffFileSection): null | string =>
  rename?.from ?? fromPath;

const textsOf = (
  sections: readonly DiffFileSection[],
  pick: (section: DiffFileSection) => readonly [null | string, readonly DiffLineText[]],
): DiffTexts =>
  new Map(
    sections.flatMap(section => {
      const [path, texts] = pick(section);
      return path === null ? [] : [[path, texts] as const];
    }),
  );

/**
 * Defines one contiguous run of lines a diff removes and adds inside a hunk, each with its line
 * number.
 */
export interface DiffBlockTexts {
  readonly added: readonly DiffLineText[];
  readonly removed: readonly DiffLineText[];
}

const FileStartPattern = /^(?=diff --git )/m;

const sectionPathOf = (text: string): null | string => {
  const section = sectionsOf(text).at(0);
  const path = section?.toPath ?? section?.rename?.to ?? section?.fromPath ?? null;
  if (path !== null) {
    return path;
  }
  const names = text.split('\n', 1).join('').slice(GitHeaderPrefix.length);
  const middle = (names.length - 1) / 2;
  return Number.isInteger(middle) ? pathOf(`+++ ${names.slice(middle + 1)}`, 'b/') : null;
};

const fileTextsOf = (diff: string): readonly (readonly [string, string])[] =>
  diff.split(FileStartPattern).flatMap(text => {
    const path = sectionPathOf(text);
    return path === null ? [] : [[path, text] as const];
  });

/**
 * Reads what a unified diff shows of each file it touches, and where an old-file line lands in the
 * new file, and how many bytes of the diff each file takes.
 */
export class UnifiedDiff {
  readonly #added: Lazy<DiffTexts>;
  readonly #addedText = new Lazy(
    (): ReadonlyMap<string, string> =>
      new Map(
        Array.from(
          this.added,
          ([path, lines]) => [path, lines.map(({ text }) => text).join('\n')] as const,
        ),
      ),
  );
  readonly #blocks: Lazy<ReadonlyMap<string, readonly DiffBlockTexts[]>>;
  readonly #fileTexts: Lazy<readonly (readonly [string, string])[]>;
  readonly #bytesByPath = new Lazy(
    (): Map<string, number> =>
      new Map(
        Array.from(
          Map.groupBy(this.#fileTexts.value, ([path]) => path),
          ([path, files]): [string, number] => [
            path,
            files.reduce((total, [, text]) => total + Buffer.byteLength(text), 0),
          ],
        ),
      ),
  );
  readonly #lines: Lazy<DiffLines>;
  readonly #removed: Lazy<DiffTexts>;
  readonly #renames: Lazy<DiffRenames>;
  readonly #sectionsByOldPath: Lazy<ReadonlyMap<string, DiffFileSection>>;

  private constructor(diff: string) {
    const sections = new Lazy(() => sectionsOf(diff));
    this.#fileTexts = new Lazy(() => fileTextsOf(diff));
    this.#blocks = new Lazy(
      () =>
        new Map(
          sections.value.flatMap(({ blocks, toPath }) =>
            toPath === null ? [] : [[toPath, blocks] as const],
          ),
        ),
    );
    this.#lines = new Lazy(() => linesOf(sections.value));
    this.#added = new Lazy(() =>
      textsOf(sections.value, section => [section.toPath, section.added]),
    );
    this.#removed = new Lazy(() =>
      textsOf(sections.value, section => [oldPathOf(section), section.removed]),
    );
    this.#renames = new Lazy(
      () =>
        new Map(
          sections.value.flatMap(({ rename }) =>
            rename === null ? [] : [[rename.from, rename.to] as const],
          ),
        ),
    );
    this.#sectionsByOldPath = new Lazy(
      () =>
        new Map(
          sections.value.flatMap(section => {
            const path = oldPathOf(section);
            return path === null ? [] : [[path, section] as const];
          }),
        ),
    );
  }

  /**
   * The lines the diff adds, with their new-file line numbers, keyed by the file's new path.
   */
  public get added(): DiffTexts {
    return this.#added.value;
  }

  /**
   * The text of the lines the diff adds to each file, one line per added line, keyed by the file's
   * new path.
   */
  public get addedText(): ReadonlyMap<string, string> {
    return this.#addedText.value;
  }

  /**
   * The contiguous runs of lines the diff removes and adds, in the diff's order, keyed by the
   * file's new path.
   */
  public get blocks(): ReadonlyMap<string, readonly DiffBlockTexts[]> {
    return this.#blocks.value;
  }

  /**
   * The bytes of diff text each file takes, keyed by its path at the head or, for a deleted file,
   * its old path, where a path the diff lists twice holds the sum of its sections.
   */
  public get bytesByPath(): ReadonlyMap<string, number> {
    return this.#bytesByPath.value;
  }

  /**
   * The new-file line numbers the diff shows, keyed by file path.
   */
  public get lines(): DiffLines {
    return this.#lines.value;
  }

  /**
   * The lines the diff removes, with their old-file line numbers, keyed by the file's old path.
   */
  public get removed(): DiffTexts {
    return this.#removed.value;
  }

  /**
   * The new path of each file the diff renames, keyed by its old path.
   *
   * The paths come from git's `rename from` and `rename to` lines, because the `diff --git` line
   * cannot be split reliably where a path contains ` b/`. Git writes those lines only with rename
   * detection on, so without it the map is empty.
   */
  public get renames(): DiffRenames {
    return this.#renames.value;
  }

  public static of(diff: string): UnifiedDiff {
    return new UnifiedDiff(diff);
  }

  /**
   * Maps a line of a file, named by its old path, to its line in the new revision, or null
   * where the diff removes the line or deletes the file.
   *
   * A path the diff does not touch keeps its line number, because git leaves an unchanged file
   * out of a diff, so the file is identical in both revisions.
   */
  public newLineOf(path: string, line: number): null | number {
    const section = this.#sectionsByOldPath.value.get(path);
    if (section === undefined) {
      return line;
    }
    if (section.toPath === null && section.rename === null) {
      return null;
    }
    const mapped = section.oldToNew.get(line);
    if (mapped !== undefined) {
      return mapped;
    }
    const above = section.hunkEnds.findLast(({ oldEnd }) => oldEnd <= line);
    return above === undefined ? line : line + above.newEnd - above.oldEnd;
  }

  /**
   * Cuts the diff down to the file sections of the given paths, as the diff wrote them, matching
   * each file by its path at the head or, for a deleted file, its old path.
   *
   * A binary or mode-only change is matched by its `diff --git` line, since git writes no `---` and
   * `+++` lines for either.
   */
  public textFor(paths: readonly string[]): string {
    const wanted = new Set(paths);
    return this.#fileTexts.value
      .flatMap(([path, text]) => (wanted.has(path) ? [text] : []))
      .join('');
  }
}
