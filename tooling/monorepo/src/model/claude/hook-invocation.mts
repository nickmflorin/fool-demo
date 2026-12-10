import type { HookInvocationSource } from './types.mts';

import { HookArgumentSeparator } from '../../config/hook-dispatch.mts';
import { ClaudeHookEvent, ClaudeHooks, HookRegistration } from '../../config/hooks.mts';
import { Model } from '../base/model.mts';

/**
 * Resolves one word of the hook dispatcher's command line into the hook it names and the arguments
 * the hook is run with.
 */
export class HookInvocation extends Model<HookInvocationSource> {
  private constructor(source: HookInvocationSource) {
    super(source);
  }

  public get args(): readonly string[] {
    return this.raw.args;
  }

  /**
   * The hook's identifier followed by its arguments, as the hook runner takes them.
   */
  public get argv(): readonly string[] {
    return [this.raw.id, ...this.raw.args];
  }

  public get id(): string {
    return this.raw.id;
  }

  /**
   * Reads a hook's invocation from one word of the hook dispatcher's command line.
   */
  public static fromWord(word: string): HookInvocation {
    const parts = word.split(HookArgumentSeparator);
    return new HookInvocation({ args: parts.slice(1), id: parts.slice(0, 1).join('') });
  }

  /**
   * Checks whether the hook refuses a call at an event where its run fails without an answer,
   * rather than failing open.
   */
  public refusesUnansweredAt(event: unknown): boolean {
    if (!ClaudeHooks.isId(this.raw.id)) {
      return false;
    }
    switch (ClaudeHooks.get(this.raw.id).registeredIn) {
      case HookRegistration.Agents:
        return event === ClaudeHookEvent.PreToolUse;
      case HookRegistration.Settings:
        return false;
    }
  }
}
