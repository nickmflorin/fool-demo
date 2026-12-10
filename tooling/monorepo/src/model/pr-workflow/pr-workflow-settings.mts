import { join } from 'node:path';

import type {
  FeedbackPoliciesByOrigin,
  IPrWorkflowSettings,
  PrWorkflowSettingsLoadOptions,
  PrWorkflowSettingsOptions,
  PrWorkflowSettingsState,
  SinglePoliciesByTrigger,
  StackedPoliciesBySetting,
} from './types.mts';
import type { SingleAfterPushTrigger } from '../../config/pr-workflow.mts';
import type { RejectedSetting } from '../checks/index.mts';

import {
  AfterPushPolicy,
  AfterPushPolicyRanks,
  AfterPushTrigger,
  CommittedPrWorkflowConfigFile,
  DefaultAfterPushPolicies,
  DefaultFeedbackPolicies,
  DefaultStackedPolicies,
  LocalPrWorkflowConfigEnvironmentVariable,
  LocalPrWorkflowConfigFile,
  StackedAfterPushSetting,
} from '../../config/pr-workflow.mts';
import { importSettingsFile, loadLocalSettingsFile } from '../checks/index.mts';
import { FeedbackOrigin } from '../github/reviews/feedback/constants.mts';

import { parsePrWorkflowSettings } from './parse.mts';

/**
 * Resolves the after-push policies a checkout runs under, from the committed
 * `pr-workflow.config.mts` and a machine's own `pr-workflow.config.local.mts`.
 */
export class PrWorkflowSettings implements IPrWorkflowSettings {
  readonly #state: PrWorkflowSettingsState;

  private constructor(state: PrWorkflowSettingsState) {
    this.#state = state;
  }

  public get ciPolicy(): AfterPushPolicy {
    return this.#state.singlePolicies[AfterPushTrigger.Ci];
  }

  public get conflictsPolicy(): AfterPushPolicy {
    return this.#state.singlePolicies[AfterPushTrigger.Conflicts];
  }

  public get feedbackPolicies(): FeedbackPoliciesByOrigin {
    return this.#state.feedbackPolicies;
  }

  public get noticesFeedback(): boolean {
    return Object.values(this.#state.feedbackPolicies).some(
      policy => policy !== AfterPushPolicy.Never,
    );
  }

  public get reactsAfterPush(): boolean {
    return (
      this.noticesFeedback ||
      [
        ...Object.values(this.#state.singlePolicies),
        this.#state.stackedPolicies[StackedAfterPushSetting.Rebase],
      ].some(policy => policy !== AfterPushPolicy.Never)
    );
  }

  public get rejected(): readonly RejectedSetting[] {
    return this.#state.rejected;
  }

  public get stackedFeedbackPolicies(): FeedbackPoliciesByOrigin {
    return PrWorkflowSettings.#feedbackPoliciesOf(origin => {
      const own = this.#state.feedbackPolicies[origin];
      const stacked = this.#state.stackedPolicies[StackedAfterPushSetting.Feedback];
      return AfterPushPolicyRanks[own] <= AfterPushPolicyRanks[stacked] ? own : stacked;
    });
  }

  public get stackedPolicies(): StackedPoliciesBySetting {
    return this.#state.stackedPolicies;
  }

  static #feedbackPoliciesOf(
    policyOf: (origin: FeedbackOrigin) => AfterPushPolicy,
  ): FeedbackPoliciesByOrigin {
    return {
      [FeedbackOrigin.OwnNotes]: policyOf(FeedbackOrigin.OwnNotes),
      [FeedbackOrigin.PeerReview]: policyOf(FeedbackOrigin.PeerReview),
      [FeedbackOrigin.SelfReview]: policyOf(FeedbackOrigin.SelfReview),
    };
  }

  static #singlePoliciesOf(
    policyOf: (trigger: SingleAfterPushTrigger) => AfterPushPolicy,
  ): SinglePoliciesByTrigger {
    return {
      [AfterPushTrigger.Ci]: policyOf(AfterPushTrigger.Ci),
      [AfterPushTrigger.Conflicts]: policyOf(AfterPushTrigger.Conflicts),
    };
  }

  static #stackedPoliciesOf(
    policyOf: (setting: StackedAfterPushSetting) => AfterPushPolicy,
  ): StackedPoliciesBySetting {
    return {
      [StackedAfterPushSetting.Feedback]: policyOf(StackedAfterPushSetting.Feedback),
      [StackedAfterPushSetting.Rebase]: policyOf(StackedAfterPushSetting.Rebase),
    };
  }

  /**
   * Loads the policies a checkout runs under: its committed config, overridden setting by setting
   * by the machine's own where it keeps one.
   *
   * A committed file that fails to load is thrown, and a machine's own file that fails to load is
   * reported and ignored. Under `CHECKS=off` the policies are {@link PrWorkflowSettings.off}'s,
   * where every trigger is `never`.
   *
   * @throws {Error} If the committed config file is missing or does not load.
   */
  public static async load({
    env,
    mainCheckoutRoot,
    root,
  }: PrWorkflowSettingsLoadOptions): Promise<PrWorkflowSettings> {
    if (env.CHECKS === 'off') {
      return PrWorkflowSettings.off();
    }
    const committedFile = join(root, CommittedPrWorkflowConfigFile);
    const [settings, local] = await Promise.all([
      importSettingsFile(committedFile),
      loadLocalSettingsFile(
        env[LocalPrWorkflowConfigEnvironmentVariable] ??
          join(mainCheckoutRoot ?? root, LocalPrWorkflowConfigFile),
      ),
    ]);
    const resolved = PrWorkflowSettings.of({
      committed: { file: committedFile, settings },
      local: local.source,
    });
    return new PrWorkflowSettings({
      ...resolved.#state,
      rejected: [...resolved.rejected, ...local.rejected],
    });
  }

  public static of({ committed, local }: PrWorkflowSettingsOptions): PrWorkflowSettings {
    const base = parsePrWorkflowSettings(committed);
    const over = local === null ? null : parsePrWorkflowSettings(local);
    return new PrWorkflowSettings({
      feedbackPolicies: PrWorkflowSettings.#feedbackPoliciesOf(
        origin =>
          over?.feedback.get(origin) ??
          base.feedback.get(origin) ??
          DefaultFeedbackPolicies[origin],
      ),
      rejected: [...base.rejected, ...(over?.rejected ?? [])],
      singlePolicies: PrWorkflowSettings.#singlePoliciesOf(
        trigger =>
          over?.single.get(trigger) ??
          base.single.get(trigger) ??
          DefaultAfterPushPolicies[trigger],
      ),
      stackedPolicies: PrWorkflowSettings.#stackedPoliciesOf(
        setting =>
          over?.stacked.get(setting) ??
          base.stacked.get(setting) ??
          DefaultStackedPolicies[setting],
      ),
    });
  }

  public static off(): PrWorkflowSettings {
    return new PrWorkflowSettings({
      feedbackPolicies: PrWorkflowSettings.#feedbackPoliciesOf(() => AfterPushPolicy.Never),
      rejected: [],
      singlePolicies: PrWorkflowSettings.#singlePoliciesOf(() => AfterPushPolicy.Never),
      stackedPolicies: PrWorkflowSettings.#stackedPoliciesOf(() => AfterPushPolicy.Never),
    });
  }

  public feedbackPolicyOf(origin: FeedbackOrigin): AfterPushPolicy {
    return this.#state.feedbackPolicies[origin];
  }

  public policyOf(trigger: SingleAfterPushTrigger): AfterPushPolicy {
    return this.#state.singlePolicies[trigger];
  }

  public stackedPolicyOf(setting: StackedAfterPushSetting): AfterPushPolicy {
    return this.#state.stackedPolicies[setting];
  }
}
