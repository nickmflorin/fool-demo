import type { HookAnswerOptions, HookAnswerSource, HookPermission } from './types.mts';
import type { HookOutcome } from '../../../../lib/src/claude-hooks.mts';
import type { HookPermissionDecision } from '../../config/hook-dispatch.mts';

import { field, hookAnswerObjectOf, stringField } from '../../../../lib/src/claude-hooks.mts';
import { HookPermissionRanks, HookRefusedStatus } from '../../config/hook-dispatch.mts';
import { Model } from '../base/model.mts';

const isHookPermissionDecision = (value: unknown): value is HookPermissionDecision =>
  typeof value === 'string' && Object.hasOwn(HookPermissionRanks, value);

/**
 * Resolves one hook's answer into the parts that several hooks' answers to one event merge on.
 */
export class HookAnswer extends Model<HookAnswerSource> {
  private constructor(source: HookAnswerSource) {
    super(source);
  }

  public get additionalContext(): null | string {
    return stringField(this.specificOutput, 'additionalContext') ?? null;
  }

  /**
   * The reason the answer blocks the turn with, empty where it gives none, and null where the
   * answer does not block.
   */
  public get blockReason(): null | string {
    return field(this.raw.output, 'decision') === 'block'
      ? (stringField(this.raw.output, 'reason') ?? '')
      : null;
  }

  /**
   * The event the answer's `hookSpecificOutput` names, or null for an answer about the turn.
   */
  public get event(): null | string {
    return stringField(this.specificOutput, 'hookEventName') ?? null;
  }

  /**
   * The status the hook exited with, or null where it exited 0.
   */
  public get failureStatus(): null | number {
    return this.raw.status === 0 ? null : this.raw.status;
  }

  /**
   * Whether the hook wrote a JSON answer.
   */
  public get hasAnswer(): boolean {
    return this.raw.output !== null;
  }

  public get isRefused(): boolean {
    return this.raw.status === HookRefusedStatus;
  }

  /**
   * The permission decision a `PreToolUse` answer gives, with its reason, or null where the answer
   * gives none.
   */
  public get permission(): HookPermission | null {
    const decision = field(this.specificOutput, 'permissionDecision');
    if (!isHookPermissionDecision(decision)) {
      return null;
    }
    const reason = stringField(this.specificOutput, 'permissionDecisionReason');
    return { decision, reasons: reason === undefined ? [] : [reason] };
  }

  public get status(): number {
    return this.raw.status;
  }

  /**
   * The text the hook wrote to stdout that is not JSON, empty where it wrote JSON or nothing.
   */
  public get strayOutput(): string {
    return this.raw.strayOutput;
  }

  public get systemMessage(): null | string {
    return stringField(this.raw.output, 'systemMessage') ?? null;
  }

  // <--- DEMO ONLY ---> autopilot: the tool input an allowing hook answer replaces
  /**
   * The tool input a `PreToolUse` answer replaces the call's own with, or null where it replaces
   * nothing.
   */
  public get updatedInput(): null | Readonly<Record<string, unknown>> {
    const input = field(this.specificOutput, 'updatedInput');
    return typeof input === 'object' && input !== null && !Array.isArray(input)
      ? (input as Readonly<Record<string, unknown>>)
      : null;
  }

  private get specificOutput(): unknown {
    return field(this.raw.output, 'hookSpecificOutput');
  }

  /**
   * Reads a hook's answer from the text it wrote to stdout and the status it exited with.
   */
  public static fromOutput(text: string, { status }: HookAnswerOptions): HookAnswer {
    if (text.trim() === '') {
      return new HookAnswer({ output: null, status, strayOutput: '' });
    }
    try {
      return new HookAnswer({ output: JSON.parse(text), status, strayOutput: '' });
    } catch {
      return new HookAnswer({ output: null, status, strayOutput: text });
    }
  }

  /**
   * Builds a hook's answer from the outcome its run in this process returned and its exit status.
   */
  public static of(outcome: HookOutcome, { status }: HookAnswerOptions): HookAnswer {
    return new HookAnswer({
      output: outcome === null ? null : hookAnswerObjectOf(outcome),
      status,
      strayOutput: '',
    });
  }
}
