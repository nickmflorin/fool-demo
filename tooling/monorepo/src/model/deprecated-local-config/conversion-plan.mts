import type {
  ConversionPlanState,
  DroppedSetting,
  PlannedDelete,
  PlannedWrite,
  RewrittenLocalConfig,
} from './types.mts';

import { Lazy } from '../base/index.mts';

import { DroppedCommentsLine, DroppedSettingReasonTexts } from './constants.mts';

/**
 * Owns what one conversion of the deprecated local settings writes, deletes and drops, and the text
 * that reports it.
 */
export class ConversionPlan {
  readonly #state: ConversionPlanState;
  static readonly #droppedLineOf = ({ keyPath, reason, source, value }: DroppedSetting): string =>
    `- dropped ${keyPath} = ${JSON.stringify(value)} from ${source}: ` +
    `${DroppedSettingReasonTexts[reason]}`;
  readonly #dryRunText = new Lazy(() =>
    [
      'The conversion would:',
      ...this.#state.writes.map(({ path, text }) => `- write ${path}:\n${text}`),
      ...this.#state.deletes.map(({ path }) => `- delete ${path}`),
      ...this.#state.dropped.map(ConversionPlan.#droppedLineOf),
      DroppedCommentsLine,
    ].join('\n'),
  );
  readonly #reportText = new Lazy(() =>
    [
      [
        'Converted the deprecated local settings:',
        ...this.#state.writes.map(({ path }) => `- wrote ${path}`),
        ...this.#state.deletes.map(({ path }) => `- deleted ${path}`),
        ...this.#state.dropped.map(ConversionPlan.#droppedLineOf),
        DroppedCommentsLine,
      ].join('\n'),
      ...this.rewritten.map(({ original, path }) => `Original text of ${path}:\n${original}`),
    ].join('\n\n'),
  );
  readonly #rewritten = new Lazy(() => ConversionPlan.rewrittenOf(this.#state));

  private constructor(state: ConversionPlanState) {
    this.#state = state;
  }

  public get deletes(): readonly PlannedDelete[] {
    return this.#state.deletes;
  }

  public get dropped(): readonly DroppedSetting[] {
    return this.#state.dropped;
  }

  /**
   * The plan as a dry run prints it, which changes nothing.
   */
  public get dryRunText(): string {
    return this.#dryRunText.value;
  }

  /**
   * The report of a conversion that ran, with the original text of every file it changed.
   */
  public get reportText(): string {
    return this.#reportText.value;
  }

  /**
   * The files the conversion rewrites or deletes that held text before it, with that text.
   */
  public get rewritten(): readonly RewrittenLocalConfig[] {
    return this.#rewritten.value;
  }

  public get writes(): readonly PlannedWrite[] {
    return this.#state.writes;
  }

  public static of(state: ConversionPlanState): ConversionPlan {
    return new ConversionPlan(state);
  }

  /**
   * Lists the files among planned writes and deletes that held text before the conversion, with
   * that text.
   */
  public static rewrittenOf({
    deletes,
    writes,
  }: Pick<ConversionPlanState, 'deletes' | 'writes'>): readonly RewrittenLocalConfig[] {
    return [
      ...writes.flatMap(({ original, path }) => (original === null ? [] : [{ original, path }])),
      ...deletes,
    ];
  }
}
