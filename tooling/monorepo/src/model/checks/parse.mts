import type {
  CheckCondition,
  CheckPosture,
  CheckTool,
  CheckTrigger,
  CommandCheck,
  ConditionTrigger,
  FanOutPolicy,
  LocalVerificationAction,
  LocalVerificationPolicy,
  RepositoryValidator,
  SelectionPolicy,
} from '../../config/checks.mts';

import {
  AdmittedPostures,
  AdmittedSelections,
  AdmittedTriggers,
  CheckConditions,
  CheckTools,
  CheckTriggers,
  CommandChecks,
  ConditionTriggers,
  FanOutPolicies,
  LocalVerificationActions,
  LocalVerificationPolicies,
  RepositoryValidators,
} from '../../config/checks.mts';

import { RetiredWorkflowSettings, UnplacedRetiredSetting } from './constants.mts';

/**
 * Defines a setting a file carries that the schedule does not admit.
 */
export interface RejectedSetting {
  /**
   * The settings file, as the loader resolved it.
   */
  readonly file: string;
  /**
   * The setting's place in the file, such as `checks.prettier.on.at-commit`.
   */
  readonly key: string;
  /**
   * The reason the setting was rejected and what runs in its place, as a clause completing the key.
   */
  readonly reason: string;
}

/**
 * Defines a setting a file carries under a key the schedule no longer reads, with the place it now
 * goes.
 *
 * A machine's own settings file is gitignored, so no change to the repository rewrites one that
 * still carries a retired key, and the setting stays on disk until its owner moves it.
 */
export interface RetiredSetting {
  /**
   * The settings file, as the loader resolved it.
   */
  readonly file: string;
  /**
   * The setting's place in the file, such as `workflows.ciWatch`.
   */
  readonly key: string;
  /**
   * The path and file the setting now belongs under, or the instruction to delete it where it has
   * no place.
   */
  readonly movesTo: string;
}

/**
 * Defines one settings file handed to {@link CheckSettings.of}.
 */
export interface SettingsSource {
  readonly file: string;
  /**
   * The file's default export, before anything has checked it.
   */
  readonly settings: unknown;
}

export const admitsAt = (tool: CheckTool, trigger: CheckTrigger): boolean =>
  AdmittedTriggers[tool].some(admitted => admitted === trigger);

/**
 * Narrows a value read from a settings file to an object of keys, as opposed to an array, a
 * primitive or nothing.
 */
export const isSettingsRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isCheckTool = (value: string): value is CheckTool => CheckTools.includes(value as CheckTool);

const isCheckTrigger = (value: string): value is CheckTrigger =>
  CheckTriggers.includes(value as CheckTrigger);

const isCommandCheck = (value: string): value is CommandCheck =>
  CommandChecks.includes(value as CommandCheck);

export const isRepositoryValidator = (value: string): value is RepositoryValidator =>
  RepositoryValidators.includes(value as RepositoryValidator);

/**
 * Defines the top-level keys of the trigger-first shape the settings files took before each check
 * had an entry of its own.
 *
 * A machine's own file is gitignored and nothing rewrites it, so one in the old shape stays on disk
 * until its owner edits it, and the rejection names where each setting now goes.
 */
const TriggerFirstKeys = [...CheckTriggers, 'green', 'selection'] as const;

type TriggerFirstKey = (typeof TriggerFirstKeys)[number];

const isTriggerFirstKey = (key: string): key is TriggerFirstKey =>
  TriggerFirstKeys.includes(key as TriggerFirstKey);

interface SettingsSink {
  /**
   * The postures set for whole checks, keyed by trigger and check.
   */
  readonly cells: Map<string, CheckPosture>;
  /**
   * The conditions set for whole checks, keyed by trigger and check.
   */
  readonly conditions: Map<string, CheckCondition>;
  fanOut: FanOutPolicy | undefined;
  readonly localVerification: Map<LocalVerificationAction, LocalVerificationPolicy>;
  /**
   * The postures set for single repository validators, keyed by trigger and validator.
   */
  readonly memberCells: Map<string, CheckPosture>;
  readonly policies: Map<CommandCheck, SelectionPolicy>;
  readonly rejected: RejectedSetting[];
  readonly retired: RetiredSetting[];
}

interface ParsedSettings extends Readonly<SettingsSink> {
  readonly trustLedger: boolean | undefined;
}

interface ParseOptions {
  readonly file: string;
  readonly sink: SettingsSink;
  readonly value: unknown;
}

interface ParseCheckOptions extends ParseOptions {
  readonly tool: CheckTool;
}

interface ParseOnOptions extends ParseCheckOptions {
  /**
   * The cells the postures are recorded in: the checks' or the members'.
   */
  readonly cells: Map<string, CheckPosture>;
  /**
   * The conditions a cell set with one records, or null for an entry whose cells take a posture
   * alone.
   */
  readonly conditions: Map<string, CheckCondition> | null;
  /**
   * The place the `on` sits in the file, such as `checks.prettier.on`.
   */
  readonly key: string;
  /**
   * The name each posture is recorded under beside its trigger: the check's own, or a repository
   * validator's.
   */
  readonly name: string;
}

interface ParseMemberOptions extends ParseOptions {
  readonly key: string;
  readonly validator: RepositoryValidator;
}

export const cellKey = (trigger: CheckTrigger, name: string): string => `${trigger}.${name}`;

const isConditionTrigger = (value: CheckTrigger): value is ConditionTrigger =>
  ConditionTriggers.includes(value as ConditionTrigger);

type CellReading =
  | {
      readonly condition: CheckCondition | undefined;
      readonly kind: 'cell';
      readonly posture: CheckPosture;
    }
  | { readonly kind: 'rejected'; readonly reason: string };

interface ReadCellOptions {
  /**
   * Whether the cell admits a condition, which only a check's own cell at a condition trigger does.
   */
  readonly conditioned: boolean;
  readonly tool: CheckTool;
  readonly value: unknown;
}

const rejectedCell = (reason: string): CellReading => ({
  kind: 'rejected',
  reason: `${reason}, so the cell keeps its other value`,
});

const foreignPosture = (tool: CheckTool, posture: unknown): string =>
  `${JSON.stringify(posture)}, which is not a posture ${tool} admits ` +
  `(${AdmittedPostures[tool].join(', ')})`;

const readCell = ({ conditioned, tool, value }: ReadCellOptions): CellReading => {
  if (!isSettingsRecord(value)) {
    const posture = AdmittedPostures[tool].find(candidate => candidate === value);
    return posture === undefined
      ? rejectedCell(`is ${foreignPosture(tool, value)}`)
      : { condition: undefined, kind: 'cell', posture };
  }
  if (!conditioned) {
    return rejectedCell(
      `is an object, which only a check's own cell at ${ConditionTriggers.join(', ')} takes`,
    );
  }
  const extra = Object.keys(value).filter(field => field !== 'posture' && field !== 'when');
  if (extra.length > 0) {
    return rejectedCell(`carries ${extra.join(', ')}, which a cell does not take`);
  }
  const posture = AdmittedPostures[tool].find(candidate => candidate === value.posture);
  if (posture === undefined) {
    return rejectedCell(`has the posture ${foreignPosture(tool, value.posture)}`);
  }
  const condition = CheckConditions.find(candidate => candidate === value.when);
  if (condition === undefined) {
    return rejectedCell(
      `has the condition ${JSON.stringify(value.when)}, which is not a condition ` +
        `(${CheckConditions.join(', ')})`,
    );
  }
  return { condition, kind: 'cell', posture };
};

const parseOn = ({
  cells,
  conditions,
  file,
  key,
  name,
  sink,
  tool,
  value,
}: ParseOnOptions): void => {
  if (!isSettingsRecord(value)) {
    sink.rejected.push({ file, key, reason: 'is not an object of postures, so it is ignored' });
    return;
  }
  for (const [trigger, setting] of Object.entries(value)) {
    const cell = `${key}.${trigger}`;
    if (!isCheckTrigger(trigger) || !admitsAt(tool, trigger)) {
      sink.rejected.push({
        file,
        key: cell,
        reason:
          `names no trigger ${tool} admits (${AdmittedTriggers[tool].join(', ')}), so it is ` +
          'ignored',
      });
      continue;
    }
    const reading = readCell({
      conditioned: conditions !== null && isConditionTrigger(trigger),
      tool,
      value: setting,
    });
    if (reading.kind === 'rejected') {
      sink.rejected.push({ file, key: cell, reason: reading.reason });
      continue;
    }
    cells.set(cellKey(trigger, name), reading.posture);
    if (reading.condition !== undefined) {
      conditions?.set(cellKey(trigger, name), reading.condition);
    }
  }
};

const parseScope = ({ file, sink, tool, value }: ParseCheckOptions): void => {
  const key = `checks.${tool}.scope`;
  const scopes: readonly SelectionPolicy[] = isCommandCheck(tool) ? AdmittedSelections[tool] : [];
  if (!isCommandCheck(tool) || scopes.length < 2) {
    sink.rejected.push({
      file,
      key,
      reason: `is not a setting ${tool} takes, since it admits one scope or none, so it is ignored`,
    });
    return;
  }
  const admitted = scopes.find(candidate => candidate === value);
  if (admitted === undefined) {
    sink.rejected.push({
      file,
      key,
      reason:
        `is ${JSON.stringify(value)}, which is not a scope ${tool} admits ` +
        `(${scopes.join(', ')}), so the check keeps its other scope`,
    });
    return;
  }
  sink.policies.set(tool, admitted);
};

const parseMember = ({ file, key, sink, validator, value }: ParseMemberOptions): void => {
  if (!isSettingsRecord(value)) {
    sink.rejected.push({ file, key, reason: 'is not an object, so it is ignored' });
    return;
  }
  for (const [field, setting] of Object.entries(value)) {
    if (field === 'on') {
      parseOn({
        cells: sink.memberCells,
        conditions: null,
        file,
        key: `${key}.on`,
        name: validator,
        sink,
        tool: 'validators',
        value: setting,
      });
    } else {
      sink.rejected.push({
        file,
        key: `${key}.${field}`,
        reason: 'is not a setting a validator takes, so it is ignored',
      });
    }
  }
};

const parseMembers = ({ file, sink, value }: ParseOptions): void => {
  const key = 'checks.validators.members';
  if (!isSettingsRecord(value)) {
    sink.rejected.push({ file, key, reason: 'is not an object of validators, so it is ignored' });
    return;
  }
  for (const [validator, member] of Object.entries(value)) {
    const memberKey = `${key}.${validator}`;
    if (isRepositoryValidator(validator)) {
      parseMember({ file, key: memberKey, sink, validator, value: member });
    } else {
      sink.rejected.push({
        file,
        key: memberKey,
        reason: 'names no repository validator, so it is ignored',
      });
    }
  }
};

const parseEntry = ({ file, sink, tool, value }: ParseCheckOptions): void => {
  const key = `checks.${tool}`;
  if (!isSettingsRecord(value)) {
    sink.rejected.push({ file, key, reason: 'is not an object, so it is ignored' });
    return;
  }
  for (const [field, setting] of Object.entries(value)) {
    if (field === 'on') {
      parseOn({
        cells: sink.cells,
        conditions: sink.conditions,
        file,
        key: `${key}.on`,
        name: tool,
        sink,
        tool,
        value: setting,
      });
    } else if (field === 'scope') {
      parseScope({ file, sink, tool, value: setting });
    } else if (field === 'members' && tool === 'validators') {
      parseMembers({ file, sink, value: setting });
    } else {
      sink.rejected.push({
        file,
        key: `${key}.${field}`,
        reason: `is not a setting ${tool} takes, so it is ignored`,
      });
    }
  }
};

const parseChecks = ({ file, sink, value }: ParseOptions): void => {
  if (!isSettingsRecord(value)) {
    sink.rejected.push({
      file,
      key: 'checks',
      reason: 'is not an object of checks, so it is ignored',
    });
    return;
  }
  for (const [tool, entry] of Object.entries(value)) {
    if (isCheckTool(tool)) {
      parseEntry({ file, sink, tool, value: entry });
    } else {
      sink.rejected.push({
        file,
        key: `checks.${tool}`,
        reason: 'names no check, so it is ignored',
      });
    }
  }
};

/**
 * Defines one value read from a settings file, with the file it came from and the list a rejection
 * of it joins.
 */
export interface SettingReading {
  readonly file: string;
  readonly rejected: RejectedSetting[];
  readonly value: unknown;
}

/**
 * Defines how {@link parsePolicyRecord} reads a record that sets a policy per member.
 *
 * @template M The members the record is keyed by.
 * @template P The policies a member may take.
 */
export interface PolicyRecordOptions<M extends string, P extends string> {
  readonly key: string;
  readonly memberDescription: string;
  readonly memberNoun: string;
  readonly members: readonly M[];
  readonly policies: readonly P[];
  readonly resolved: Map<M, P>;
}

/**
 * Defines how {@link parsePolicy} reads one policy setting.
 *
 * @template P The policies the setting admits.
 */
export interface PolicyOptions<P extends string> {
  readonly key: string;
  readonly policies: readonly P[];
}

export const parsePolicyRecord = <M extends string, P extends string>(
  { file, rejected, value }: SettingReading,
  { key, memberDescription, memberNoun, members, policies, resolved }: PolicyRecordOptions<M, P>,
): void => {
  if (!isSettingsRecord(value)) {
    rejected.push({
      file,
      key,
      reason: `is not an object of ${memberNoun}s, so it is ignored`,
    });
    return;
  }
  Object.entries(value).forEach(([name, setting]) => {
    const memberKey = `${key}.${name}`;
    const member = members.find(candidate => candidate === name);
    if (member === undefined) {
      rejected.push({
        file,
        key: memberKey,
        reason: `names no ${memberDescription} (${members.join(', ')}), so it is ignored`,
      });
      return;
    }
    const policy = policies.find(candidate => candidate === setting);
    if (policy === undefined) {
      rejected.push({
        file,
        key: memberKey,
        reason:
          `is ${JSON.stringify(setting)}, which is not a policy (${policies.join(', ')}), so ` +
          `the ${memberNoun} keeps its other policy`,
      });
      return;
    }
    resolved.set(member, policy);
  });
};

/**
 * Parses one policy setting, recording a value that is not an admitted policy as rejected.
 *
 * @returns {P | undefined} The policy, or undefined where the value is not one.
 */
export const parsePolicy = <P extends string>(
  { file, rejected, value }: SettingReading,
  { key, policies }: PolicyOptions<P>,
): P | undefined => {
  const policy = policies.find(candidate => candidate === value);
  if (policy === undefined) {
    rejected.push({
      file,
      key,
      reason:
        `is ${JSON.stringify(value)}, which is not a policy (${policies.join(', ')}), ` +
        'so the setting keeps its other value',
    });
  }
  return policy;
};

const parseVerification = ({ file, sink, value }: ParseOptions): void => {
  const key = 'verification';
  if (!isSettingsRecord(value)) {
    sink.rejected.push({
      file,
      key,
      reason: 'is not an object of verification settings, so it is ignored',
    });
    return;
  }
  Object.entries(value).forEach(([name, setting]) => {
    const reading = { file, rejected: sink.rejected, value: setting };
    if (name === 'localVerification') {
      parsePolicyRecord(reading, {
        key: `${key}.${name}`,
        memberDescription: 'action local verification admits',
        memberNoun: 'action',
        members: LocalVerificationActions,
        policies: LocalVerificationPolicies,
        resolved: sink.localVerification,
      });
    } else if (name === 'fanOut') {
      sink.fanOut =
        parsePolicy(reading, { key: `${key}.${name}`, policies: FanOutPolicies }) ?? sink.fanOut;
    } else {
      sink.rejected.push({
        file,
        key: `${key}.${name}`,
        reason: 'names no verification setting, so it is ignored',
      });
    }
  });
};

const parseRetiredWorkflows = ({ file, sink, value }: ParseOptions): void => {
  if (!isSettingsRecord(value)) {
    sink.retired.push({ file, key: 'workflows', movesTo: UnplacedRetiredSetting });
    return;
  }
  Object.keys(value).forEach(name => {
    sink.retired.push({
      file,
      key: `workflows.${name}`,
      movesTo:
        Object.entries(RetiredWorkflowSettings).find(([known]) => known === name)?.[1] ??
        UnplacedRetiredSetting,
    });
  });
};

export const parseSettings = ({ file, settings }: SettingsSource): ParsedSettings => {
  const sink: SettingsSink = {
    cells: new Map(),
    conditions: new Map(),
    fanOut: undefined,
    localVerification: new Map(),
    memberCells: new Map(),
    policies: new Map(),
    rejected: [],
    retired: [],
  };
  if (!isSettingsRecord(settings)) {
    sink.rejected.push({
      file,
      key: 'default',
      reason: 'is not an object, so the file is ignored',
    });
    return { ...sink, trustLedger: undefined };
  }
  let trustLedger: boolean | undefined;
  for (const [key, value] of Object.entries(settings)) {
    if (key === 'checks') {
      parseChecks({ file, sink, value });
    } else if (key === 'trustLedger' && typeof value === 'boolean') {
      trustLedger = value;
    } else if (key === 'trustLedger') {
      sink.rejected.push({ file, key, reason: 'is not a boolean, so it keeps its other value' });
    } else if (key === 'verification') {
      parseVerification({ file, sink, value });
    } else if (key === 'workflows') {
      parseRetiredWorkflows({ file, sink, value });
    } else if (isTriggerFirstKey(key)) {
      sink.rejected.push({
        file,
        key,
        reason:
          'belongs to the trigger-first shape the file no longer takes, so it is ignored: a ' +
          'posture is set under checks.<check>.on, and a scope under checks.<check>.scope',
      });
    } else {
      sink.rejected.push({ file, key, reason: 'is not a setting, so it is ignored' });
    }
  }
  return { ...sink, trustLedger };
};
