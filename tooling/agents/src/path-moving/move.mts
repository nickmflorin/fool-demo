import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { join as joinPosix, normalize, relative } from 'node:path/posix';

import { trackedFiles } from '@tooling/github/git/files';
import { git } from '@tooling/github/git/runner';
import { FenceLineKind, fenceLineKindsOf } from '@tooling/lib/markdown';
import { escapeRegExp } from '@tooling/lib/regexp';
import { isScriptPath } from '@tooling/monorepo/config/extensions';
import { Paths } from '@tooling/monorepo/config/paths';

import type { MovePair } from './remap.mts';

import { remapperOf } from './remap.mts';
import { resolveSpecifier, specifierFor } from './resolve.mts';
import { specifierRangesOf } from './specifiers.mts';

/**
 * Defines a line of a file that names a path a move changes and the command did not rewrite.
 */
export interface ListedSite {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

/**
 * Defines what a move changed and what it left for a reader.
 */
export interface MoveReport {
  /**
   * The lines in code files that name a moved path in a string or a comment, left as they are
   * because a fixture or an expected message that spells the old path is not a reference.
   */
  readonly listed: readonly ListedSite[];
  readonly moved: readonly MovePair[];
  /**
   * The files whose text was rewritten, with the number of references changed in each.
   */
  readonly rewritten: readonly { readonly count: number; readonly file: string }[];
  /**
   * The relative specifiers in a moved file that name no tracked file, which the move cannot fix.
   */
  readonly unresolved: readonly ListedSite[];
}

/**
 * Defines the checkout, the moves and what to leave alone.
 */
export interface MoveArgs {
  readonly cwd: string;
  /**
   * Whether to plan the move and report it without moving or writing anything.
   */
  readonly dryRun?: boolean;
  readonly pairs: readonly MovePair[];
  /**
   * The path prefixes whose files are never rewritten, dated documents that describe the past.
   */
  readonly skip?: readonly string[];
}

const StylesheetExtension = /\.(?:css|sass|scss)$/;

const StylesheetImport =
  /(@(?:forward|import|use)\s+(?:url\(\s*)?)(['"]?)(\.{1,2}\/[^\s"'();]+)\2/g;

const TextExtension = /\.(?:md|mdx|json|ya?ml|sh|toml|txt)$/;

const DefaultSkipped = [Paths.docs['engineering-journal'].withTrailingSlash];

const ManifestPathValue = /"(\.{1,2}\/[^"\n]*)"/g;

const ManifestFile = /(?:^|\/)(?:package|tsconfig[^/]*)\.json$/;

const DottedPath = /^\.{1,2}(?:\/|$)/;

const TrailingSlashes = /\/+$/;

const CaseRenameSuffix = '.case-rename';

const occurrencePatternOf = (pairs: readonly MovePair[]): RegExp =>
  new RegExp(
    `(?<![\\w./@-])(${pairs.map(({ from }) => escapeRegExp(from)).join('|')})(?![\\w-]|\\.\\w)`,
    'g',
  );

const lineOf = (text: string, index: number): number => text.slice(0, index).split('\n').length;

interface Rewrite {
  readonly count: number;
  readonly text: string;
  readonly unresolved: readonly ListedSite[];
}

interface RewriteArgs {
  readonly file: string;
  readonly remap: (path: string) => string;
  readonly text: string;
  readonly tracked: ReadonlySet<string>;
}

const repointCode = ({ file, remap, text, tracked }: RewriteArgs): Rewrite => {
  const unresolved: ListedSite[] = [];
  let result = text;
  let count = 0;
  for (const range of specifierRangesOf({ fileName: file, text }).toReversed()) {
    const resolved = resolveSpecifier({ importer: file, specifier: range.text, tracked });
    if (resolved === null) {
      if (DottedPath.test(range.text) && remap(file) !== file) {
        unresolved.push({ file, line: lineOf(text, range.start), text: range.text });
      }
      continue;
    }
    const target = remap(resolved.target);
    const importer = remap(file);
    if (target === resolved.target && importer === file) {
      continue;
    }
    const specifier = specifierFor({ form: resolved.form, importer, target });
    if (specifier !== range.text) {
      result = `${result.slice(0, range.start)}${specifier}${result.slice(range.end)}`;
      count += 1;
    }
  }
  return { count, text: result, unresolved: unresolved.toReversed() };
};

const repointStylesheet = ({ file, remap, text, tracked }: RewriteArgs): Rewrite => {
  const unresolved: ListedSite[] = [];
  let count = 0;

  const result = text.replaceAll(
    StylesheetImport,
    (whole, opening: string, quote: string, specifier: string, offset: number) => {
      const target = normalize(joinPosix(dirname(file), specifier));
      if (!tracked.has(target)) {
        if (remap(file) !== file) {
          unresolved.push({ file, line: lineOf(text, offset), text: specifier });
        }
        return whole;
      }

      const rewritten = specifierFor({
        form: 'exact',
        importer: remap(file),
        target: remap(target),
      });

      if (rewritten === specifier) {
        return whole;
      }
      count += 1;
      return `${opening}${quote}${rewritten}${quote}`;
    },
  );
  return { count, text: result, unresolved };
};

const InlineLink = /(\]\()(<?)([^\s)>]+)/g;

const LinkDefinition = /^(\s*\[[^\]]+\]:\s*<?)([^\s>]+)/;

const NotRelative = /^(?:[a-z][\d+.a-z-]*:|[#/?])/i;

const isTrackedPath = (path: string, tracked: ReadonlySet<string>): boolean =>
  tracked.has(path) || [...tracked].some(candidate => candidate.startsWith(`${path}/`));

const repointDestination = (
  destination: string,
  { file, remap, tracked }: Omit<RewriteArgs, 'text'>,
): { readonly missing: boolean; readonly value: string } => {
  const unchanged = { missing: false, value: destination };
  if (NotRelative.test(destination)) {
    return unchanged;
  }
  const hashAt = destination.search(/[#?]/);
  const suffix = hashAt === -1 ? '' : destination.slice(hashAt);
  const named = hashAt === -1 ? destination : destination.slice(0, hashAt);
  const path = normalize(joinPosix(dirname(file), named)).replace(/\/$/, '');
  if (!isTrackedPath(path, tracked)) {
    return { missing: true, value: destination };
  }
  const target = remap(path);
  if (target === path && remap(file) === file) {
    return unchanged;
  }
  const relativeTarget = relative(dirname(remap(file)), target) || '.';
  const dotted = named.startsWith('./') && !relativeTarget.startsWith('.') ? './' : '';
  const slash = named.endsWith('/') ? '/' : '';
  return { missing: false, value: `${dotted}${relativeTarget}${slash}${suffix}` };
};

const repointMarkdown = (context: RewriteArgs): Rewrite => {
  const unresolved: ListedSite[] = [];
  let count = 0;
  const kinds = fenceLineKindsOf(context.text);

  const lines = context.text.split('\n').map((line, index) => {
    if (kinds[index] !== FenceLineKind.None) {
      return line;
    }

    const repoint = (destination: string): string => {
      const { missing, value } = repointDestination(destination, context);
      if (missing && context.remap(context.file) !== context.file) {
        unresolved.push({ file: context.file, line: index + 1, text: destination });
      }
      count += value === destination ? 0 : 1;
      return value;
    };

    const definition = LinkDefinition.exec(line);
    if (definition !== null) {
      return `${definition[1]}${repoint(definition[2])}${line.slice(definition[0].length)}`;
    }
    return line.replaceAll(
      InlineLink,
      (_whole, open: string, angle: string, destination: string) =>
        `${open}${angle}${repoint(destination)}`,
    );
  });
  return { count, text: lines.join('\n'), unresolved };
};

const repointMarkdownAndPaths = (context: RewriteArgs, pattern: RegExp): Rewrite => {
  const linked = repointMarkdown(context);
  const full = replaceOccurrences(linked.text, pattern, context.remap);
  return { count: linked.count + full.count, text: full.text, unresolved: linked.unresolved };
};

const repointManifest = ({ file, remap, text }: RewriteArgs): Rewrite => {
  let count = 0;

  const result = text.replaceAll(ManifestPathValue, (whole, value: string) => {
    const old = normalize(joinPosix(dirname(file), value));
    const moved = remap(old);
    if (moved === old && remap(file) === file) {
      return whole;
    }
    const target = relative(dirname(remap(file)), moved);
    count += 1;
    return DottedPath.test(target) ? `"${target}"` : `"./${target}"`;
  });
  return { count, text: result, unresolved: [] };
};

const repointManifestAndPaths = (context: RewriteArgs, pattern: RegExp): Rewrite => {
  const dotted = repointManifest(context);
  const full = replaceOccurrences(dotted.text, pattern, context.remap);
  return { count: dotted.count + full.count, text: full.text, unresolved: [] };
};

const replaceOccurrences = (
  text: string,
  pattern: RegExp,
  remap: (path: string) => string,
): Rewrite => {
  let count = 0;

  const result = text.replaceAll(pattern, (_whole, path: string) => {
    count += 1;
    return remap(path);
  });
  return { count, text: result, unresolved: [] };
};

const listedSites = (file: string, text: string, pattern: RegExp): ListedSite[] => {
  const lines = text.split('\n');
  return [...text.matchAll(pattern)].map(match => {
    const line = lineOf(text, match.index);
    return {
      file,
      line,
      text: lines
        .slice(line - 1, line)
        .join('')
        .trim(),
    };
  });
};

const isCaseOnlyRename = (cwd: string, { from, to }: MovePair): boolean => {
  if (from === to || from.toLowerCase() !== to.toLowerCase() || !existsSync(join(cwd, to))) {
    return false;
  }
  const source = statSync(join(cwd, from));
  const destination = statSync(join(cwd, to));
  return source.ino === destination.ino && source.dev === destination.dev;
};

const moveWithGit = (cwd: string, pair: MovePair): void => {
  mkdirSync(dirname(join(cwd, pair.to)), { recursive: true });
  if (isCaseOnlyRename(cwd, pair)) {
    const intermediate = `${pair.to}${CaseRenameSuffix}`;
    git(['mv', pair.from, intermediate], { cwd });
    git(['mv', intermediate, pair.to], { cwd });
  } else {
    git(['mv', pair.from, pair.to], { cwd });
  }
};

const validate = ({ cwd, pairs }: MoveArgs, tracked: ReadonlySet<string>): void => {
  for (const { from, to } of pairs) {
    const isTracked = tracked.has(from) || [...tracked].some(path => path.startsWith(`${from}/`));
    if (!isTracked) {
      throw new Error(`${from} is not tracked, so it cannot be moved.`);
    }
    if (existsSync(join(cwd, to)) && !isCaseOnlyRename(cwd, { from, to })) {
      throw new Error(`${to} already exists.`);
    }
  }
};

/**
 * Moves files and folders with `git mv` and repoints what the move breaks:
 *
 * 1. Every relative specifier that names a moved file.
 * 2. Every relative specifier a moved file writes.
 * 3. Every relative `@import`, `@use` or `@forward` of a moved stylesheet.
 * 4. Every relative markdown link to or from a moved page.
 * 5. Every package manifest path.
 * 6. Every full path a document, script or configuration file spells.
 *
 * A rename that changes only a path's case moves through an intermediate name in two `git mv`
 * steps, because git on a case-insensitive disk needs that to rename a tracked file whose case
 * changes.
 */
export const movePaths = (args: MoveArgs): MoveReport => {
  const pairs = args.pairs.map(({ from, to }) => ({
    from: from.replace(TrailingSlashes, ''),
    to: to.replace(TrailingSlashes, ''),
  }));

  const tracked = new Set(trackedFiles(args.cwd));
  validate({ ...args, pairs }, tracked);
  const remap = remapperOf(pairs);
  const pattern = occurrencePatternOf(pairs);
  const edits = new Map<string, string>();
  const rewritten: { count: number; file: string }[] = [];
  const listed: ListedSite[] = [];
  const unresolved: ListedSite[] = [];
  for (const file of tracked) {
    const isCode = isScriptPath(file);
    if (
      (args.skip ?? DefaultSkipped).some(prefix => file.startsWith(prefix)) ||
      !(isCode || StylesheetExtension.test(file) || TextExtension.test(file))
    ) {
      continue;
    }
    const text = readFileSync(join(args.cwd, file), 'utf8');
    const context = { file, remap, text, tracked };
    if (isCode) {
      listed.push(...listedSites(file, text, pattern));
    }

    const result = isCode
      ? repointCode(context)
      : StylesheetExtension.test(file)
        ? repointStylesheet(context)
        : ManifestFile.test(file)
          ? repointManifestAndPaths(context, pattern)
          : /\.mdx?$/.test(file)
            ? repointMarkdownAndPaths(context, pattern)
            : replaceOccurrences(text, pattern, remap);

    unresolved.push(...result.unresolved);
    if (result.count > 0) {
      edits.set(file, result.text);
      rewritten.push({ count: result.count, file: remap(file) });
    }
  }
  if (args.dryRun !== true) {
    for (const pair of pairs) {
      moveWithGit(args.cwd, pair);
    }
    for (const [file, text] of edits) {
      writeFileSync(join(args.cwd, remap(file)), text);
    }
  }
  return { listed, moved: pairs, rewritten, unresolved };
};
