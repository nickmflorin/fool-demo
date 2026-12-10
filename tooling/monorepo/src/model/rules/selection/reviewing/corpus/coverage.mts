import { existsSync, realpathSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { DateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type { Check } from '../../../review-engine.mts';
import type {
  IReviewCorpusCoverage,
  ReviewCorpusCoverageFinding,
  ReviewCorpusCoverageQuery,
  ReviewCorpusCoverageReader,
  ReviewCorpusCoverageSource,
  ReviewCorpusReaderAgent,
  ReviewCorpusReaderCoverage,
  ReviewCorpusReaderName,
  ReviewCorpusReaderTranscript,
  ReviewCorpusWrittenPlan,
} from '../types.mts';

import { Paths } from '../../../../../config/paths.mts';
import { ReviewCorpusPlanFileSuffix } from '../../../../../config/rules.mts';
import { Lazy } from '../../../../base/index.mts';
import { SessionTranscript } from '../../../../claude/session-transcript.mts';
import { ReviewerLaunch } from '../../../../github/reviews/reviewer-reports/index.mts';
import { findingsOf } from '../../../review-engine.mts';
import { ReviewCorpusPlanRecordSchema } from '../../../schemas.mts';
import { ReviewCorpusCoverageFindingKind } from '../types.mts';

interface ReaderContext extends ReviewCorpusReaderAgent {
  readonly files: readonly string[] | undefined;
  readonly hasPlans: boolean;
  readonly launch: ReturnType<typeof ReviewerLaunch.of>;
  readonly pullRequest: ReviewCorpusCoverageSource['pullRequest'];
  readonly transcript: null | ReviewCorpusReaderTranscript;
}

interface PathInCheckoutOptions {
  readonly checkoutRoot: ReviewCorpusCoverageQuery['checkoutRoot'];
}

interface StaleContext extends ReviewCorpusReaderAgent {
  readonly plan: ReviewCorpusWrittenPlan;
  readonly plannedAt: string;
  readonly plannedMillis: number;
  readonly startedAt: null | string;
  readonly startedMillis: null | number;
}

const ReaderChecks: readonly Check<ReaderContext, ReviewCorpusCoverageFinding>[] = [
  {
    applies: ({ files, hasPlans }) => hasPlans && files === undefined,
    message: ({ agentId, name }) => ({
      agentId,
      kind: ReviewCorpusCoverageFindingKind.UnplannedReader,
      name,
    }),
  },
  {
    applies: ({ transcript }) => transcript === null,
    message: ({ agentId, name }) => ({
      agentId,
      kind: ReviewCorpusCoverageFindingKind.MissingTranscript,
      name,
    }),
  },
  {
    applies: ({ launch, pullRequest, transcript }) =>
      transcript !== null && launch.pullRequest !== pullRequest,
    message: ({ agentId, launch, name, pullRequest }) => ({
      agentId,
      kind: ReviewCorpusCoverageFindingKind.OtherPullRequest,
      name,
      namedPullRequest: launch.pullRequest,
      pullRequest,
    }),
  },
];

const StaleChecks: readonly Check<StaleContext, ReviewCorpusCoverageFinding>[] = [
  {
    applies: ({ plannedMillis, startedMillis }) =>
      startedMillis === null || startedMillis < plannedMillis,
    message: ({ agentId, name, plan, plannedAt, startedAt }) => ({
      agentId,
      corpus: plan.corpus,
      kind: ReviewCorpusCoverageFindingKind.StaleReader,
      name,
      startedAt,
      writtenAt: plannedAt,
    }),
  },
];

const CompactionChecks: readonly Check<ReaderContext, ReviewCorpusCoverageFinding>[] = [
  {
    applies: ({ transcript }) => transcript?.isCompacted === true,
    message: ({ agentId, name }) => ({
      agentId,
      kind: ReviewCorpusCoverageFindingKind.Compacted,
      name,
    }),
  },
];

/**
 * Judges, from the readers' session transcripts, whether each reader of a review's corpora was
 * launched for the pull request under review after it was last planned, read every chunk file and
 * every extra file its plan assigns it whole, and did not compact, and reports that judgment for
 * each reader beside its agent's last report.
 *
 * A reader is judged stale only against the latest plan that lists it, from the time that plan
 * records for the reader, or the time the plan was written where it records none. An agent that
 * ran as a reader a split replaced, and that no plan still lists, is judged on none of these.
 *
 * A reviewer's own report cannot be trusted to say that it read every chunk assigned to it, and a
 * chunk left unread leaves its rules unapplied in the review.
 */
export class ReviewCorpusCoverage implements IReviewCorpusCoverage {
  readonly #source: ReviewCorpusCoverageSource;
  readonly #alsoReadByReader = new Lazy(
    (): ReadonlyMap<ReviewCorpusReaderName, readonly string[]> =>
      new Map(
        [
          ...new Set(this.#source.plans.flatMap(({ readers }) => readers.map(({ name }) => name))),
        ].map(name => [
          name,
          [
            ...new Set(
              this.#source.plans.flatMap(({ readers }) =>
                readers.flatMap(reader => (reader.name === name ? reader.alsoRead : [])),
              ),
            ),
          ],
        ]),
      ),
  );
  readonly #filesByReader = new Lazy(
    (): ReadonlyMap<ReviewCorpusReaderName, readonly string[]> =>
      new Map(
        [
          ...new Set(this.#source.plans.flatMap(({ readers }) => readers.map(({ name }) => name))),
        ].map(name => [
          name,
          [
            ...new Set(
              this.#source.plans.flatMap(({ readers }) =>
                readers.flatMap(reader => (reader.name === name ? reader.files : [])),
              ),
            ),
          ],
        ]),
      ),
  );
  readonly #findings = new Lazy((): readonly ReviewCorpusCoverageFinding[] => {
    const named = new Set(this.#source.readers.map(({ name }) => name));
    return [
      ...this.#source.readers.flatMap(reader => this.#readerFindingsOf(reader)),
      ...this.#source.plans.flatMap(({ corpus, readers }) =>
        readers.flatMap(({ name }): readonly ReviewCorpusCoverageFinding[] =>
          named.has(name)
            ? []
            : [{ corpus, kind: ReviewCorpusCoverageFindingKind.MissingReader, name }],
        ),
      ),
    ];
  });
  readonly #replaced = new Lazy(
    (): ReadonlySet<ReviewCorpusReaderName> =>
      new Set(
        this.#source.plans.flatMap(({ replacements }) =>
          replacements.flatMap(({ replaced }) =>
            this.#filesByReader.value.has(replaced) ? [] : [replaced],
          ),
        ),
      ),
  );
  readonly #readers = new Lazy((): readonly ReviewCorpusReaderCoverage[] => {
    const findingsByName = Map.groupBy(this.findings, ({ name }) => name);
    const namedByName = new Map(this.#source.readers.map(reader => [reader.name, reader]));
    return [
      ...this.#filesByReader.value.keys(),
      ...[...namedByName.keys()].filter(
        name => !this.#filesByReader.value.has(name) && !this.#replaced.value.has(name),
      ),
    ].map((name): ReviewCorpusReaderCoverage => {
      const findings = findingsByName.get(name) ?? [];
      const named = namedByName.get(name);
      return {
        agentId: named?.agentId ?? null,
        findings,
        name,
        prompt: named?.transcript?.openingPrompt ?? null,
        report: named?.transcript?.handback ?? null,
      };
    });
  });
  readonly #report = new Lazy((): string =>
    this.isCovered
      ? 'Every reader read each chunk assigned to it whole, and none compacted.'
      : this.findings.map(finding => ReviewCorpusCoverage.#lineOf(finding)).join('\n'),
  );

  private constructor(source: ReviewCorpusCoverageSource) {
    this.#source = source;
  }

  public get findings(): readonly ReviewCorpusCoverageFinding[] {
    return this.#findings.value;
  }

  public get isCovered(): boolean {
    return this.findings.length === 0;
  }

  public get readers(): readonly ReviewCorpusReaderCoverage[] {
    return this.#readers.value;
  }

  public get report(): string {
    return this.#report.value;
  }

  /**
   * Resolves a path to its real path, or to its absolute form where nothing exists at it.
   *
   * The harness records a reader's path as the user typed it (`/tmp/...`), while the plan directory
   * can arrive resolved (`/private/tmp/...` on macOS), so both sides are compared by real path.
   */
  static #canonicalPathOf(path: string): string {
    const resolved = resolve(path);
    return existsSync(resolved) ? realpathSync(resolved) : resolved;
  }

  /**
   * Joins every copy of one agent's transcript into one, or null where there is no copy.
   *
   * A session that moves into a worktree can split a resumed agent's transcript across two project
   * folders, so no one copy is sure to hold every read the agent made.
   */
  static #joinedOf(
    copies: readonly ReviewCorpusReaderTranscript[],
  ): null | ReviewCorpusReaderTranscript {
    const ordered = copies.toSorted(
      (left, right) =>
        ReviewCorpusCoverage.#startOrderOf(left) - ReviewCorpusCoverage.#startOrderOf(right),
    );
    const earliest = ordered.at(0);
    if (earliest === undefined) {
      return null;
    }
    return {
      handback: ordered.findLast(({ handback }) => handback !== null)?.handback ?? null,
      isCompacted: copies.some(({ isCompacted }) => isCompacted),
      lastReport: ordered.findLast(({ lastReport }) => lastReport !== null)?.lastReport ?? null,
      openingPrompt: earliest.openingPrompt,
      startedAt: earliest.startedAt,
      wholeFileReads: copies.flatMap(({ wholeFileReads }) => wholeFileReads),
    };
  }

  static #lineOf(finding: ReviewCorpusCoverageFinding): string {
    switch (finding.kind) {
      case ReviewCorpusCoverageFindingKind.Compacted:
        return `${finding.name} (agent ${finding.agentId}) compacted its context.`;
      case ReviewCorpusCoverageFindingKind.MissingReader:
        return `${finding.name} of the ${finding.corpus} plan was named for no reader agent.`;
      case ReviewCorpusCoverageFindingKind.MissingTranscript:
        return `${finding.name} (agent ${finding.agentId}) has no transcript in the session.`;
      case ReviewCorpusCoverageFindingKind.OtherPullRequest: {
        const named =
          finding.namedPullRequest === null
            ? 'no pull request'
            : `pull request #${finding.namedPullRequest}`;
        return (
          `${finding.name} (agent ${finding.agentId}) was launched for ${named}, not ` +
          `#${finding.pullRequest}: relaunch ${finding.name} with a prompt opening ` +
          `"Pull request: #${finding.pullRequest}".`
        );
      }
      case ReviewCorpusCoverageFindingKind.StaleReader: {
        const started =
          finding.startedAt === null ? 'records no start time' : `started at ${finding.startedAt}`;
        return (
          `${finding.name} (agent ${finding.agentId}) ${started}, so it is not shown to have ` +
          `started after the ${finding.corpus} plan was written at ${finding.writtenAt}: ` +
          `relaunch ${finding.name}.`
        );
      }
      case ReviewCorpusCoverageFindingKind.UnplannedReader:
        return `${finding.name} (agent ${finding.agentId}) is a reader no named plan holds.`;
      case ReviewCorpusCoverageFindingKind.UnreadChunk:
        return `${finding.name} (agent ${finding.agentId}) did not read ${finding.file} whole.`;
    }
  }

  /**
   * Converts an ISO timestamp to epoch milliseconds, or to null where it is missing or does not
   * parse.
   */
  static #millisOf(timestamp: null | string): null | number {
    const instant = DateTime.fromISO(timestamp ?? '', { zone: 'utc' });
    return instant.isValid ? instant.toMillis() : null;
  }

  /**
   * Rebases a rule-library path onto the checkout root, or keeps a path in no rule library as
   * given.
   */
  static #pathInCheckoutOf(path: string, { checkoutRoot }: PathInCheckoutOptions): string {
    const rooted = `/${path}`;
    const start = rooted.lastIndexOf(`/${Paths['rule-library'].withTrailingSlash}`);
    return start === -1 ? path : join(checkoutRoot, rooted.slice(start + 1));
  }

  /**
   * Ranks a transcript copy by its start time, with a copy that records none ranked last.
   */
  static #startOrderOf({ startedAt }: ReviewCorpusReaderTranscript): number {
    return ReviewCorpusCoverage.#millisOf(startedAt) ?? Number.MAX_SAFE_INTEGER;
  }

  #lastWrittenPlanOf(name: ReviewCorpusReaderName): ReviewCorpusWrittenPlan | undefined {
    return this.#source.plans
      .filter(({ readers }) => readers.some(reader => reader.name === name))
      .toSorted((left, right) => left.writtenAt.localeCompare(right.writtenAt))
      .at(-1);
  }

  #readerFindingsOf({
    agentId,
    name,
    transcript,
  }: ReviewCorpusCoverageReader): readonly ReviewCorpusCoverageFinding[] {
    if (this.#replaced.value.has(name)) {
      return [];
    }
    const files = this.#filesByReader.value.get(name);
    const context: ReaderContext = {
      agentId,
      files,
      hasPlans: this.#source.plans.length > 0,
      launch: ReviewerLaunch.of(transcript?.openingPrompt ?? ''),
      name,
      pullRequest: this.#source.pullRequest,
      transcript,
    };
    if (transcript === null) {
      return findingsOf(ReaderChecks, context);
    }
    const read = new Set(
      transcript.wholeFileReads.map(path => ReviewCorpusCoverage.#canonicalPathOf(path)),
    );
    return [
      ...findingsOf(ReaderChecks, context),
      ...this.#staleFindingsOf({ agentId, name }, transcript),
      ...findingsOf(CompactionChecks, context),
      ...[
        ...(files ?? []).map(file => ({ file, path: join(this.#source.directory, file) })),
        ...(this.#alsoReadByReader.value.get(name) ?? []).map(path => ({ file: path, path })),
      ].flatMap(({ file, path }): readonly ReviewCorpusCoverageFinding[] =>
        read.has(ReviewCorpusCoverage.#canonicalPathOf(path))
          ? []
          : [{ agentId, file, kind: ReviewCorpusCoverageFindingKind.UnreadChunk, name }],
      ),
    ];
  }

  #staleFindingsOf(
    reader: ReviewCorpusReaderAgent,
    { startedAt }: ReviewCorpusReaderTranscript,
  ): readonly ReviewCorpusCoverageFinding[] {
    const plan = this.#lastWrittenPlanOf(reader.name);
    if (plan === undefined) {
      return [];
    }
    const plannedAt =
      plan.readers.find(({ name }) => name === reader.name)?.plannedAt ?? plan.writtenAt;
    return findingsOf(StaleChecks, {
      ...reader,
      plan,
      plannedAt,
      plannedMillis: DateTime.fromISO(plannedAt, { zone: 'utc' }).toMillis(),
      startedAt,
      startedMillis: ReviewCorpusCoverage.#millisOf(startedAt),
    });
  }

  public static of(source: ReviewCorpusCoverageSource): ReviewCorpusCoverage {
    return new ReviewCorpusCoverage(source);
  }

  /**
   * Reads the plan file of each named corpus with the time it was last modified, and every copy the
   * session holds of each named reader's transcript, and judges their coverage.
   *
   * Each rule-library file a plan assigns a reader beside its chunks is required under the given
   * checkout root, wherever the plan recorded it, and a file in no rule library is required where
   * the plan recorded it.
   *
   * @returns {Result<ReviewCorpusCoverage, Error>}
   *   The coverage, or the error that stopped a plan file being read.
   */
  public static read({
    checkoutRoot,
    corpora,
    directory,
    projectsDirectory,
    pullRequest,
    readers,
    sessionIds,
  }: ReviewCorpusCoverageQuery): Result<ReviewCorpusCoverage, Error> {
    const plans: ReviewCorpusWrittenPlan[] = [];
    for (const corpus of corpora) {
      const path = join(directory, `${corpus}${ReviewCorpusPlanFileSuffix}`);
      const plan = readJsonFile(path, {
        requireExistence: true,
        schema: ReviewCorpusPlanRecordSchema,
      });
      if (plan.error !== undefined) {
        return { error: plan.error };
      }
      plans.push({
        ...plan.data,
        readers: plan.data.readers.map(reader => ({
          ...reader,
          alsoRead: reader.alsoRead.map(file =>
            ReviewCorpusCoverage.#pathInCheckoutOf(file, { checkoutRoot }),
          ),
        })),
        writtenAt: statSync(path).mtime.toISOString(),
      });
    }
    const copiesByAgentId = Map.groupBy(
      SessionTranscript.forSessions({ projectsDirectory, sessionIds }),
      ({ agentId }) => agentId,
    );
    return {
      data: ReviewCorpusCoverage.of({
        directory,
        plans,
        pullRequest,
        readers: readers.map(reader => ({
          ...reader,
          transcript: ReviewCorpusCoverage.#joinedOf(copiesByAgentId.get(reader.agentId) ?? []),
        })),
      }),
    };
  }
}
