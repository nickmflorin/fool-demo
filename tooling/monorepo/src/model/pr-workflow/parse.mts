import type { ParsedPrWorkflowSettings } from './types.mts';
import type {
  AfterPushPolicy,
  SingleAfterPushTrigger,
  StackedAfterPushSetting,
} from '../../config/pr-workflow.mts';
import type { RejectedSetting, SettingReading, SettingsSource } from '../checks/index.mts';
import type { FeedbackOrigin } from '../github/reviews/feedback/constants.mts';

import {
  AfterPushPolicies,
  AfterPushTrigger,
  FeedbackOrigins,
  StackedAfterPushSettings,
} from '../../config/pr-workflow.mts';
import { isSettingsRecord, parsePolicy, parsePolicyRecord } from '../checks/index.mts';

import { PrWorkflowSettingKey } from './constants.mts';

interface AfterPushSink {
  readonly feedback: Map<FeedbackOrigin, AfterPushPolicy>;
  readonly rejected: RejectedSetting[];
  readonly single: Map<SingleAfterPushTrigger, AfterPushPolicy>;
  readonly stacked: Map<StackedAfterPushSetting, AfterPushPolicy>;
}

const parseAfterPush = (
  { file, rejected, value }: SettingReading,
  { feedback, single, stacked }: Pick<AfterPushSink, 'feedback' | 'single' | 'stacked'>,
): void => {
  if (!isSettingsRecord(value)) {
    rejected.push({
      file,
      key: PrWorkflowSettingKey.AfterPush,
      reason: 'is not an object of triggers, so it is ignored',
    });
    return;
  }
  Object.entries(value).forEach(([name, setting]) => {
    const reading = { file, rejected, value: setting };
    const memberKey = `${PrWorkflowSettingKey.AfterPush}.${name}`;
    switch (name) {
      case AfterPushTrigger.Ci:
      case AfterPushTrigger.Conflicts: {
        const policy = parsePolicy(reading, { key: memberKey, policies: AfterPushPolicies });
        if (policy !== undefined) {
          single.set(name, policy);
        }
        return;
      }
      case AfterPushTrigger.Feedback:
        parsePolicyRecord(reading, {
          key: memberKey,
          memberDescription: 'origin of feedback',
          memberNoun: 'origin',
          members: FeedbackOrigins,
          policies: AfterPushPolicies,
          resolved: feedback,
        });
        return;
      case AfterPushTrigger.Stacked:
        parsePolicyRecord(reading, {
          key: memberKey,
          memberDescription: 'setting of the stacked trigger',
          memberNoun: 'setting',
          members: StackedAfterPushSettings,
          policies: AfterPushPolicies,
          resolved: stacked,
        });
        return;
      default:
        rejected.push({ file, key: memberKey, reason: 'is not a setting, so it is ignored' });
    }
  });
};

/**
 * Parses the after-push policies one pull request workflow config file sets, recording each
 * setting the config does not take as rejected.
 */
export const parsePrWorkflowSettings = ({
  file,
  settings,
}: SettingsSource): ParsedPrWorkflowSettings => {
  const sink: AfterPushSink = {
    feedback: new Map(),
    rejected: [],
    single: new Map(),
    stacked: new Map(),
  };
  if (!isSettingsRecord(settings)) {
    return {
      ...sink,
      rejected: [{ file, key: 'default', reason: 'is not an object, so the file is ignored' }],
    };
  }
  Object.entries(settings).forEach(([key, value]) => {
    switch (key) {
      case PrWorkflowSettingKey.AfterPush:
        parseAfterPush({ file, rejected: sink.rejected, value }, sink);
        return;
      case PrWorkflowSettingKey.Review:
        return;
      default:
        sink.rejected.push({ file, key, reason: 'is not a setting, so it is ignored' });
    }
  });
  return sink;
};
