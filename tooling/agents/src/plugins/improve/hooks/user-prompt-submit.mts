import type { HookHandler } from '../lib/hook-runtime/types.mts';

import { TriggerHookEvent } from '../lib/triggers/constants.mts';
import { focusTriggerOutput } from '../lib/triggers/triggers.mts';

export const handler: HookHandler = (input, { cwd }) =>
  focusTriggerOutput(input, TriggerHookEvent.UserPromptSubmit, cwd);
