import type { ManifestV1Schema } from './schemas.mts';
import type { PullRequestState } from '../enums.mts';
import type { ClosedItem, ItemKey, PendingItem, ReviewLedgerRecord } from '../types/index.mts';
import type { DateTime } from 'luxon';
import type { z } from 'zod';

export type ManifestV1 = z.infer<typeof ManifestV1Schema>;

/**
 * Describes one comment a version 1 review manifest records.
 */
export type ManifestComment = ManifestV1['comments'][number];

/**
 * Defines the version 1 review manifest a {@link MigratedManifest} migrates, with what the
 * migration reads beside it.
 */
export interface MigrationRequest {
  readonly commentBodies: ReadonlyMap<string, string>;
  readonly manifest: ManifestV1;
  readonly now: () => DateTime;
  readonly pullRequestState: PullRequestState;
  readonly questions: string;
  readonly reviewBody: string;
}

/**
 * Defines the review ledger record a version 1 review manifest migrates to, with the text stored
 * beside it.
 */
export interface MigratedLedger {
  readonly bodies: ReadonlyMap<ItemKey, string>;
  readonly questions: string;
  readonly record: ReviewLedgerRecord;
  readonly reviewBody: string;
}

/**
 * Defines where a migrated comment lands in the review ledger, as a pending item or a closed one.
 */
export type Placement =
  | { readonly body: string; readonly closed: ClosedItem; readonly pending?: never }
  | { readonly body: string; readonly closed?: never; readonly pending: PendingItem };
