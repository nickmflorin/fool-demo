import type { ToolingErrorConfig } from '@tooling/lib/errors';
import { ToolingError } from '@tooling/lib/errors';

import type { FeedbackItem } from './feedback-item.mts';
import type {
  FeedbackSeverity,
  FeedbackSeverityBand,
} from '../../../../config/pull-requests/feedback/rating.mts';

import { FeedbackSeverityRefusalReason } from './model.mts';

/**
 * Defines what a {@link CompositionFileError} is built from.
 */
export interface CompositionFileErrorConfig extends ToolingErrorConfig {
  /**
   * The reason the file could not be used.
   */
  readonly detail: string;
  readonly path: string;
}

/**
 * Reports that a file read to compose a review could not be used.
 */
export class CompositionFileError extends ToolingError<CompositionFileErrorConfig> {
  public get path(): string {
    return this.config.path;
  }

  protected describe(): string {
    return `${this.config.path} could not be used: ${this.config.detail}`;
  }
}

/**
 * Defines what a refusal of feedback items is built from.
 */
export interface FeedbackItemsRefusalConfig extends ToolingErrorConfig {
  readonly items: readonly FeedbackItem[];
}

/**
 * Defines what an {@link UnledFeedbackRefusal} is built from.
 */
export interface UnledFeedbackRefusalConfig extends FeedbackItemsRefusalConfig {
  /**
   * The name of the input a lead section is passed through, as the refusal names it.
   */
  readonly leadInput: string;
}

abstract class FeedbackItemsRefusal<
  C extends FeedbackItemsRefusalConfig = FeedbackItemsRefusalConfig,
> extends ToolingError<C> {
  public get items(): readonly FeedbackItem[] {
    return this.config.items;
  }

  protected get itemLines(): readonly string[] {
    return this.config.items.map(item => `- ${item.place}: ${item.summary}`);
  }
}

/**
 * Reports the proposals found in a part of a review that a review agent wrote.
 *
 * A proposal is added only at the developer's request, never by a review agent.
 */
export class AgentProposalRefusal extends FeedbackItemsRefusal {
  protected describe(): string {
    return [
      `${this.config.items.length} proposal(s) in the rules or lens parts:`,
      ...this.itemLines,
      "A proposal is added by the developer's request and never by a review agent, so a part " +
        'a review agent wrote carries none. Remove each proposal from the part.',
    ].join('\n');
  }
}

/**
 * Reports the feedback items that carry a relation to a review's lead section where the review was
 * given no lead section.
 */
export class UnledFeedbackRefusal extends FeedbackItemsRefusal<UnledFeedbackRefusalConfig> {
  protected describe(): string {
    return [
      `${this.items.length} item(s) carry relationToLead, and no ${this.config.leadInput} ` +
        'names the lead section:',
      ...this.itemLines,
    ].join('\n');
  }
}

/**
 * Reports the correctness drafts that match no draft a feedback-triager returned in the session, or
 * that carry the developer-request source.
 */
export class UnprovenCorrectnessRefusal extends FeedbackItemsRefusal {
  protected describe(): string {
    return [
      `${this.config.items.length} correctness draft(s) match no draft a feedback-triager ` +
        'returned in this session, or carry the developer-request source:',
      ...this.itemLines,
    ].join('\n');
  }
}

export interface FeedbackSeverityRefusalConfig extends ToolingErrorConfig {
  readonly band: FeedbackSeverityBand | null;
  readonly reason: FeedbackSeverityRefusalReason;
  readonly recomputed: FeedbackSeverity;
  readonly stated: FeedbackSeverity;
}

const RefusalReasonDescriptions = {
  [FeedbackSeverityRefusalReason.Disagrees]: 'disagrees with the severity its assessment rates',
  [FeedbackSeverityRefusalReason.OutsideBand]: 'lies outside the band its classification allows',
  [FeedbackSeverityRefusalReason.UnknownClassification]:
    'names a classification the registry does not hold',
} as const satisfies Record<FeedbackSeverityRefusalReason, string>;

/**
 * Reports that a feedback item's stated severity was refused.
 */
export class FeedbackSeverityRefusal extends ToolingError<FeedbackSeverityRefusalConfig> {
  public get band(): FeedbackSeverityBand | null {
    return this.config.band;
  }

  public get reason(): FeedbackSeverityRefusalReason {
    return this.config.reason;
  }

  public get recomputed(): FeedbackSeverity {
    return this.config.recomputed;
  }

  public get stated(): FeedbackSeverity {
    return this.config.stated;
  }

  protected describe(): string {
    const { band } = this.config;
    const bounds = band === null ? 'no band' : `the band ${band.min} to ${band.max}`;
    const verdict = RefusalReasonDescriptions[this.config.reason];
    const subject = `The stated severity ${this.config.stated} ${verdict}`;
    return `${subject}: it rates ${this.config.recomputed} under ${bounds}.`;
  }
}
