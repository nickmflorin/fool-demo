import {
  StoppedReviewCause,
  StoppedReviewOwedReason,
  StoppedReviewReaderRole,
} from '../../model/github/reviews/stopped-review/constants.mts';
import { AgentId } from '../generated/agent-ids.mts';

import { ResumeReviewCommandName } from './review-procedure-events.mts';

/**
 * Defines the wording a stopped review uses for each cause.
 */
export const StoppedReviewCauses = {
  [StoppedReviewCause.BareLead]: {
    compactedLead: 'compacted and could not be split, so nothing could move to a slice reader',
    tried: 'the bundler could not split it, so no rule moved to a slice reader',
    words:
      'the lead reader compacted its context and could not be split to move rules to other readers',
  },
  [StoppedReviewCause.Coverage]: {
    compactedLead: 'compacted again after its rules moved to slice readers',
    tried: 'it was checked for coverage again after its first failure',
    words: 'a reader failed, a second time, the check that it read every rule it was handed',
  },
  [StoppedReviewCause.ReaderCeiling]: {
    compactedLead: 'compacted, and splitting it would have passed the reader ceiling',
    tried: 'the bundler refused to split it, because the split would pass the reader ceiling',
    words:
      'a reader compacted its context, and splitting it would have taken the review past the ' +
      'number of readers it may run',
  },
  [StoppedReviewCause.Report]: {
    compactedLead: 'compacted before it reported',
    tried: 'it was launched again after it first failed to report',
    words: 'a reader failed to report a second time',
  },
} as const satisfies Record<
  StoppedReviewCause,
  { readonly compactedLead: string; readonly tried: string; readonly words: string }
>;

/**
 * Defines the agent type that runs each reader role, and the words that name the role.
 */
export const StoppedReviewReaderRoles = {
  [StoppedReviewReaderRole.Lead]: { agentType: AgentId.PrReviewer, words: 'The lead reader' },
  [StoppedReviewReaderRole.Slice]: { agentType: AgentId.PrRuleReviewer, words: 'The slice reader' },
  [StoppedReviewReaderRole.TestLead]: {
    agentType: AgentId.PrRuleReviewer,
    words: "The test reviewer's lead reader",
  },
} as const satisfies Record<
  StoppedReviewReaderRole,
  { readonly agentType: AgentId; readonly words: string }
>;

/**
 * Defines the words that state each owed reason after the reader's name.
 */
export const StoppedReviewOwedReasons = {
  [StoppedReviewOwedReason.Compacted]: { words: 'compacted its context before it finished' },
  [StoppedReviewOwedReason.MissingReader]: { words: 'was never launched' },
  [StoppedReviewOwedReason.MissingTranscript]: { words: 'left no record of its run' },
  [StoppedReviewOwedReason.NoReport]: { words: 'returned no report' },
  [StoppedReviewOwedReason.OtherPullRequest]: { words: 'was launched for another pull request' },
  [StoppedReviewOwedReason.StaleReader]: { words: 'started before its rules were last planned' },
  [StoppedReviewOwedReason.UnplannedReader]: { words: 'is a reader no plan holds' },
  [StoppedReviewOwedReason.UnreadChunk]: { words: 'did not read every rule it was handed' },
} as const satisfies Record<StoppedReviewOwedReason, { readonly words: string }>;

/**
 * Defines the command that resumes a stopped review.
 */
export const StoppedReviewResumeCommand = [
  'yarn workspace @tooling/agents',
  ResumeReviewCommandName,
].join(' ');

/**
 * Defines the path of the `pr-reviewing` skill's reference on a stopped review.
 */
export const StoppedReviewReferencePath =
  '.claude/skills/pr-reviewing/references/stopped-review.md';
