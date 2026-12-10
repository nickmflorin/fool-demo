import type { IRuleAttachment } from './types.mts';
import type { RuleOperation } from '../../config/rules.mts';

import { RuleExcludeAgent, RuleReviewer } from '../../config/rules.mts';
import { Model } from '../base/index.mts';

interface AttachmentData {
  readonly operations: readonly RuleOperation[];
  readonly review: readonly RuleReviewer[];
}

/**
 * Decides when a rule is handed to an agent, from the operations and the reviewers it names.
 */
export class RuleAttachment extends Model<AttachmentData> implements IRuleAttachment {
  public get excludeAgent(): null | RuleExcludeAgent {
    if (!this.raw.review.includes(RuleReviewer.Copilot)) {
      return RuleExcludeAgent.CodeReview;
    }
    return this.onFile ? null : RuleExcludeAgent.CloudAgent;
  }

  public get namesCreateBesideWrite(): boolean {
    return this.raw.operations.includes('create') && this.onWrite;
  }

  public get onCreate(): boolean {
    return this.onWrite || this.raw.operations.includes('create');
  }

  public get onFence(): boolean {
    return this.raw.operations.includes('fence');
  }

  public get onFile(): boolean {
    return this.onRead || this.onCreate;
  }

  public get onPlan(): boolean {
    return this.raw.operations.includes('plan');
  }

  public get onRead(): boolean {
    return this.raw.operations.includes('read');
  }

  public get onWrite(): boolean {
    return this.raw.operations.includes('write');
  }

  public get reachesCopilot(): boolean {
    return this.onFile || this.raw.review.includes(RuleReviewer.Copilot);
  }

  /**
   * Decides when a rule is handed over from the operations and the reviewers it names, whether a
   * library file declares them or a rule about to be written does.
   */
  public static of(
    operations: readonly RuleOperation[],
    review: readonly RuleReviewer[] = [],
  ): RuleAttachment {
    return new RuleAttachment({ operations, review });
  }

  public attachesToWrite(isCreating: boolean): boolean {
    return isCreating ? this.onCreate : this.onWrite;
  }
}
