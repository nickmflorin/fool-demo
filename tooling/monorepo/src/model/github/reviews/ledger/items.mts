import { createHash } from 'node:crypto';

import type { Anchor, Hash, ItemKey, ReplyState, Timestamp } from './types/index.mts';
import type { DateTime } from 'luxon';

import { HashSchema, TimestampSchema } from './schemas.mts';

/**
 * Hashes an item's body into the content hash the ledger compares it by.
 */
export const contentHashOf = (body: string): Hash =>
  HashSchema.parse(createHash('sha256').update(body).digest('hex'));

/**
 * Converts a moment into the timestamp the ledger records.
 *
 * @throws {RangeError} The moment is not a valid time.
 */
export const ledgerTimestampOf = (moment: DateTime): Timestamp => {
  const iso = moment.toUTC().toISO();
  if (iso === null) {
    throw new RangeError(`The ledger clock returned an invalid time: ${moment.invalidReason}.`);
  }
  return TimestampSchema.parse(iso);
};

/**
 * Names the file, relative to its ledger's folder, that holds an item's body.
 */
export const itemBodyFileOf = (key: ItemKey): string => `bodies/${key}.md`;

/**
 * Reduces a reply state to a string that is equal for two equal states.
 */
export const replyKeyOf = (replyState: ReplyState): string =>
  [
    replyState.state,
    replyState.from,
    replyState.substate?.kind,
    replyState.substate?.commit,
    replyState.substate?.link,
    replyState.substate?.reasoning,
  ].join('\u0000');

/**
 * Compares two anchors by the line of the diff they point at.
 */
export const isSameAnchor = (left: Anchor | null, right: Anchor | null): boolean =>
  left === null || right === null
    ? left === right
    : left.path === right.path && left.line === right.line && left.side === right.side;
