import type {
  ChangedBlock,
  ChangedFile,
  ComparableBlock,
  CompiledTrigger,
  FileClassification,
  IReviewFileClassifier,
  IsFormattingOnlyBlockOptions,
  ReviewFileClassifierOptions,
} from './types/index.mts';
import type { TestTrigger } from '../classifications/index.mts';

import { RegeneratedFiles } from '../../../../config/regeneration.mts';
import { DeletedTestTriggerName } from '../../../../config/review-selection.mts';
import { Lazy } from '../../../base/index.mts';
import { carriesGeneratedHeader } from '../../../regeneration/index.mts';
import { ruleMatcher } from '../../../rules/matcher.mts';
import { ReviewedFileContent } from '../classifications/constants.mts';

import {
  BlockComparison,
  ChangedFileKind,
  ChangedFileStatus,
  CodeSpanOrWhitespaceRunPattern,
  DashRunPattern,
  FormattingOnlyPaths,
  LineBreakSensitivePattern,
  LineCommentMarkers,
  LineEdgeSpacesPattern,
  MarkdownHardBreak,
  MarkdownHardBreakPattern,
  MarkdownSourcePaths,
  MarkdownTableDelimiterRowPattern,
  MovableLineBreakPaths,
  NormalizedDashRun,
  QuotedSpanOrWhitespaceRunPattern,
  StatefulRegExpFlags,
  UnreviewableReason,
} from './constants.mts';

const isMarkdownSourcePath = ruleMatcher(MarkdownSourcePaths);

/**
 * Copies a pattern without the flags that make it keep state from one match to the next.
 *
 * The method `RegExp.prototype.test`, on a pattern carrying the `g` or `y` flag, starts from the
 * `lastIndex` the previous match left, so one pattern tested against several added lines would miss
 * a line it matches.
 */
const statelessOf = (pattern: RegExp): RegExp =>
  new RegExp(pattern.source, pattern.flags.replace(StatefulRegExpFlags, ''));

const markdownLineOf = (line: string): string =>
  MarkdownTableDelimiterRowPattern.test(line)
    ? line.replaceAll(DashRunPattern, NormalizedDashRun)
    : line;

const collapsedRunOf = (
  run: string,
  opener: string | undefined,
  offset: number,
  line: string,
): string => {
  if (opener !== undefined) {
    return run;
  }
  return offset === 0 || offset + run.length === line.length ? '' : ' ';
};

const comparableMarkdownLineOf = (line: string): string => {
  const comparable = markdownLineOf(line).replaceAll(
    CodeSpanOrWhitespaceRunPattern,
    collapsedRunOf,
  );
  return comparable !== '' && MarkdownHardBreakPattern.test(line)
    ? `${comparable}${MarkdownHardBreak}`
    : comparable;
};

const comparableCodeLineOf = (line: string): string =>
  line.replaceAll(QuotedSpanOrWhitespaceRunPattern, collapsedRunOf);

const comparableLinesOf = (path: string, lines: readonly string[]): string[] =>
  lines.map(isMarkdownSourcePath(path) ? comparableMarkdownLineOf : comparableCodeLineOf);

const joinedTextOf = (lines: readonly string[]): string =>
  lines.filter(line => line !== '').join(' ');

const isSameLines = ({ added, removed }: ComparableBlock): boolean =>
  removed.length === added.length && removed.every((line, index) => line === added.at(index));

const trimmedLineOf = (line: string): string => line.replaceAll(LineEdgeSpacesPattern, '');

const isCollapsedSameBlock = (
  { added: addedLines, removed: removedLines }: ComparableBlock,
  { lineBreaksMayMove, path }: IsFormattingOnlyBlockOptions,
): boolean => {
  const removed = comparableLinesOf(path, removedLines);
  const added = comparableLinesOf(path, addedLines);
  const text = joinedTextOf(removed);
  if (text === '' || text !== joinedTextOf(added)) {
    return false;
  }
  if (isSameLines({ added, removed })) {
    return true;
  }
  return (
    lineBreaksMayMove &&
    !removed.some(line => LineCommentMarkers.some(marker => line.includes(marker))) &&
    ![...removed, ...added].some(line => LineBreakSensitivePattern.test(line))
  );
};

const isFormattingOnlyBlock = (
  { addedLines, comparison, removedLines }: ChangedBlock,
  options: IsFormattingOnlyBlockOptions,
): boolean => {
  switch (comparison) {
    case BlockComparison.Collapsed:
      return isCollapsedSameBlock({ added: addedLines, removed: removedLines }, options);
    case BlockComparison.Exact:
      return isSameLines({ added: addedLines, removed: removedLines });
    case BlockComparison.Trimmed:
      return isSameLines({
        added: addedLines.map(trimmedLineOf),
        removed: removedLines.map(trimmedLineOf),
      });
    case null:
      return false;
  }
};

/**
 * Classifies the changed files of a review against the file rules of a review config, the
 * regenerated-files list, the generated-file headers, the paths in scope of the review where
 * it is given them, the paths cut to fit the review's size ceiling, the paths whose change may
 * be formatting only and the paths whose line breaks such a change may move.
 *
 * Where the classifier is given the only paths a pass reviews, a file that would otherwise be
 * reviewed and sits outside them is left out as {@link UnreviewableReason.EarlierPass}, and a file
 * already unreviewable keeps its own reason.
 */
export class ReviewFileClassifier implements IReviewFileClassifier {
  readonly #compiled: Lazy<{
    readonly isDeletedReviewed: (path: string) => boolean;
    readonly isFormattingOnlyExcluded: (path: string) => boolean;
    readonly isFormattingOnlyKind: (path: string) => boolean;
    readonly isLineBreakMovable: (path: string) => boolean;
    readonly isProse: (path: string) => boolean;
    readonly isRegenerated: (path: string) => boolean;
    readonly isTest: (path: string) => boolean;
    readonly isUnreviewable: (path: string) => boolean;
    readonly triggers: readonly CompiledTrigger[];
  }>;
  readonly #cut: ReadonlySet<string>;
  readonly #delta: ReadonlySet<string> | undefined;
  readonly #only: ReadonlySet<string> | undefined;

  private constructor({ config, cut = new Set(), delta, only }: ReviewFileClassifierOptions) {
    this.#cut = cut;
    this.#delta = delta;
    this.#only = only;
    this.#compiled = new Lazy(() => ({
      isDeletedReviewed: ruleMatcher(config.files.deleted.reviewed),
      isFormattingOnlyExcluded: ruleMatcher(config.files.formattingOnly.exclude),
      isFormattingOnlyKind: ruleMatcher(FormattingOnlyPaths),
      isLineBreakMovable: ruleMatcher(MovableLineBreakPaths),
      isProse: ruleMatcher(config.files.prose),
      isRegenerated: ruleMatcher(RegeneratedFiles.map(({ pattern }) => pattern)),
      isTest: ruleMatcher(config.files.tests.match),
      isUnreviewable: ruleMatcher(config.files.unreviewable),
      triggers: Object.entries(config.files.tests.triggers).map(([name, trigger]) =>
        ReviewFileClassifier.#compiledTrigger(name, trigger),
      ),
    }));
  }

  static #compiledTrigger(name: string, { addedLines, paths }: TestTrigger): CompiledTrigger {
    const matchesPath = paths === undefined ? undefined : ruleMatcher(paths);
    const patterns = addedLines?.map(statelessOf);
    return {
      matches: ({ blocks, path }) =>
        (matchesPath === undefined || matchesPath(path)) &&
        (patterns === undefined ||
          (blocks?.some(block =>
            block.addedLines.some(line => patterns.some(pattern => pattern.test(line))),
          ) ??
            false)),
      name,
    };
  }

  static #unreviewable(path: string, reason: UnreviewableReason): FileClassification {
    return { kind: ChangedFileKind.Unreviewable, path, reason };
  }

  #changed(file: ChangedFile): FileClassification {
    if (!this.#compiled.value.isFormattingOnlyKind(file.path)) {
      return this.#reviewed(file, []);
    }
    if (this.#compiled.value.isFormattingOnlyExcluded(file.path)) {
      return this.#reviewed(file, []);
    }
    return this.#isFormattingOnlyChange(file)
      ? ReviewFileClassifier.#unreviewable(file.path, UnreviewableReason.FormattingOnly)
      : this.#reviewed(file, []);
  }

  #classified(file: ChangedFile, addedTestTriggerNames: readonly string[]): FileClassification {
    const classification = this.#verdictOf(file, addedTestTriggerNames);
    switch (classification.kind) {
      case ChangedFileKind.Production:
      case ChangedFileKind.Test:
        return this.#only === undefined || this.#only.has(file.path)
          ? classification
          : ReviewFileClassifier.#unreviewable(file.path, UnreviewableReason.EarlierPass);
      case ChangedFileKind.Unreviewable:
        return classification;
    }
  }

  #deletesTest(file: ChangedFile): boolean {
    switch (file.status) {
      case ChangedFileStatus.Added:
      case ChangedFileStatus.Modified:
      case ChangedFileStatus.Renamed:
        return false;
      case ChangedFileStatus.Deleted:
        return this.#leftOutReasonOf(file) === null && this.#compiled.value.isTest(file.path);
    }
  }

  /**
   * Decides whether every block of a file's change differs from the text it replaced in formatting
   * alone.
   *
   * A block moved within a file is a change a review reads, and its lines are removed in one run
   * and added in another, so each contiguous run of removed and added lines is compared alone.
   */
  #isFormattingOnlyChange({ blocks, path }: ChangedFile): boolean {
    if (blocks === null || blocks.length === 0) {
      return false;
    }
    const options = { lineBreaksMayMove: this.#compiled.value.isLineBreakMovable(path), path };
    return blocks.every(block => isFormattingOnlyBlock(block, options));
  }

  #leftOutReasonOf(file: ChangedFile): null | UnreviewableReason {
    if (file.linguistGenerated) {
      return UnreviewableReason.Gitattributes;
    }
    if (this.#compiled.value.isRegenerated(file.path)) {
      return UnreviewableReason.Regenerated;
    }
    if (this.#compiled.value.isUnreviewable(file.path)) {
      return UnreviewableReason.UnreviewableGlob;
    }
    if (carriesGeneratedHeader(file.path, file.leadingLines)) {
      return UnreviewableReason.Header;
    }
    return null;
  }

  #production(path: string): FileClassification {
    return {
      content: this.#compiled.value.isProse(path)
        ? ReviewedFileContent.Prose
        : ReviewedFileContent.Code,
      kind: ChangedFileKind.Production,
      path,
    };
  }

  #reviewed(file: ChangedFile, matchedTriggerNames: readonly string[]): FileClassification {
    if (!this.#compiled.value.isTest(file.path)) {
      return this.#production(file.path);
    }
    return this.#tested(file, matchedTriggerNames);
  }

  #tested(file: ChangedFile, matchedTriggerNames: readonly string[]): FileClassification {
    const triggers = this.#compiled.value.triggers.flatMap(trigger =>
      matchedTriggerNames.includes(trigger.name) || trigger.matches(file) ? [trigger.name] : [],
    );
    return {
      kind: ChangedFileKind.Test,
      path: file.path,
      triggered: file.blocks === null || triggers.length > 0,
      triggers,
    };
  }

  #verdictOf(file: ChangedFile, addedTestTriggerNames: readonly string[]): FileClassification {
    const reason = this.#leftOutReasonOf(file);
    if (reason !== null) {
      return ReviewFileClassifier.#unreviewable(file.path, reason);
    }
    if (this.#delta !== undefined && !this.#delta.has(file.path)) {
      return ReviewFileClassifier.#unreviewable(file.path, UnreviewableReason.OutsideDelta);
    }
    if (this.#cut.has(file.path)) {
      return ReviewFileClassifier.#unreviewable(file.path, UnreviewableReason.SizeCeiling);
    }
    switch (file.status) {
      case ChangedFileStatus.Added:
        return this.#reviewed(file, addedTestTriggerNames);
      case ChangedFileStatus.Deleted:
        if (this.#compiled.value.isTest(file.path)) {
          return this.#tested(file, [DeletedTestTriggerName]);
        }
        return this.#compiled.value.isDeletedReviewed(file.path)
          ? this.#production(file.path)
          : ReviewFileClassifier.#unreviewable(file.path, UnreviewableReason.Deleted);
      case ChangedFileStatus.Modified:
        return this.#changed(file);
      case ChangedFileStatus.Renamed:
        return file.pureRename
          ? ReviewFileClassifier.#unreviewable(file.path, UnreviewableReason.PureRename)
          : this.#changed(file);
    }
  }

  public static of(options: ReviewFileClassifierOptions): ReviewFileClassifier {
    return new ReviewFileClassifier(options);
  }

  public classify(files: readonly ChangedFile[]): readonly FileClassification[] {
    const addedTestTriggerNames = files.some(file => this.#deletesTest(file))
      ? [DeletedTestTriggerName]
      : [];
    return files.map(file => this.#classified(file, addedTestTriggerNames));
  }
}
