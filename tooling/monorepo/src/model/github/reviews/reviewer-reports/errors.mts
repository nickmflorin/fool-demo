import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type {
  ReaderDraftsProblem,
  ReaderDraftsReader,
  ReaderDraftsUnknownReader,
} from './types.mts';

import {
  ReaderDraftsPullRequestHeadingMark,
  ReaderDraftsRoles,
} from '../../../../config/pull-requests/reader-drafts.mts';

import { ReaderDraftsHeading } from './constants.mts';
import { ReaderDraftsProblemKind, ReaderDraftsUnknownReason } from './types.mts';

/**
 * Defines what a {@link ReaderDraftsRefusal} carries: every problem that kept the drafts from being
 * written.
 */
export interface ReaderDraftsRefusalConfig extends ToolingErrorConfig {
  readonly problems: readonly ReaderDraftsProblem[];
}

/**
 * An extension of {@link ToolingError} that refuses a write of the reader drafts, carrying every
 * problem that kept it from happening.
 */
export class ReaderDraftsRefusal extends ToolingError<ReaderDraftsRefusalConfig> {
  public get problems(): readonly ReaderDraftsProblem[] {
    return this.config.problems;
  }

  static #lineOf(problem: ReaderDraftsProblem): string {
    switch (problem.kind) {
      case ReaderDraftsProblemKind.CarriesId:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: ${problem.part}[${problem.index}] ` +
          `carries the id "${problem.id}"; ids are assigned here, so a draft carries none.`
        );
      case ReaderDraftsProblemKind.ExtraBlocks:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: its report holds ${problem.count} ` +
          `json blocks under ${ReaderDraftsHeading}, and holds exactly one.`
        );
      case ReaderDraftsProblemKind.InvalidBlock:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: the json block under ` +
          `${ReaderDraftsHeading} is not an object of ` +
          `${ReaderDraftsRoles[problem.reader.role].parts.join(' and ')} lists: ${problem.detail}`
        );
      case ReaderDraftsProblemKind.InvalidDraft:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: ${problem.part}[${problem.index}] ` +
          `fails the draft schema: ${problem.detail}`
        );
      case ReaderDraftsProblemKind.MissingBlock:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: its last report holds no json ` +
          `block under ${ReaderDraftsHeading}.`
        );
      case ReaderDraftsProblemKind.OutputExists:
        return (
          `${problem.path} already exists; assigned ids are never renumbered, so it is not ` +
          'overwritten.'
        );
      case ReaderDraftsProblemKind.UnknownClassification:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: ${problem.part}[${problem.index}] ` +
          `names the classification "${problem.classification}", which the classification ` +
          'registry does not hold.'
        );
      case ReaderDraftsProblemKind.UnknownReader:
        return (
          `agent ${problem.agentId} is named as a ${problem.role}, ` +
          `but ${ReaderDraftsRefusal.#unknownReasonOf(problem)}`
        );
      case ReaderDraftsProblemKind.UnservedBlock:
        return (
          `${ReaderDraftsRefusal.#readerOf(problem.reader)}: its report holds a json block under ` +
          `${ReaderDraftsHeading}${ReaderDraftsPullRequestHeadingMark}${problem.pullRequest}, ` +
          'a pull request it does not review.'
        );
      case ReaderDraftsProblemKind.Unwritable:
        return `${problem.path} could not be written: ${problem.detail}`;
    }
  }

  static #readerOf({ agentId, agentType }: ReaderDraftsReader): string {
    return `${agentType} (agent ${agentId})`;
  }

  static #unknownReasonOf({ pullRequest, reason, role }: ReaderDraftsUnknownReader): string {
    switch (reason) {
      case ReaderDraftsUnknownReason.NotAReader:
        return `it is none of ${ReaderDraftsRoles[role].agentTypes.join(', ')}.`;
      case ReaderDraftsUnknownReason.NoTranscript:
        return 'this session holds no transcript of it.';
      case ReaderDraftsUnknownReason.OtherPullRequest:
        return `its opening prompt does not name pull request #${pullRequest}.`;
    }
  }

  protected describe(): string {
    return this.config.problems.map(problem => ReaderDraftsRefusal.#lineOf(problem)).join('\n');
  }
}
