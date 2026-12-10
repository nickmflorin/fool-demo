import type { Result } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type { LeftOutGroup } from './constants.mts';
import type {
  ChangedFile,
  ChangedFileStatusEntry,
  ChangedFileText,
  ClassificationTally,
  FileClassification,
  IReviewFileClassifications,
  LeftOutFile,
  PullRequestChangedFileOptions,
  ReviewClassificationEvent,
  ReviewFileClassificationsData,
  ReviewFileClassificationsPullRequestSource,
  ReviewReadersDue,
  TestClassification,
  TestTally,
} from './types/index.mts';
import type { JsonFileModelError } from '../../../base/index.mts';
import type { ReviewedPaths } from '../../../rules/selection/reviewing/review.mts';
import type { PullRequestFile } from '../../pull-requests/types.mts';
import type { ResolvedReviewChecks } from '../classifications/index.mts';

import { ReviewProcedureEvent } from '../../../../config/pull-requests/review-procedure-events.mts';
import {
  ChangedFileStatusByPullRequestFileStatus,
  ReviewReader,
} from '../../../../config/review-selection.mts';
import { ReviewCorpusBudgets } from '../../../../config/rules.mts';
import { Lazy, Model } from '../../../base/index.mts';
import { UnifiedDiff } from '../../unified-diff.mts';
import {
  CorrectnessEffort,
  ReviewCheck,
  ReviewChecks,
  ReviewedFileContent,
  TestScope,
} from '../classifications/index.mts';

import {
  ChangedFileKind,
  ChangedFileStatus,
  LeftOutGroupByReason,
  LeftOutGroups,
  LeftOutGroupSummaries,
  LeftOutReasons,
  PullRequestPatchPath,
  SkippedTestReason,
  UnreviewableReason,
} from './constants.mts';
import { UnclassifiedPathsError } from './errors.mts';
import { ReviewChangedFiles } from './review-changed-files.mts';
import { ReviewDiffSizes } from './review-diff-sizes.mts';
import { ReviewFileClassifier } from './review-file-classifier.mts';
import { ReviewFileClassificationsSchema } from './schemas.mts';

const NoTests: TestTally = Object.freeze({ count: 0, triggers: [] });

const EmptyTally: ClassificationTally = Object.freeze({
  leftOut: [],
  leftOutCounts: {
    deleted: 0,
    'earlier-pass': 0,
    'formatting-only': 0,
    generated: 0,
    'outside-delta': 0,
    'pure-rename': 0,
    'size-ceiling': 0,
  },
  production: [],
  testsByCheck: { correctness: [], lenses: [], rules: [] },
  triggeredTests: NoTests,
  untriggeredTests: 0,
});

const readsTest = (
  { run, tests }: ResolvedReviewChecks[ReviewCheck],
  { triggered }: TestClassification,
): boolean => {
  switch (tests) {
    case TestScope.All:
      return run;
    case TestScope.None:
      return false;
    case TestScope.Triggered:
      return run && triggered;
  }
};

const readsTriggeredTests = ({ run, tests }: ResolvedReviewChecks[ReviewCheck]): boolean => {
  switch (tests) {
    case TestScope.All:
    case TestScope.None:
      return false;
    case TestScope.Triggered:
      return run;
  }
};

const countedOf = ({ count, triggers }: TestTally, matched: readonly string[]): TestTally => ({
  count: count + 1,
  triggers: [...new Set([...triggers, ...matched])],
});

const testsLinesOf = ({
  testsByCheck,
  triggeredTests,
  untriggeredTests,
}: ClassificationTally): string[] => {
  const count = triggeredTests.count + untriggeredTests;
  if (count === 0) {
    return [];
  }
  const label = `${String(count)} ${count === 1 ? 'test file' : 'test files'}: `;
  const readers = ReviewChecks.flatMap(check =>
    testsByCheck[check].length === 0 ? [] : [`${check} ${String(testsByCheck[check].length)}`],
  );
  if (readers.length === 0) {
    return [`${label}read by no check`];
  }
  const triggerNames =
    triggeredTests.triggers.length === 0 ? '' : ` (${triggeredTests.triggers.join(', ')})`;
  const triggeredPart = `${String(triggeredTests.count)} triggered${triggerNames}`;
  return [`${label}${triggeredPart}; read by ${readers.join(', ')}`];
};

const leftOutLinesOf = (group: LeftOutGroup, count: number): string[] => {
  if (count === 0) {
    return [];
  }
  return [
    `${String(count)} ` +
      `${count === 1 ? LeftOutGroupSummaries[group].one : LeftOutGroupSummaries[group].many} ` +
      'left out',
  ];
};

const proseContentPathsOf = (content: ReviewedFileContent, path: string): string[] => {
  switch (content) {
    case ReviewedFileContent.Code:
      return [];
    case ReviewedFileContent.Prose:
      return [path];
  }
};

const prosePathsOf = (file: FileClassification): string[] => {
  switch (file.kind) {
    case ChangedFileKind.Production:
      return proseContentPathsOf(file.content, file.path);
    case ChangedFileKind.Test:
    case ChangedFileKind.Unreviewable:
      return [];
  }
};

const pullRequestEntryOf = (
  { changes, filename }: PullRequestFile,
  status: ChangedFileStatus,
): ChangedFileStatusEntry => {
  switch (status) {
    case ChangedFileStatus.Added:
    case ChangedFileStatus.Deleted:
    case ChangedFileStatus.Modified:
      return { path: filename, status };
    case ChangedFileStatus.Renamed:
      return { path: filename, pureRename: changes === 0, status };
  }
};

const headTextsOf = (
  ids: readonly string[],
  {
    git,
    github,
    repo,
  }: Pick<ReviewFileClassificationsPullRequestSource, 'git' | 'github' | 'repo'>,
): Map<string, string> => {
  const local = new Map(
    ids.flatMap(id => {
      const text = git.findBlobText(id);
      return text === null ? [] : [[id, text] as const];
    }),
  );
  return new Map([
    ...github.findBlobTexts({ ids: ids.filter(id => !local.has(id)), repo }),
    ...local,
  ]);
};

const patchBlocksOf = (
  { changes, patch }: Pick<PullRequestFile, 'changes' | 'patch'>,
  file: ChangedFileText,
): ChangedFile['blocks'] => {
  if (patch === undefined) {
    return changes === 0 ? [] : null;
  }
  const blocks = UnifiedDiff.of(
    `--- a/${PullRequestPatchPath}\n+++ b/${PullRequestPatchPath}\n${patch}`,
  ).blocks.get(PullRequestPatchPath);
  return blocks === undefined ? null : ReviewChangedFiles.blocksOf(blocks, file);
};

const pullRequestChangedFileOf = (
  file: PullRequestFile,
  { entry, linguistGenerated, text }: PullRequestChangedFileOptions,
): ChangedFile => {
  const facts = { leadingLines: [], linguistGenerated: linguistGenerated.has(entry.path) } as const;
  switch (entry.status) {
    case ChangedFileStatus.Added:
    case ChangedFileStatus.Modified:
    case ChangedFileStatus.Renamed:
      return { ...entry, ...facts, blocks: patchBlocksOf(file, { path: entry.path, text }) };
    case ChangedFileStatus.Deleted:
      return { ...entry, ...facts, blocks: [] };
  }
};

/**
 * Records how a review classified each changed file, and resolves the paths each reader of the
 * review reads, the files it leaves out and the diff size of each path a reader reads.
 */
export class ReviewFileClassifications
  extends Model<ReviewFileClassificationsData>
  implements IReviewFileClassifications
{
  readonly #tally = new Lazy(() =>
    this.raw.files.reduce<ClassificationTally>(
      (tally, file) => this.#tallied(tally, file),
      EmptyTally,
    ),
  );
  readonly #correctnessEffort = new Lazy((): CorrectnessEffort => {
    const { correctness } = this.raw.checks;
    if (!correctness.run) {
      return CorrectnessEffort.Skipped;
    }
    if (this.#tally.value.testsByCheck.correctness.length > 0) {
      return correctness.effort[ReviewedFileContent.Code];
    }
    if (this.#tally.value.production.length === 0) {
      return CorrectnessEffort.Skipped;
    }
    return correctness.effort[this.mainListContent];
  });
  readonly #mainListContent = new Lazy(
    (): ReviewedFileContent =>
      this.raw.files.some((file): boolean => {
        switch (file.kind) {
          case ChangedFileKind.Production:
            return file.content === ReviewedFileContent.Code;
          case ChangedFileKind.Test:
          case ChangedFileKind.Unreviewable:
            return false;
        }
      })
        ? ReviewedFileContent.Code
        : ReviewedFileContent.Prose,
  );
  readonly #prosePaths = new Lazy(() => new Set(this.raw.files.flatMap(prosePathsOf)));
  readonly #readersDueEvent = new Lazy((): ReviewClassificationEvent => {
    const { main, tests } = this.readersDue();
    if (main) {
      return ReviewProcedureEvent.ReadersDue;
    }
    return tests ? ReviewProcedureEvent.MainListEmpty : ReviewProcedureEvent.NoReaderDue;
  });

  private constructor(raw: ReviewFileClassificationsData) {
    super(raw);
  }

  public get checks(): ResolvedReviewChecks {
    return this.raw.checks;
  }

  public get correctnessEffort(): CorrectnessEffort {
    return this.#correctnessEffort.value;
  }

  public get hasReviewable(): boolean {
    return this.reviewablePaths.length > 0;
  }

  public get hasSkippedReview(): boolean {
    return this.#tally.value.leftOut.some(({ reason }): boolean => {
      switch (reason) {
        case SkippedTestReason.NoTestScope:
        case SkippedTestReason.NoTrigger:
        case UnreviewableReason.FormattingOnly:
        case UnreviewableReason.SizeCeiling:
          return true;
        case UnreviewableReason.Deleted:
        case UnreviewableReason.EarlierPass:
        case UnreviewableReason.Gitattributes:
        case UnreviewableReason.Header:
        case UnreviewableReason.OutsideDelta:
        case UnreviewableReason.PureRename:
        case UnreviewableReason.Regenerated:
        case UnreviewableReason.UnreviewableGlob:
          return false;
      }
    });
  }

  public get leftOut(): readonly LeftOutFile[] {
    return this.#tally.value.leftOut;
  }

  public get leftOutLines(): string[] {
    return this.#tally.value.leftOut.map(
      ({ path, reason }) => `${path}\t${LeftOutReasons[reason].label}`,
    );
  }

  public get mainListContent(): ReviewedFileContent {
    return this.#mainListContent.value;
  }

  /**
   * The paths of the production files whose content is prose.
   */
  public get prosePaths(): ReadonlySet<string> {
    return this.#prosePaths.value;
  }

  public get readersDueEvent(): ReviewClassificationEvent {
    return this.#readersDueEvent.value;
  }

  public get reviewablePaths(): readonly string[] {
    const { testsByCheck } = this.#tally.value;
    return [
      ...new Set([
        ...this.#tally.value.production,
        ...testsByCheck.rules,
        ...testsByCheck.lenses,
        ...testsByCheck.correctness,
      ]),
    ];
  }

  public get reviewedPaths(): ReviewedPaths {
    return {
      lensesTests: this.#tally.value.testsByCheck.lenses,
      production: this.#tally.value.production,
      rulesTests: this.#tally.value.testsByCheck.rules,
    };
  }

  public get summaryLines(): string[] {
    return [
      `correctness effort: ${this.correctnessEffort}`,
      ...testsLinesOf(this.#tally.value),
      ...LeftOutGroups.flatMap(group =>
        leftOutLinesOf(group, this.#tally.value.leftOutCounts[group]),
      ),
    ];
  }

  #tallied(tally: ClassificationTally, file: FileClassification): ClassificationTally {
    switch (file.kind) {
      case ChangedFileKind.Production:
        return { ...tally, production: [...tally.production, file.path] };
      case ChangedFileKind.Test:
        return this.#testTallied(tally, file);
      case ChangedFileKind.Unreviewable:
        return {
          ...tally,
          leftOut: [...tally.leftOut, { path: file.path, reason: file.reason }],
          leftOutCounts: {
            ...tally.leftOutCounts,
            [LeftOutGroupByReason[file.reason]]:
              tally.leftOutCounts[LeftOutGroupByReason[file.reason]] + 1,
          },
        };
    }
  }

  #testTallied(tally: ClassificationTally, file: TestClassification): ClassificationTally {
    const { checks } = this.raw;
    const counted = {
      ...tally,
      testsByCheck: {
        correctness: readsTest(checks.correctness, file)
          ? [...tally.testsByCheck.correctness, file.path]
          : tally.testsByCheck.correctness,
        lenses: readsTest(checks.lenses, file)
          ? [...tally.testsByCheck.lenses, file.path]
          : tally.testsByCheck.lenses,
        rules: readsTest(checks.rules, file)
          ? [...tally.testsByCheck.rules, file.path]
          : tally.testsByCheck.rules,
      },
      triggeredTests: file.triggered
        ? countedOf(tally.triggeredTests, file.triggers)
        : tally.triggeredTests,
      untriggeredTests: file.triggered ? tally.untriggeredTests : tally.untriggeredTests + 1,
    };
    if (ReviewChecks.some(check => readsTest(checks[check], file))) {
      return counted;
    }
    return {
      ...counted,
      leftOut: [
        ...tally.leftOut,
        {
          path: file.path,
          reason: ReviewChecks.some(check => readsTriggeredTests(checks[check]))
            ? SkippedTestReason.NoTrigger
            : SkippedTestReason.NoTestScope,
        },
      ],
    };
  }

  public static of(data: ReviewFileClassificationsData): ReviewFileClassifications {
    return new ReviewFileClassifications(data);
  }

  /**
   * Classifies the files GitHub lists as a pull request's changes, failing with git's error where
   * the working tree's `linguist-generated` marks cannot be read.
   *
   * GitHub lists each file's patch but never its contents, so no file is checked for a
   * generated-file header. The head text of a JavaScript, TypeScript or Markdown file is read from
   * the blob GitHub names, from the checkout first and from GitHub's API where the checkout lacks
   * it, and a file whose head text neither returns is never left out as formatting only.
   */
  public static ofPullRequestFiles({
    files,
    git,
    github,
    repo,
    ...classifying
  }: ReviewFileClassificationsPullRequestSource): Result<ReviewFileClassifications, Error> {
    const linguistGenerated = git.getLinguistGeneratedPaths({
      paths: files.map(({ filename }) => filename),
    });
    if (linguistGenerated.error !== undefined) {
      return linguistGenerated;
    }
    const listed = files.flatMap(file => {
      const status = ChangedFileStatusByPullRequestFileStatus[file.status];
      if (status === null) {
        return [];
      }
      const entry = pullRequestEntryOf(file, status);
      return [{ entry, file, headId: ReviewChangedFiles.needsHeadText(entry) ? file.sha : null }];
    });
    const headTexts = headTextsOf(
      [...new Set(listed.flatMap(({ headId }) => (headId === null ? [] : [headId])))],
      { git, github, repo },
    );
    return {
      data: new ReviewFileClassifications({
        checks: classifying.checks,
        files: ReviewFileClassifier.of(classifying).classify(
          listed.map(({ entry, file, headId }) =>
            pullRequestChangedFileOf(file, {
              entry,
              linguistGenerated: linguistGenerated.data,
              text: headId === null ? null : (headTexts.get(headId) ?? null),
            }),
          ),
        ),
      }),
    };
  }

  /**
   * Reads the classifications stored in a JSON file.
   */
  public static read(path: string): Result<ReviewFileClassifications, JsonFileModelError> {
    const file = readJsonFile(path, {
      requireExistence: true,
      schema: ReviewFileClassificationsSchema,
    });
    if (file.error !== undefined) {
      return file;
    }
    return { data: new ReviewFileClassifications(file.data) };
  }

  public diffSizesOf(diff: UnifiedDiff): ReviewDiffSizes {
    return ReviewDiffSizes.ofDiff({
      diff,
      paths: Object.values(ReviewReader).flatMap(reader =>
        this.pathsFor(reader).map(path => ({
          path,
          prose: this.prosePaths.has(path),
          reader,
        })),
      ),
    });
  }

  /**
   * Narrows the classification to the listed files.
   *
   * @param {readonly string[]} paths The files to keep.
   *
   * @returns {Result<ReviewFileClassifications, UnclassifiedPathsError>}
   *   The narrowed classification, or the error naming each listed path the classification does not
   *   hold.
   */
  public narrowedTo(
    paths: readonly string[],
  ): Result<ReviewFileClassifications, UnclassifiedPathsError> {
    const classified = new Set(this.raw.files.map(({ path }) => path));
    const unclassified = paths.filter(path => !classified.has(path));
    if (unclassified.length > 0) {
      return { error: new UnclassifiedPathsError({ paths: unclassified }) };
    }
    const listed = new Set(paths);
    return {
      data: new ReviewFileClassifications({
        ...this.raw,
        files: this.raw.files.filter(({ path }) => listed.has(path)),
      }),
    };
  }

  public pathsFor(reader: ReviewReader): readonly string[] {
    switch (reader) {
      case ReviewReader.Main:
        return this.#tally.value.production;
      case ReviewReader.Tests:
        return [
          ...new Set([
            ...this.testPathsFor(ReviewCheck.Rules),
            ...this.testPathsFor(ReviewCheck.Lenses),
          ]),
        ];
    }
  }

  public readerLimitFor(reader: ReviewReader): number {
    switch (reader) {
      case ReviewReader.Main:
        return this.readersDue().tests
          ? ReviewCorpusBudgets.maxReaders - ReviewCorpusBudgets.testReviewerReaders
          : ReviewCorpusBudgets.maxReaders;
      case ReviewReader.Tests:
        return ReviewCorpusBudgets.testReviewerReaders;
    }
  }

  public readersDue(): ReviewReadersDue {
    const { checks } = this.raw;
    const { testsByCheck } = this.#tally.value;
    return {
      main:
        (this.#tally.value.production.length > 0 &&
          ReviewChecks.some(check => checks[check].run)) ||
        (checks.correctness.run && testsByCheck.correctness.length > 0),
      tests:
        (checks.rules.run && testsByCheck.rules.length > 0) ||
        (checks.lenses.run && testsByCheck.lenses.length > 0),
    };
  }

  public reviewedDiffOf(diff: string): string {
    return UnifiedDiff.of(diff).textFor(this.reviewablePaths);
  }

  public testPathsFor(check: ReviewCheck): readonly string[] {
    return this.#tally.value.testsByCheck[check];
  }
}
