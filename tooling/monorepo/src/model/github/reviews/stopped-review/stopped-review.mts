import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';

import type {
  IStoppedReview,
  StoppedReviewCheckout,
  StoppedReviewCorrectness,
  StoppedReviewEntries,
  StoppedReviewEntry,
  StoppedReviewOwedReader,
  StoppedReviewReader,
  StoppedReviewReaderFile,
  StoppedReviewReaderLaunch,
  StoppedReviewReadersByState,
  StoppedReviewRecord,
  StoppedReviewReportedReader,
  StoppedReviewResumption,
  StoppedReviewSource,
  StoppedReviewSourceReader,
  StoppedReviewState,
} from './types.mts';
import type { ReviewCorpusKind } from '../../../../config/rules.mts';
import type { ReviewCorpusReaderName } from '../../../rules/selection/reviewing/types.mts';

import { ReviewStopNoticeOpening } from '../../../../config/pull-requests/review-procedure-events.mts';
import {
  StoppedReviewCauses,
  StoppedReviewOwedReasons,
  StoppedReviewReaderRoles,
  StoppedReviewReferencePath,
  StoppedReviewResumeCommand,
} from '../../../../config/pull-requests/stopped-review.mts';
import { ReviewCorpusLeadReader, ReviewCorpusPlanFileSuffix } from '../../../../config/rules.mts';
import { Lazy } from '../../../base/index.mts';
import { Handoff } from '../../../handoffs/handoff.mts';
import { ReviewCorpusRunLayout } from '../../../rules/selection/reviewing/run/layout.mts';

import {
  StoppedReviewCorrectnessKind,
  StoppedReviewFilesDirectoryName,
  StoppedReviewLeadNamePattern,
  StoppedReviewNoticeFileName,
  StoppedReviewOwedReason,
  StoppedReviewPromptFileSuffix,
  StoppedReviewReaderLaunchKind,
  StoppedReviewReaderRole,
  StoppedReviewReaderState,
  StoppedReviewRecordFileName,
  StoppedReviewReportFileSuffix,
  StoppedReviewResumeFailure,
  StoppedReviewShortHeadLength,
  StoppedReviewTestLeadNamePattern,
} from './constants.mts';
import {
  StoppedReviewNotStoppedError,
  StoppedReviewResumeError,
  StoppedReviewUnknownReaderError,
  StoppedReviewUnreadableError,
  StoppedReviewUnwritableError,
} from './errors.mts';
import { StoppedReviewRecordSchema } from './schemas.mts';

/**
 * Owns a review that stopped before it posted, and the files and handoff from which another
 * session finishes it.
 */
export class StoppedReview implements IStoppedReview {
  static readonly #reasonList = new Intl.ListFormat('en', { type: 'conjunction' });
  readonly #state: StoppedReviewState;
  readonly #byState = new Lazy(
    (): StoppedReviewReadersByState =>
      this.#state.record.readers.reduce<StoppedReviewReadersByState>(
        (byState, reader) => this.#withReader(byState, reader),
        { owed: [], reported: [] },
      ),
  );
  readonly #correctness = new Lazy((): StoppedReviewCorrectness => {
    const { correctnessFile } = this.#state.record;
    if (correctnessFile === null) {
      return { kind: StoppedReviewCorrectnessKind.None };
    }
    return existsSync(correctnessFile)
      ? { kind: StoppedReviewCorrectnessKind.Saved, path: correctnessFile }
      : { kind: StoppedReviewCorrectnessKind.Gone, path: correctnessFile };
  });
  readonly #notice = new Lazy((): string =>
    [
      ReviewStopNoticeOpening,
      '',
      'It stopped at commit ' +
        `\`${this.#state.record.head.slice(0, StoppedReviewShortHeadLength)}\` ` +
        `because ${StoppedReviewCauses[this.#state.record.cause].words}.`,
      '',
      `Readers that reported: ${this.reported.length} of ${this.#state.record.readers.length}. ` +
        'Readers still owed:',
      '',
      ...this.owed.map(reader => StoppedReview.#owedLineOf(reader)),
      '',
      "The review can be finished from a handoff saved on the reviewer's machine, without " +
        'running again the readers that reported.',
      '',
    ].join('\n'),
  );

  private constructor(state: StoppedReviewState) {
    this.#state = state;
  }

  public get notice(): string {
    return this.#notice.value;
  }

  public get owed(): readonly StoppedReviewOwedReader[] {
    return this.#byState.value.owed;
  }

  public get record(): StoppedReviewRecord {
    return this.#state.record;
  }

  public get reported(): readonly StoppedReviewReportedReader[] {
    return this.#byState.value.reported;
  }

  /**
   * Builds the phrase naming the agent an owed reader was launched as, or saying none was named.
   */
  static #agentWordsOf(launch: StoppedReviewReaderLaunch): string {
    switch (launch.kind) {
      case StoppedReviewReaderLaunchKind.Never:
        return 'no agent was named for it';
      case StoppedReviewReaderLaunchKind.Prompted:
        return launch.agentId === null
          ? 'no agent was named for it'
          : `agent \`${launch.agentId}\``;
      case StoppedReviewReaderLaunchKind.Unrecorded:
        return `agent \`${launch.agentId}\``;
    }
  }

  /**
   * Builds the handoff's step that reads or runs the correctness source.
   */
  static #correctnessStepOf(correctness: StoppedReviewCorrectness): string {
    switch (correctness.kind) {
      case StoppedReviewCorrectnessKind.Gone:
        return (
          'Run the correctness source, since its saved text at ' +
          `\`${correctness.path}\` is gone.`
        );
      case StoppedReviewCorrectnessKind.None:
        return 'Run the correctness source, since the stopped review saved none of its text.';
      case StoppedReviewCorrectnessKind.Saved:
        return (
          `Read the correctness source's text from \`${correctness.path}\` in place of running ` +
          'it again.'
        );
    }
  }

  /**
   * Builds the record entry of one source reader, with the file saved for it.
   */
  static #entryOf(
    { agentId, findings, name, prompt, report }: StoppedReviewSourceReader,
    failedReaders: ReadonlySet<ReviewCorpusReaderName>,
  ): StoppedReviewEntry {
    const isFailed = failedReaders.has(name);
    if (findings.length === 0 && !isFailed && agentId !== null && report !== null) {
      const path = join(StoppedReviewFilesDirectoryName, `${name}${StoppedReviewReportFileSuffix}`);
      return {
        file: { path, text: report },
        reader: { agentId, file: path, name, state: StoppedReviewReaderState.Reported },
      };
    }
    const owed = {
      agentType: StoppedReviewReaderRoles[StoppedReview.#roleOf(name)].agentType,
      name,
      reasons: [
        ...new Set([
          ...(isFailed || findings.length === 0 ? [StoppedReviewOwedReason.NoReport] : []),
          ...findings.map(({ kind }) => kind),
        ]),
      ],
      state: StoppedReviewReaderState.Owed,
    };
    if (prompt !== null) {
      const path = join(StoppedReviewFilesDirectoryName, `${name}${StoppedReviewPromptFileSuffix}`);
      return {
        file: { path, text: prompt },
        reader: {
          ...owed,
          launch: { agentId, file: path, kind: StoppedReviewReaderLaunchKind.Prompted },
        },
      };
    }
    return {
      file: null,
      reader: {
        ...owed,
        launch:
          agentId === null
            ? { kind: StoppedReviewReaderLaunchKind.Never }
            : { agentId, kind: StoppedReviewReaderLaunchKind.Unrecorded },
      },
    };
  }

  /**
   * Builds the notice's line for one owed reader.
   */
  static #owedLineOf({ name, reasons }: StoppedReviewOwedReader): string {
    return (
      `- ${StoppedReviewReaderRoles[StoppedReview.#roleOf(name)].words} \`${name}\` ` +
      `${StoppedReview.#reasonsTextOf(reasons)}.`
    );
  }

  /**
   * Resolves the file holding the prompt an owed reader was launched from, or `null` where its
   * launch saved none.
   */
  static #promptFileOf(launch: StoppedReviewReaderLaunch): null | string {
    switch (launch.kind) {
      case StoppedReviewReaderLaunchKind.Never:
      case StoppedReviewReaderLaunchKind.Unrecorded:
        return null;
      case StoppedReviewReaderLaunchKind.Prompted:
        return launch.file;
    }
  }

  /**
   * Reads one reader file saved in a review directory.
   */
  static #readFileOf(
    directory: string,
    file: string,
  ): Result<StoppedReviewReaderFile, StoppedReviewUnreadableError> {
    const path = join(directory, file);
    try {
      return { data: { path: file, text: readFileSync(path, 'utf8') } };
    } catch (cause) {
      return { error: new StoppedReviewUnreadableError({ cause, path }) };
    }
  }

  /**
   * Joins the words of each owed reason into one phrase.
   */
  static #reasonsTextOf(reasons: StoppedReviewOwedReader['reasons']): string {
    return StoppedReview.#reasonList.format(
      reasons.map(reason => StoppedReviewOwedReasons[reason].words),
    );
  }

  /**
   * Resolves the role a reader takes from its name.
   */
  static #roleOf(name: ReviewCorpusReaderName): StoppedReviewReaderRole {
    if (StoppedReviewLeadNamePattern.test(name)) {
      return StoppedReviewReaderRole.Lead;
    }
    if (StoppedReviewTestLeadNamePattern.test(name)) {
      return StoppedReviewReaderRole.TestLead;
    }
    return StoppedReviewReaderRole.Slice;
  }

  /**
   * Resolves the file saved for one reader, its report or its prompt, or `null` where none was
   * saved.
   */
  static #savedFileOf(reader: StoppedReviewReader): null | string {
    switch (reader.state) {
      case StoppedReviewReaderState.Owed:
        return StoppedReview.#promptFileOf(reader.launch);
      case StoppedReviewReaderState.Reported:
        return reader.file;
    }
  }

  /**
   * Writes one file of a stopped review, yielding the error where the write fails.
   */
  static #writeErrorOf({
    path,
    text,
  }: StoppedReviewReaderFile): null | StoppedReviewUnwritableError {
    try {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      return null;
    } catch (cause) {
      return new StoppedReviewUnwritableError({ cause, path });
    }
  }

  /**
   * Builds the handoff's open decisions for one owed reader.
   */
  #decisionsOf({ name, reasons }: StoppedReviewOwedReader): readonly string[] {
    if (!reasons.includes(StoppedReviewOwedReason.Compacted)) {
      return [];
    }
    switch (StoppedReview.#roleOf(name)) {
      case StoppedReviewReaderRole.Lead:
      case StoppedReviewReaderRole.TestLead:
        return [
          `- \`${name}\` ${StoppedReviewCauses[this.#state.record.cause].compactedLead}. ` +
            'Relaunching it as it is can compact again, and reviewing the diff in passes starts ' +
            'a new round. Recommended: review the diff in passes.',
        ];
      case StoppedReviewReaderRole.Slice:
        return [];
    }
  }

  /**
   * Resolves the prompt file of a launch against the review directory.
   */
  #launchAt(launch: StoppedReviewReaderLaunch): StoppedReviewReaderLaunch {
    switch (launch.kind) {
      case StoppedReviewReaderLaunchKind.Never:
      case StoppedReviewReaderLaunchKind.Unrecorded:
        return launch;
      case StoppedReviewReaderLaunchKind.Prompted:
        return { ...launch, file: this.#pathOf(launch.file) };
    }
  }

  /**
   * Builds the handoff's step that relaunches one owed reader.
   */
  #launchStepOf({ agentType, launch, name }: StoppedReviewOwedReader): string {
    switch (launch.kind) {
      case StoppedReviewReaderLaunchKind.Never:
        return (
          `Launch \`${name}\` as a \`${agentType}\`, with its prompt written as the skill ` +
          "writes a reader's."
        );
      case StoppedReviewReaderLaunchKind.Prompted:
        return `Launch \`${name}\` as a \`${agentType}\` from the prompt in \`${launch.file}\`.`;
      case StoppedReviewReaderLaunchKind.Unrecorded:
        return (
          `Launch \`${name}\` as a \`${agentType}\`. Its prompt was not recorded, so it is ` +
          "written as the skill writes a reader's."
        );
    }
  }

  /**
   * Resolves a file's path against the review directory.
   */
  #pathOf(file: string): string {
    return join(this.#state.directory, file);
  }

  /**
   * Resolves the path of a corpus's plan file in the review directory.
   */
  #planPathOf(corpus: ReviewCorpusKind): string {
    return join(this.#state.directory, `${corpus}${ReviewCorpusPlanFileSuffix}`);
  }

  /**
   * Builds the handoff's gotcha that states what was tried for one owed reader.
   */
  #triedLineOf({ launch, name, reasons }: StoppedReviewOwedReader): string {
    return (
      `- \`${name}\` (${StoppedReview.#agentWordsOf(launch)}): ` +
      `${StoppedReviewCauses[this.#state.record.cause].tried}, and ` +
      `it ${StoppedReview.#reasonsTextOf(reasons)}.`
    );
  }

  /**
   * Adds one reader to the list of its state, with any file saved for it resolved against the
   * review directory.
   */
  #withReader(
    { owed, reported }: StoppedReviewReadersByState,
    reader: StoppedReviewReader,
  ): StoppedReviewReadersByState {
    switch (reader.state) {
      case StoppedReviewReaderState.Owed:
        return { owed: [...owed, { ...reader, launch: this.#launchAt(reader.launch) }], reported };
      case StoppedReviewReaderState.Reported:
        return { owed, reported: [...reported, { ...reader, file: this.#pathOf(reader.file) }] };
    }
  }

  /**
   * Builds a stopped review from the state of a review at its stop.
   *
   * A reader is reported only where it has no findings, is not named in the source's failed readers
   * and has both an agent id and a report. Every other reader is owed.
   *
   * @param {StoppedReviewSource} source The state of the review at its stop.
   *
   * @returns {Result<
   *   StoppedReview,
   *   StoppedReviewNotStoppedError | StoppedReviewUnknownReaderError
   * >} The stopped review, {@link StoppedReviewNotStoppedError} where every reader is reported, or
   *   {@link StoppedReviewUnknownReaderError} where a failed reader's name is not in the plan.
   */
  public static of(
    source: StoppedReviewSource,
  ): Result<StoppedReview, StoppedReviewNotStoppedError | StoppedReviewUnknownReaderError> {
    const planned = new Set(source.readers.map(({ name }) => name));
    const unknown = (source.failedReaders ?? []).filter(name => !planned.has(name));
    if (unknown.length > 0) {
      return {
        error: new StoppedReviewUnknownReaderError({
          names: unknown,
          pullRequest: source.pullRequest,
        }),
      };
    }
    const failedReaders = new Set(source.failedReaders);
    const { files, readers } = source.readers.reduce<StoppedReviewEntries>(
      (entries, sourceReader) => {
        const { file, reader } = StoppedReview.#entryOf(sourceReader, failedReaders);
        return {
          files: file === null ? entries.files : [...entries.files, file],
          readers: [...entries.readers, reader],
        };
      },
      { files: [], readers: [] },
    );
    if (readers.every(reader => reader.state === StoppedReviewReaderState.Reported)) {
      return { error: new StoppedReviewNotStoppedError({ pullRequest: source.pullRequest }) };
    }
    return {
      data: new StoppedReview({
        directory: source.directory,
        files,
        record: {
          cause: source.cause,
          corpora: source.corpora,
          correctnessFile: source.correctnessFile,
          directory: source.directory,
          head: source.head,
          pullRequest: source.pullRequest,
          readers,
          sessionIds: source.sessionIds,
          stoppedAt: source.stoppedAt,
        },
      }),
    };
  }

  /**
   * Reads the stopped review recorded in a review directory, with every reader file saved beside
   * its record.
   *
   * @param {string} directory The review directory the stopped review was written into.
   */
  public static read(directory: string): Result<StoppedReview, StoppedReviewUnreadableError> {
    const path = join(directory, StoppedReviewRecordFileName);
    const { data, error } = readJsonFile(path, {
      requireExistence: true,
      schema: StoppedReviewRecordSchema,
    });
    if (error !== undefined) {
      return { error: new StoppedReviewUnreadableError({ cause: error, path }) };
    }
    const files: StoppedReviewReaderFile[] = [];
    for (const reader of data.readers) {
      const file = StoppedReview.#savedFileOf(reader);
      if (file !== null) {
        const read = StoppedReview.#readFileOf(directory, file);
        if (read.error !== undefined) {
          return { error: read.error };
        }
        files.push(read.data);
      }
    }
    return { data: new StoppedReview({ directory, files, record: data }) };
  }

  public handoffFor({ branch, created, root, worktree }: StoppedReviewCheckout): Handoff {
    return Handoff.of({
      branch,
      created,
      done: [
        `- The review of pull request #${this.record.pullRequest} stopped at head ` +
          `\`${this.record.head}\` at ${this.record.stoppedAt}, because ` +
          `${StoppedReviewCauses[this.record.cause].words}.`,
        `- The review directory is \`${this.#state.directory}\`.`,
        ...this.reported.map(
          ({ agentId, file, name }) =>
            `- \`${name}\` (agent \`${agentId}\`) reported, and its report is \`${file}\`.`,
        ),
      ],
      gotchas: [
        ...this.owed.map(reader => this.#triedLineOf(reader)),
        `- The review reads the pinned head \`${this.record.head}\` from git objects, so any ` +
          'checkout of the repository serves.',
        `- A head other than \`${this.record.head}\` ends the stopped review, and the review ` +
          'starts again as a new round.',
        `- The review directory \`${this.#state.directory}\` is a session scratchpad, so ` +
          'clearing it loses the stopped review.',
      ],
      next: [
        `Run \`${StoppedReviewResumeCommand} ${this.#state.directory} --pull ` +
          `${this.record.pullRequest}\`. A refusal means the review starts again as a new round.`,
        ...this.owed.map(reader => this.#launchStepOf(reader)),
        'Run the coverage check over every reader, reported and relaunched, as `name=agentId`, ' +
          'then carry on from "Merge and vet each report", reading each reported reader\'s ' +
          'report file.',
        StoppedReview.#correctnessStepOf(this.#correctness.value),
      ].map((step, index) => `${index + 1}. ${step}`),
      openDecisions: this.owed.flatMap(reader => this.#decisionsOf(reader)),
      pullRequest: `#${this.record.pullRequest}`,
      readFirst: [
        `- \`${StoppedReviewReferencePath}\`, the "A Stopped Review" reference of the ` +
          '`pr-reviewing` skill.',
        `- \`${this.#pathOf(StoppedReviewRecordFileName)}\`, the record of the stop.`,
      ],
      repository: root,
      title: `Finish the stopped review of pull request #${this.record.pullRequest}`,
      topic: `review-${this.record.pullRequest}-stopped`,
      worktree,
    });
  }

  public resumptionAt(liveHead: string): Result<StoppedReviewResumption, StoppedReviewResumeError> {
    if (liveHead !== this.record.head) {
      return {
        error: new StoppedReviewResumeError({
          liveHead,
          pinnedHead: this.record.head,
          reason: StoppedReviewResumeFailure.HeadMoved,
        }),
      };
    }
    const missing = this.record.corpora.find(corpus => !existsSync(this.#planPathOf(corpus)));
    if (missing !== undefined) {
      return {
        error: new StoppedReviewResumeError({
          path: this.#planPathOf(missing),
          reason: StoppedReviewResumeFailure.CorpusMissing,
        }),
      };
    }
    return {
      data: {
        correctness: this.#correctness.value,
        hasLeadReport: this.reported.some(
          ({ name }) =>
            name === ReviewCorpusLeadReader ||
            name === ReviewCorpusRunLayout.leadNameOf(this.record.pullRequest),
        ),
        owed: this.owed,
        reported: this.reported,
        sessionIds: this.record.sessionIds,
      },
    };
  }

  public write(): Result<readonly string[], StoppedReviewUnwritableError> {
    const files = [
      {
        path: this.#pathOf(StoppedReviewRecordFileName),
        text: `${JSON.stringify(this.#state.record, null, 2)}\n`,
      },
      { path: this.#pathOf(StoppedReviewNoticeFileName), text: this.notice },
      ...this.#state.files.map(({ path, text }) => ({ path: this.#pathOf(path), text })),
    ];
    for (const file of files) {
      const error = StoppedReview.#writeErrorOf(file);
      if (error !== null) {
        return { error };
      }
    }
    return { data: files.map(({ path }) => path) };
  }
}
