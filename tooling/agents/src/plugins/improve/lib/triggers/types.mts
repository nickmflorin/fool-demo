import type { FocusTrigger } from '../schema/types.mts';

/**
 * Defines the skill or MCP tool a hook event invoked, which a focus area's triggers are matched
 * against.
 */
export type TriggerInvocation = {
  readonly kind: keyof FocusTrigger;
  readonly name: string;
};
