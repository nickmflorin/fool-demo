import type {
  AttentionCause,
  AttentionCheck,
  PullRequestAttention,
} from '@tooling/monorepo/model/pr-workflow';

import type {
  PrAttentionCheckedEvents,
  PrAttentionContextEventNames,
  PrAttentionMode,
} from './constants.mts';
import type { DateTime } from 'luxon';

/**
 * Defines the parts of a hook payload the hook reads.
 */
export interface PrAttentionPayload {
  readonly command: string | undefined;
  readonly eventName: string | undefined;
  readonly filePath: string | undefined;
  readonly isSubagent: boolean;
  readonly toolName: string | undefined;
}

/**
 * Defines the events whose outcome is injected context.
 */
export type PrAttentionContextEventKind = keyof typeof PrAttentionContextEventNames;

/**
 * Defines the events that run an attention check of the pull request.
 */
export type PrAttentionCheckedEventKind = keyof typeof PrAttentionCheckedEvents;

/**
 * Defines the branch the hook checks, the checkout it is read from and the primary checkout that
 * holds its ledger.
 */
export interface PrAttentionScope {
  readonly branch: string;
  readonly primaryCheckoutRoot: string;
  readonly root: string;
}

/**
 * Defines a request for the attention a pull request calls for: the cause, the check and the scope
 * it is made over.
 */
export interface PrAttentionCheckRequest {
  readonly cause: AttentionCause;
  readonly check: AttentionCheck;
  readonly scope: PrAttentionScope;
}

/**
 * Defines what the hook reads and acts on outside itself: the checkout, the branch, the check, the
 * clock and the store of claim keys.
 */
export interface PrAttentionOptions {
  readonly attentionOf: (request: PrAttentionCheckRequest) => Promise<null | PullRequestAttention>;
  readonly branchOf: (root: string) => null | string;
  readonly checkOf: (scope: PrAttentionScope) => AttentionCheck;
  readonly checkoutRootOf: (cwd: string) => null | string;
  readonly claim: (key: string) => boolean;
  readonly cwd: string;
  readonly mode: PrAttentionMode;
  readonly now: () => DateTime<true>;
  readonly primaryCheckoutRootOf: (root: string) => string;
}
