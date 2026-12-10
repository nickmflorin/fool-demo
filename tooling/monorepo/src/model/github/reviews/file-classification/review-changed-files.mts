import type { Result } from '@tooling/lib/errors';

import type {
  ChangedBlock,
  ChangedFile,
  ChangedFileFacts,
  ChangedFileStatusEntry,
  ChangedFileText,
  IReviewChangedFiles,
  IReviewChangedFilesGit,
  RangeChangedFiles,
  ReviewChangedFilesOptions,
} from './types/index.mts';
import type { RevisionRange } from '../../../rebase/index.mts';
import type { DiffBlockTexts } from '../../unified-diff.mts';

import { GeneratedHeaderLineCount } from '../../../../config/generated-headers.mts';
import { UnifiedDiff } from '../../unified-diff.mts';

import { ChangedFileStatus } from './constants.mts';
import { LineComparisons } from './line-comparisons.mts';

/**
 * Builds the changed files of a revision range from git, each with the facts a review classifies
 * it on, beside the range's unified diff.
 *
 * A binary file and a pure rename come with no blocks, and a submodule entry with no leading lines,
 * since git reports none for them. For a JavaScript, TypeScript or Markdown file modified, or
 * renamed with edits, the builder also reads the head text, so each of its blocks records how it is
 * compared for a formatting-only change.
 */
export class ReviewChangedFiles implements IReviewChangedFiles {
  readonly #git: IReviewChangedFilesGit;

  private constructor({ git }: ReviewChangedFilesOptions) {
    this.#git = git;
  }

  static #changedFileOf(entry: ChangedFileStatusEntry, facts: ChangedFileFacts): ChangedFile {
    switch (entry.status) {
      case ChangedFileStatus.Added:
      case ChangedFileStatus.Modified:
      case ChangedFileStatus.Renamed:
        return {
          ...entry,
          blocks: ReviewChangedFiles.blocksOf(facts.blocks.get(entry.path) ?? [], {
            path: entry.path,
            text: facts.texts.get(entry.path) ?? null,
          }),
          leadingLines: facts.leadingLines.get(entry.path) ?? [],
          linguistGenerated: facts.linguistGenerated.has(entry.path),
        };
      case ChangedFileStatus.Deleted:
        return {
          ...entry,
          blocks: [],
          leadingLines: [],
          linguistGenerated: facts.linguistGenerated.has(entry.path),
        };
    }
  }

  static #headPathsOf(entry: ChangedFileStatusEntry): readonly string[] {
    switch (entry.status) {
      case ChangedFileStatus.Added:
      case ChangedFileStatus.Modified:
      case ChangedFileStatus.Renamed:
        return [entry.path];
      case ChangedFileStatus.Deleted:
        return [];
    }
  }

  /**
   * Builds the blocks of a changed file from its diff's runs, each marked with how it is compared
   * for a formatting-only change.
   */
  public static blocksOf(blocks: readonly DiffBlockTexts[], file: ChangedFileText): ChangedBlock[] {
    const comparisons = LineComparisons.of(file);
    return blocks.map(({ added, removed }) => ({
      addedLines: added.map(({ text }) => text),
      comparison: comparisons.comparisonOf(added),
      removedLines: removed.map(({ text }) => text),
    }));
  }

  /**
   * Decides whether a review reads a changed file's head text, which it does for a JavaScript,
   * TypeScript or Markdown file modified, or renamed with edits.
   */
  public static needsHeadText(entry: ChangedFileStatusEntry): boolean {
    switch (entry.status) {
      case ChangedFileStatus.Added:
      case ChangedFileStatus.Deleted:
        return false;
      case ChangedFileStatus.Modified:
        return LineComparisons.readsHeadText(entry.path);
      case ChangedFileStatus.Renamed:
        return !entry.pureRename && LineComparisons.readsHeadText(entry.path);
    }
  }

  public static of(options: ReviewChangedFilesOptions): ReviewChangedFiles {
    return new ReviewChangedFiles(options);
  }

  public between(range: RevisionRange): Result<RangeChangedFiles, Error> {
    const entries = this.#git.getDiffStatuses(range);
    if (entries.error !== undefined) {
      return entries;
    }
    const diff = this.#git.getUnifiedDiff(range);
    if (diff.error !== undefined) {
      return diff;
    }
    const linguistGenerated = this.#git.getLinguistGeneratedPaths({
      paths: entries.data.map(({ path }) => path),
      ref: range.to,
    });
    if (linguistGenerated.error !== undefined) {
      return linguistGenerated;
    }
    const leadingLines = this.#git.getLeadingLines({
      count: GeneratedHeaderLineCount,
      paths: entries.data.flatMap(entry => ReviewChangedFiles.#headPathsOf(entry)),
      ref: range.to,
    });
    if (leadingLines.error !== undefined) {
      return leadingLines;
    }
    const facts = {
      blocks: UnifiedDiff.of(diff.data).blocks,
      leadingLines: leadingLines.data,
      linguistGenerated: linguistGenerated.data,
      texts: new Map(
        entries.data.flatMap(entry =>
          ReviewChangedFiles.needsHeadText(entry)
            ? [[entry.path, this.#git.getFileTextAt({ path: entry.path, ref: range.to })] as const]
            : [],
        ),
      ),
    };
    return {
      data: {
        diff: diff.data,
        files: entries.data.map(entry => ReviewChangedFiles.#changedFileOf(entry, facts)),
      },
    };
  }
}
