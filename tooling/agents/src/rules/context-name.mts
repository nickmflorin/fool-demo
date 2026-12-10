import { agentTypeOf } from '@tooling/lib/claude-hooks';
import { MainContextName } from '@tooling/monorepo/config/rules';

/**
 * Names the context a hook payload comes from: the subagent's type, or `main` for the main context.
 */
export const contextNameOf = (payload: unknown): string => agentTypeOf(payload) ?? MainContextName;
