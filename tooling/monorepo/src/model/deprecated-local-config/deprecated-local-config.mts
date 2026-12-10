import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { messageOf } from '@larder/node-lib/errors';
import type { Result } from '@tooling/lib/errors';

import type {
  ConversionPlanState,
  DeprecatedFormFinding,
  DeprecatedLocalConfigFinding,
  DeprecatedLocalConfigReadOptions,
  DeprecatedLocalConfigState,
  DeprecatedWorkflows,
  LoadedSettingsFile,
  LocalSettingsReading,
  PlannedDelete,
  SettingsAddition,
  SettingsMerge,
  UnloadableLocalConfigFinding,
} from './types.mts';

import {
  LocalPrWorkflowConfigEnvironmentVariable,
  LocalPrWorkflowConfigFile,
} from '../../config/pr-workflow.mts';
import { Lazy } from '../base/index.mts';
import { LocalConfigFile } from '../checks/constants.mts';
import { importSettingsFile } from '../checks/index.mts';

import {
  AfterPushKey,
  ChecksLocalConfigEnvironmentVariable,
  ConversionRefusal,
  ConvertCommand,
  DeprecatedLocalConfigFindingKind,
  DeprecatedReviewConfigFile,
  DryRunFlag,
  EmptyConversionPlanState,
  GeneratedChecksHeader,
  GeneratedPrWorkflowHeader,
  LocalConfigOperation,
  LocalSettingsReadingState,
  NotAnObjectReason,
  ReviewKey,
  VerificationKey,
  WorkflowsKey,
} from './constants.mts';
import { ConversionPlan } from './conversion-plan.mts';
import { DeprecatedWorkflowsBlock } from './deprecated-workflows-block.mts';
import { ConversionRefusedError, LocalConfigWriteError } from './errors.mts';
import { LocalSettingsTree } from './local-settings-tree.mts';
import { isPlainSettings } from './plain-settings.mts';

type PlanPart = Result<ConversionPlanState, ConversionRefusedError>;

/**
 * Owns the main checkout's local settings files that are in a deprecated form, which the checks and
 * hooks ignore, and their conversion to the current form.
 *
 * The mechanism is temporary: it serves developers whose machines still hold the old files, and it
 * is to be deleted once they have converted.
 */
export class DeprecatedLocalConfig {
  readonly #state: DeprecatedLocalConfigState;
  readonly #findings = new Lazy((): readonly DeprecatedLocalConfigFinding[] => {
    const deprecated = [
      ...DeprecatedLocalConfig.#reviewFindingsOf(this.#state),
      ...DeprecatedLocalConfig.#checksFindingsOf(this.#state),
    ];
    return deprecated.length === 0
      ? []
      : [...deprecated, ...DeprecatedLocalConfig.#prWorkflowFindingsOf(this.#state.prWorkflow)];
  });
  readonly #notice = new Lazy((): null | string =>
    this.isClear
      ? null
      : [
          'The main checkout holds local settings in a deprecated form, which the checks and ' +
            'hooks ignore:',
          ...this.findings.map(DeprecatedLocalConfig.#findingLineOf),
          'Tell the developer, and ask them in an AskUserQuestion dialog whose question opens ' +
            'with `[must answer]` whether to convert these settings.',
          `On a yes, run \`${ConvertCommand}\`. To print the plan first, run ` +
            `\`${ConvertCommand} ${DryRunFlag}\`.`,
          'The conversion rewrites the settings in the new form, deletes ' +
            `${DeprecatedReviewConfigFile} where it exists, drops every comment in the old ` +
            "files, and prints each original file's text.",
          'On a no, change nothing: this notice returns at the next session.',
        ].join('\n'),
  );
  readonly #plan = new Lazy(() => DeprecatedLocalConfig.#planOf(this.#state, this.findings));

  private constructor(state: DeprecatedLocalConfigState) {
    this.#state = state;
  }

  /**
   * The local settings files in a deprecated form, with any local settings file that could not be
   * loaded, or none where no file is in a deprecated form.
   */
  public get findings(): readonly DeprecatedLocalConfigFinding[] {
    return this.#findings.value;
  }

  public get isClear(): boolean {
    return this.findings.length === 0;
  }

  /**
   * The context that has a session ask the developer whether to convert the deprecated settings, or
   * null where nothing needs converting.
   */
  public get notice(): null | string {
    return this.#notice.value;
  }

  /**
   * The conversion the deprecated settings call for, or the refusal where a file could not be
   * loaded or a value cannot be written as a literal.
   */
  public get plan(): Result<ConversionPlan, ConversionRefusedError> {
    return this.#plan.value;
  }

  static #afterPushAdditionsOf(workflows: DeprecatedWorkflows | null): readonly SettingsAddition[] {
    if (workflows === null) {
      return [];
    }
    return Object.keys(workflows.settings.afterPush).length === 0
      ? []
      : [
          {
            additions: { [AfterPushKey]: workflows.settings.afterPush },
            source: workflows.reading.path,
          },
        ];
  }

  static #apply(plan: ConversionPlan): Result<ConversionPlan, LocalConfigWriteError> {
    for (const [index, { path, text }] of plan.writes.entries()) {
      try {
        writeFileSync(path, text);
      } catch (cause) {
        return {
          error: new LocalConfigWriteError({
            cause,
            operation: LocalConfigOperation.Write,
            path,
            rewritten: ConversionPlan.rewrittenOf({
              deletes: [],
              writes: plan.writes.slice(0, index),
            }),
          }),
        };
      }
    }
    for (const [index, { path }] of plan.deletes.entries()) {
      try {
        rmSync(path);
      } catch (cause) {
        return {
          error: new LocalConfigWriteError({
            cause,
            operation: LocalConfigOperation.Delete,
            path,
            rewritten: ConversionPlan.rewrittenOf({
              deletes: plan.deletes.slice(0, index),
              writes: plan.writes,
            }),
          }),
        };
      }
    }
    return { data: plan };
  }

  static #checksFindingsOf({
    checks,
    prWorkflow,
  }: DeprecatedLocalConfigState): readonly DeprecatedFormFinding[] {
    switch (checks.state) {
      case LocalSettingsReadingState.Absent:
      case LocalSettingsReadingState.Unloadable:
        return [];
      case LocalSettingsReadingState.Loaded:
        return Object.hasOwn(checks.settings, WorkflowsKey)
          ? [
              {
                destinations: [
                  { file: checks.path, key: VerificationKey },
                  { file: prWorkflow.path, key: AfterPushKey },
                ],
                kind: DeprecatedLocalConfigFindingKind.ChecksWorkflows,
                path: checks.path,
              },
            ]
          : [];
    }
  }

  static #checksPartOf({ reading, settings }: DeprecatedWorkflows): PlanPart {
    const remaining = Object.fromEntries(
      Object.entries(reading.settings).filter(([key]) => key !== WorkflowsKey),
    );
    const merge: SettingsMerge =
      Object.keys(settings.verification).length === 0
        ? { dropped: [], merged: remaining }
        : LocalSettingsTree.of(remaining).withAbsent(
            { [VerificationKey]: settings.verification },
            { keyPath: '', source: reading.path },
          );
    if (Object.keys(merge.merged).length === 0) {
      return {
        data: {
          deletes: [{ original: reading.text, path: reading.path }],
          dropped: merge.dropped,
          writes: [],
        },
      };
    }
    const { data, error } = LocalSettingsTree.of(merge.merged).printedFile({
      header: GeneratedChecksHeader,
      path: reading.path,
    });
    if (error !== undefined) {
      return { error };
    }
    return {
      data: {
        deletes: [],
        dropped: merge.dropped,
        writes: [{ original: reading.text, path: reading.path, text: data }],
      },
    };
  }

  static #destinationsTextOf({ destinations }: DeprecatedFormFinding): string {
    return destinations.map(({ file, key }) => `under \`${key}\` in ${file}`).join(' and ');
  }

  static #findingLineOf(finding: DeprecatedLocalConfigFinding): string {
    switch (finding.kind) {
      case DeprecatedLocalConfigFindingKind.ChecksWorkflows:
        return (
          `- ${finding.path}: its \`${WorkflowsKey}\` key is deprecated; its settings belong ` +
          `${DeprecatedLocalConfig.#destinationsTextOf(finding)}.`
        );
      case DeprecatedLocalConfigFindingKind.ReviewFile:
        return (
          `- ${finding.path}: the whole file is deprecated; its settings belong ` +
          `${DeprecatedLocalConfig.#destinationsTextOf(finding)}.`
        );
      case DeprecatedLocalConfigFindingKind.Unloadable:
        return (
          `- ${finding.path}: it could not be loaded (${finding.reason}), so the conversion ` +
          'refuses to run until it loads.'
        );
    }
  }

  static #loadedReadingOf(
    path: string,
    { settings, text }: LoadedSettingsFile,
  ): LocalSettingsReading {
    return isPlainSettings(settings)
      ? { path, settings, state: LocalSettingsReadingState.Loaded, text }
      : { path, reason: NotAnObjectReason, state: LocalSettingsReadingState.Unloadable };
  }

  static #planOf(
    state: DeprecatedLocalConfigState,
    findings: readonly DeprecatedLocalConfigFinding[],
  ): Result<ConversionPlan, ConversionRefusedError> {
    const refusal = findings.find(
      (finding): finding is UnloadableLocalConfigFinding =>
        finding.kind === DeprecatedLocalConfigFindingKind.Unloadable,
    );
    if (refusal !== undefined) {
      return {
        error: new ConversionRefusedError({
          code: ConversionRefusal.Unloadable,
          path: refusal.path,
          reason: refusal.reason,
        }),
      };
    }
    const workflows = DeprecatedLocalConfig.#workflowsOf(state.checks);
    const prWorkflowPart = DeprecatedLocalConfig.#prWorkflowPartOf(state, workflows);
    if (prWorkflowPart.error !== undefined) {
      return prWorkflowPart;
    }
    const checksPart: PlanPart =
      workflows === null
        ? { data: EmptyConversionPlanState }
        : DeprecatedLocalConfig.#checksPartOf(workflows);
    if (checksPart.error !== undefined) {
      return checksPart;
    }
    return {
      data: ConversionPlan.of({
        deletes: [
          ...checksPart.data.deletes,
          ...DeprecatedLocalConfig.#reviewDeletesOf(state.review),
        ],
        dropped: [
          ...prWorkflowPart.data.dropped,
          ...(workflows?.settings.dropped ?? []),
          ...checksPart.data.dropped,
        ],
        writes: [...prWorkflowPart.data.writes, ...checksPart.data.writes],
      }),
    };
  }

  static #prWorkflowFindingsOf(
    prWorkflow: LocalSettingsReading,
  ): readonly UnloadableLocalConfigFinding[] {
    switch (prWorkflow.state) {
      case LocalSettingsReadingState.Absent:
      case LocalSettingsReadingState.Loaded:
        return [];
      case LocalSettingsReadingState.Unloadable:
        return [
          {
            kind: DeprecatedLocalConfigFindingKind.Unloadable,
            path: prWorkflow.path,
            reason: prWorkflow.reason,
          },
        ];
    }
  }

  static #prWorkflowPartOf(
    { prWorkflow, review }: DeprecatedLocalConfigState,
    workflows: DeprecatedWorkflows | null,
  ): PlanPart {
    const additions = [
      ...DeprecatedLocalConfig.#reviewAdditionsOf(review),
      ...DeprecatedLocalConfig.#afterPushAdditionsOf(workflows),
    ];
    if (additions.length === 0) {
      return { data: EmptyConversionPlanState };
    }
    const merge = additions.reduce<SettingsMerge>(
      (outcome, { additions: next, source }) => {
        const step = LocalSettingsTree.of(outcome.merged).withAbsent(next, { keyPath: '', source });
        return { dropped: [...outcome.dropped, ...step.dropped], merged: step.merged };
      },
      { dropped: [], merged: prWorkflow.settings ?? {} },
    );
    const { data, error } = LocalSettingsTree.of(merge.merged).printedFile({
      header: GeneratedPrWorkflowHeader,
      path: prWorkflow.path,
    });
    if (error !== undefined) {
      return { error };
    }
    return {
      data: {
        deletes: [],
        dropped: merge.dropped,
        writes: [{ original: prWorkflow.text ?? null, path: prWorkflow.path, text: data }],
      },
    };
  }

  static async #readingOf(path: string): Promise<LocalSettingsReading> {
    if (!existsSync(path)) {
      return { path, state: LocalSettingsReadingState.Absent };
    }
    try {
      return DeprecatedLocalConfig.#loadedReadingOf(path, {
        settings: await importSettingsFile(path),
        text: readFileSync(path, 'utf8'),
      });
    } catch (error) {
      return { path, reason: messageOf(error), state: LocalSettingsReadingState.Unloadable };
    }
  }

  static #reviewAdditionsOf(review: LocalSettingsReading): readonly SettingsAddition[] {
    switch (review.state) {
      case LocalSettingsReadingState.Absent:
      case LocalSettingsReadingState.Unloadable:
        return [];
      case LocalSettingsReadingState.Loaded:
        return [{ additions: { [ReviewKey]: review.settings }, source: review.path }];
    }
  }

  static #reviewDeletesOf(review: LocalSettingsReading): readonly PlannedDelete[] {
    switch (review.state) {
      case LocalSettingsReadingState.Absent:
      case LocalSettingsReadingState.Unloadable:
        return [];
      case LocalSettingsReadingState.Loaded:
        return [{ original: review.text, path: review.path }];
    }
  }

  static #reviewFindingsOf({
    prWorkflow,
    review,
  }: DeprecatedLocalConfigState): readonly DeprecatedLocalConfigFinding[] {
    switch (review.state) {
      case LocalSettingsReadingState.Absent:
        return [];
      case LocalSettingsReadingState.Loaded:
        return [
          {
            destinations: [{ file: prWorkflow.path, key: ReviewKey }],
            kind: DeprecatedLocalConfigFindingKind.ReviewFile,
            path: review.path,
          },
        ];
      case LocalSettingsReadingState.Unloadable:
        return [
          {
            kind: DeprecatedLocalConfigFindingKind.Unloadable,
            path: review.path,
            reason: review.reason,
          },
        ];
    }
  }

  static #workflowsOf(checks: LocalSettingsReading): DeprecatedWorkflows | null {
    switch (checks.state) {
      case LocalSettingsReadingState.Absent:
      case LocalSettingsReadingState.Unloadable:
        return null;
      case LocalSettingsReadingState.Loaded:
        return Object.hasOwn(checks.settings, WorkflowsKey)
          ? {
              reading: checks,
              settings: DeprecatedWorkflowsBlock.of(checks.settings[WorkflowsKey], checks.path),
            }
          : null;
    }
  }

  public static of(state: DeprecatedLocalConfigState): DeprecatedLocalConfig {
    return new DeprecatedLocalConfig(state);
  }

  /**
   * Reads the main checkout's local settings files, where the environment can point the checks and
   * pull request workflow files elsewhere.
   */
  public static async read({
    env,
    mainCheckoutRoot,
  }: DeprecatedLocalConfigReadOptions): Promise<DeprecatedLocalConfig> {
    const [checks, prWorkflow, review] = await Promise.all([
      DeprecatedLocalConfig.#readingOf(
        env[ChecksLocalConfigEnvironmentVariable] ?? join(mainCheckoutRoot, LocalConfigFile),
      ),
      DeprecatedLocalConfig.#readingOf(
        env[LocalPrWorkflowConfigEnvironmentVariable] ??
          join(mainCheckoutRoot, LocalPrWorkflowConfigFile),
      ),
      DeprecatedLocalConfig.#readingOf(join(mainCheckoutRoot, DeprecatedReviewConfigFile)),
    ]);
    return new DeprecatedLocalConfig({ checks, prWorkflow, review });
  }

  /**
   * Converts the deprecated settings to the current form by writing and deleting the planned files,
   * dropping every comment in the old files, and stops at the first change that fails.
   */
  public convert(): Result<ConversionPlan, ConversionRefusedError | LocalConfigWriteError> {
    const { data, error } = this.plan;
    if (error !== undefined) {
      return { error };
    }
    return DeprecatedLocalConfig.#apply(data);
  }
}
