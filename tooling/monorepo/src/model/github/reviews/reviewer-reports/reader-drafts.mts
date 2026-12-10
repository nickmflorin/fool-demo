import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DateTime } from 'luxon';
import type { Result } from '@tooling/lib/errors';

import type {
  IReaderDrafts,
  ReaderDraftsBadgedBody,
  ReaderDraftsCopies,
  ReaderDraftsNumberedEntry,
  ReaderDraftsOutput,
  ReaderDraftsPartCount,
  ReaderDraftsPartReading,
  ReaderDraftsPartSource,
  ReaderDraftsProblem,
  ReaderDraftsReading,
  ReaderDraftsReport,
  ReaderDraftsResolution,
  ReaderDraftsSource,
  ReaderDraftsUnknownReader,
  ReaderDraftsWriteStep,
  ReaderDraftsWritten,
} from './types.mts';
import type { ReaderDraftsPart } from '../../../../config/pull-requests/reader-drafts.mts';
import type { SessionTranscript } from '../../../claude/index.mts';

import {
  FeedbackSeverities,
  FeedbackSeverityBadges,
} from '../../../../config/pull-requests/feedback/rating.mts';
import {
  ReaderDraftsParts,
  ReaderDraftsRole,
  ReaderDraftsRoles,
} from '../../../../config/pull-requests/reader-drafts.mts';
import { Lazy } from '../../../base/lazy.mts';
import { ClassificationRegistry } from '../classifications/index.mts';
import { FeedbackDraft } from '../feedback/feedback-draft.mts';
import { CheckedFeedbackDraftSchema } from '../feedback/schemas.mts';

import { ReaderDraftsNoItems } from './constants.mts';
import { DraftsBlocks } from './drafts-blocks.mts';
import { ReaderDraftsRefusal } from './errors.mts';
import { ReviewerLaunch } from './reviewer-launch.mts';
import { ReaderDraftsProblemKind, ReaderDraftsUnknownReason } from './types.mts';

/**
 * Resolves the feedback drafts the named review readers and feedback triagers reported on a pull
 * request, and writes them with assigned ids to a file per part. A severity badge a draft's body
 * opens with is dropped, and the draft keeps the severity its own fields rate.
 *
 * Each agent's report is read from its own transcript, because Claude Code records a background
 * agent's result in the dispatching transcript as a launch line alone. A session that moves into a
 * worktree splits one agent's transcript across two project folders, with the opening prompt in the
 * earliest copy and the last report in the latest, so the copies of one agent's transcript are read
 * as one.
 *
 * A candidate draft that types its authority as a preference while setting `failingInput` is
 * reported as an invalid draft of its own, with the message of the schema that refused it.
 */
export class ReaderDrafts implements IReaderDrafts {
  readonly #source: ReaderDraftsSource;
  readonly #named = new Lazy(
    (): Readonly<Record<ReaderDraftsRole, readonly string[]>> => ({
      [ReaderDraftsRole.Reader]: this.#source.readers,
      [ReaderDraftsRole.Triager]: this.#source.triagers,
    }),
  );
  readonly #outputs = new Lazy((): readonly ReaderDraftsOutput[] =>
    Object.values(ReaderDraftsRole).flatMap(role =>
      this.#named.value[role].length === 0
        ? []
        : ReaderDraftsRoles[role].parts.map(part => this.#outputOf(part)),
    ),
  );
  readonly #resolutions = new Lazy((): readonly ReaderDraftsResolution[] => {
    const copiesById = Map.groupBy(this.#source.transcripts, transcript => transcript.agentId);
    return Object.values(ReaderDraftsRole).flatMap(role =>
      Array.from(new Set(this.#named.value[role]), agentId =>
        ReaderDrafts.#resolutionOf({
          agentId,
          copies: copiesById.get(agentId) ?? [],
          pullRequest: this.#source.pullRequest,
          role,
        }),
      ),
    );
  });
  readonly #readings = new Lazy((): readonly ReaderDraftsReading[] =>
    this.#resolutions.value
      .flatMap(({ report }) => (report === undefined ? [] : [report]))
      .toSorted(
        (left, right) =>
          left.launchedAt - right.launchedAt ||
          left.reader.agentId.localeCompare(right.reader.agentId),
      )
      .map(report => this.#readingOf(report)),
  );
  readonly #problems = new Lazy((): readonly ReaderDraftsProblem[] => [
    ...this.#resolutions.value.flatMap(({ problem }) => (problem === undefined ? [] : [problem])),
    ...this.#readings.value.flatMap(({ problems }) => problems),
  ]);
  readonly #summary = new Lazy((): string =>
    [
      ...this.#readings.value.map(reading => ReaderDrafts.#countLineOf(reading)),
      ...this.#outputs.value.flatMap(({ entries }) =>
        entries.flatMap(entry => ReaderDrafts.#disagreementOf(entry)),
      ),
      ...this.#outputs.value.map(({ part, path }) => `${part}: ${path}`),
    ].join('\n'),
  );

  private constructor(source: ReaderDraftsSource) {
    this.#source = source;
  }

  public get problems(): readonly ReaderDraftsProblem[] {
    return this.#problems.value;
  }

  public get summary(): string {
    return this.#summary.value;
  }

  static #badgedOf(body: string): ReaderDraftsBadgedBody {
    const opening = body.trimStart();
    const badgeSeverity = FeedbackSeverities.find(severity =>
      opening.startsWith(FeedbackSeverityBadges[severity]),
    );
    return badgeSeverity === undefined
      ? { badgeSeverity: null, body }
      : {
          badgeSeverity,
          body: opening.slice(FeedbackSeverityBadges[badgeSeverity].length).trimStart(),
        };
  }

  static #countLineOf({ items, reader }: ReaderDraftsReading): string {
    const counts = ReaderDraftsRoles[reader.role].parts
      .map(part => ReaderDrafts.#draftsOf({ count: items[part].length, part }))
      .join(', ');
    return `${reader.agentType} (agent ${reader.agentId}): ${counts}`;
  }

  static #disagreementOf({
    badgeSeverity,
    id,
    item,
    reader,
  }: ReaderDraftsNumberedEntry): readonly string[] {
    if (badgeSeverity === null || item.severity === null || badgeSeverity === item.severity) {
      return [];
    }
    return [
      [
        `${id} (${item.place}): ${reader.agentType} ${reader.agentId}`,
        `opened the body with ${FeedbackSeverityBadges[badgeSeverity]}, which was dropped;`,
        `the draft's own fields rate it ${item.severity}, which it keeps`,
      ].join(' '),
    ];
  }

  static #draftsOf({ count, part }: ReaderDraftsPartCount): string {
    return `${count} ${ReaderDraftsParts[part].label} ${count === 1 ? 'draft' : 'drafts'}`;
  }

  static #failureOf({ path, run }: ReaderDraftsWriteStep): null | ReaderDraftsProblem {
    try {
      run();
      return null;
    } catch (error: unknown) {
      if (!(error instanceof Error)) {
        throw error;
      }
      return { detail: error.message, kind: ReaderDraftsProblemKind.Unwritable, path };
    }
  }

  static #launchedAtOf({ startedAt }: SessionTranscript): number {
    const instant = DateTime.fromISO(startedAt ?? '', { zone: 'utc' });
    return instant.isValid ? instant.toMillis() : Number.MAX_SAFE_INTEGER;
  }

  static #partOf({ candidates, part, reader }: ReaderDraftsPartSource): ReaderDraftsPartReading {
    return candidates.reduce<ReaderDraftsPartReading>(
      (reading, candidate, index) => {
        const draft = CheckedFeedbackDraftSchema.safeParse(candidate);
        if (!draft.success) {
          return {
            ...reading,
            problems: [
              ...reading.problems,
              {
                detail: draft.error.message,
                index,
                kind: ReaderDraftsProblemKind.InvalidDraft,
                part,
                reader,
              },
            ],
          };
        }
        if (draft.data.id !== undefined) {
          return {
            ...reading,
            problems: [
              ...reading.problems,
              { id: draft.data.id, index, kind: ReaderDraftsProblemKind.CarriesId, part, reader },
            ],
          };
        }
        const { badgeSeverity, body } = ReaderDrafts.#badgedOf(draft.data.body);
        const item = FeedbackDraft.of({ ...draft.data, body }).classified();
        if (
          item.assessed?.classification !== undefined &&
          ClassificationRegistry.committed.find(item.assessed.classification) === null
        ) {
          return {
            ...reading,
            problems: [
              ...reading.problems,
              {
                classification: item.assessed.classification,
                index,
                kind: ReaderDraftsProblemKind.UnknownClassification,
                part,
                reader,
              },
            ],
          };
        }
        return { ...reading, items: [...reading.items, { badgeSeverity, item }] };
      },
      { items: [], problems: [] },
    );
  }

  static #resolutionOf({
    agentId,
    copies,
    pullRequest,
    role,
  }: ReaderDraftsCopies): ReaderDraftsResolution {
    const ordered = copies.toSorted(
      (left, right) => ReaderDrafts.#launchedAtOf(left) - ReaderDrafts.#launchedAtOf(right),
    );
    const launch = ordered.at(0);
    if (launch === undefined) {
      return ReaderDrafts.#unknownReader({
        agentId,
        pullRequest,
        reason: ReaderDraftsUnknownReason.NoTranscript,
        role,
      });
    }
    const agentType = ReaderDraftsRoles[role].agentTypes.find(
      candidate => candidate === launch.contextName,
    );
    if (agentType === undefined) {
      return ReaderDrafts.#unknownReader({
        agentId,
        pullRequest,
        reason: ReaderDraftsUnknownReason.NotAReader,
        role,
      });
    }
    const { pullRequests } = ReviewerLaunch.of(launch.openingPrompt ?? '');
    if (!pullRequests.includes(pullRequest)) {
      return ReaderDrafts.#unknownReader({
        agentId,
        pullRequest,
        reason: ReaderDraftsUnknownReason.OtherPullRequest,
        role,
      });
    }
    return {
      report: {
        launchedAt: ReaderDrafts.#launchedAtOf(launch),
        message: ordered.findLast(copy => copy.lastReport !== null)?.lastReport ?? null,
        reader: { agentId, agentType, role },
        served: pullRequests,
      },
    };
  }

  static #unknownReader(problem: Omit<ReaderDraftsUnknownReader, 'kind'>): ReaderDraftsResolution {
    return { problem: { ...problem, kind: ReaderDraftsProblemKind.UnknownReader } };
  }

  #numberedOf(part: ReaderDraftsPart): readonly ReaderDraftsNumberedEntry[] {
    return this.#readings.value
      .flatMap(({ items, reader }) => items[part].map(entry => ({ ...entry, reader })))
      .map((entry, index) => ({ ...entry, id: `${ReaderDraftsParts[part].idPrefix}${index + 1}` }));
  }

  #outputOf(part: ReaderDraftsPart): ReaderDraftsOutput {
    return {
      entries: this.#numberedOf(part),
      part,
      path: join(this.#source.directory, ReaderDraftsParts[part].fileName),
    };
  }

  #readingOf({ message, reader, served }: ReaderDraftsReport): ReaderDraftsReading {
    const blocks = DraftsBlocks.of(message ?? '');
    const unserved = blocks.unservedBy(served).map(
      (pullRequest): ReaderDraftsProblem => ({
        kind: ReaderDraftsProblemKind.UnservedBlock,
        pullRequest,
        reader,
      }),
    );
    const blockReading = blocks.readingFor({
      pullRequest: this.#source.pullRequest,
      role: reader.role,
      served,
    });
    if (blockReading.problem !== undefined) {
      return {
        items: ReaderDraftsNoItems,
        problems: [...unserved, { ...blockReading.problem, reader }],
        reader,
      };
    }
    return ReaderDraftsRoles[reader.role].parts.reduce<ReaderDraftsReading>(
      (reading, part) => {
        const drafts = ReaderDrafts.#partOf({
          candidates: blockReading.parts[part],
          part,
          reader,
        });
        return {
          items: { ...reading.items, [part]: drafts.items },
          problems: [...reading.problems, ...drafts.problems],
          reader,
        };
      },
      { items: ReaderDraftsNoItems, problems: unserved, reader },
    );
  }

  public static of(source: ReaderDraftsSource): ReaderDrafts {
    return new ReaderDrafts(source);
  }

  public write(): Result<ReaderDraftsWritten, ReaderDraftsRefusal> {
    const problems = [
      ...this.problems,
      ...this.#outputs.value.flatMap(({ path }): readonly ReaderDraftsProblem[] =>
        existsSync(path) ? [{ kind: ReaderDraftsProblemKind.OutputExists, path }] : [],
      ),
    ];
    if (problems.length > 0) {
      return { error: new ReaderDraftsRefusal({ problems }) };
    }
    for (const step of [
      {
        path: this.#source.directory,
        run: () => mkdirSync(this.#source.directory, { recursive: true }),
      },
      ...this.#outputs.value.map(({ entries, path }) => ({
        path,
        run: () =>
          writeFileSync(
            path,
            `${JSON.stringify(
              entries.map(({ id, item }) => ({ ...item.record, id })),
              null,
              2,
            )}\n`,
            { encoding: 'utf8', flag: 'wx' },
          ),
      })),
    ]) {
      const failure = ReaderDrafts.#failureOf(step);
      if (failure !== null) {
        return { error: new ReaderDraftsRefusal({ problems: [failure] }) };
      }
    }
    return { data: this.#outputs.value.map(({ entries, ...written }) => written) };
  }
}
