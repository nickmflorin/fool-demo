import type { CiWatch } from './constants.mts';
import type { DroppedSetting, LocalSettings, WorkflowsSettings } from './types.mts';

import { AfterPushTrigger } from '../../config/pr-workflow.mts';
import { Lazy } from '../base/index.mts';

import {
  CiWatchPolicies,
  CiWatchValues,
  DeprecatedWorkflowsKey,
  DroppedSettingReason,
  WorkflowsKey,
} from './constants.mts';
import { isPlainSettings, keyPathOf } from './plain-settings.mts';

/**
 * Sorts the deprecated `workflows` block of a local checks file by the key of the new form each
 * setting converts to, and reports each setting the new form has no place for as dropped.
 */
export class DeprecatedWorkflowsBlock {
  readonly #source: string;
  readonly #workflows: unknown;
  readonly #sorted = new Lazy((): WorkflowsSettings => {
    const empty: WorkflowsSettings = { afterPush: {}, dropped: [], verification: {} };
    if (!isPlainSettings(this.#workflows)) {
      return {
        ...empty,
        dropped: [DeprecatedWorkflowsBlock.#unmapped(WorkflowsKey, this.#workflows, this.#source)],
      };
    }
    return Object.entries(this.#workflows).reduce<WorkflowsSettings>(
      (settings, member) =>
        member[1] === undefined
          ? settings
          : DeprecatedWorkflowsBlock.#withMember(settings, member, this.#source),
      empty,
    );
  });

  private constructor(workflows: unknown, source: string) {
    this.#workflows = workflows;
    this.#source = source;
  }

  public get afterPush(): LocalSettings {
    return this.#sorted.value.afterPush;
  }

  public get dropped(): readonly DroppedSetting[] {
    return this.#sorted.value.dropped;
  }

  public get verification(): LocalSettings {
    return this.#sorted.value.verification;
  }

  static #isCiWatch(value: unknown): value is CiWatch {
    return typeof value === 'string' && CiWatchValues.includes(value as CiWatch);
  }

  static #unmapped(keyPath: string, value: unknown, source: string): DroppedSetting {
    return { keyPath, reason: DroppedSettingReason.Unmapped, source, value };
  }

  static #withMember(
    settings: WorkflowsSettings,
    [key, value]: readonly [string, unknown],
    source: string,
  ): WorkflowsSettings {
    switch (key) {
      case DeprecatedWorkflowsKey.CiWatch:
        return DeprecatedWorkflowsBlock.#isCiWatch(value)
          ? {
              ...settings,
              afterPush: { ...settings.afterPush, [AfterPushTrigger.Ci]: CiWatchPolicies[value] },
            }
          : {
              ...settings,
              dropped: [
                ...settings.dropped,
                DeprecatedWorkflowsBlock.#unmapped(keyPathOf(WorkflowsKey, key), value, source),
              ],
            };
      case DeprecatedWorkflowsKey.FanOut:
      case DeprecatedWorkflowsKey.LocalVerification:
        return { ...settings, verification: { ...settings.verification, [key]: value } };
      case DeprecatedWorkflowsKey.Feedback:
        return {
          ...settings,
          afterPush: { ...settings.afterPush, [AfterPushTrigger.Feedback]: value },
        };
      default:
        return {
          ...settings,
          dropped: [
            ...settings.dropped,
            DeprecatedWorkflowsBlock.#unmapped(keyPathOf(WorkflowsKey, key), value, source),
          ],
        };
    }
  }

  public static of(workflows: unknown, source: string): DeprecatedWorkflowsBlock {
    return new DeprecatedWorkflowsBlock(workflows, source);
  }
}
