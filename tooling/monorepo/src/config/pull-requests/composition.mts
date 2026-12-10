/**
 * Defines the parts a review round is composed of.
 */
export const CompositionPart = Object.freeze({
  Defects: 'defects',
  Lenses: 'lenses',
  Rules: 'rules',
} as const);

export type CompositionPart = (typeof CompositionPart)[keyof typeof CompositionPart];

/**
 * Defines how far one part of a review round's composition has got.
 */
export const PartStatus = Object.freeze({
  Failed: 'failed',
  Pending: 'pending',
  Returned: 'returned',
  TurnedOff: 'turned-off',
} as const);

export type PartStatus = (typeof PartStatus)[keyof typeof PartStatus];

/**
 * Defines, for each status a part of a review round's composition can have, whether it settles the
 * part.
 */
export const PartStatuses = Object.freeze({
  [PartStatus.Failed]: { isSettled: false },
  [PartStatus.Pending]: { isSettled: false },
  [PartStatus.Returned]: { isSettled: true },
  [PartStatus.TurnedOff]: { isSettled: true },
} as const satisfies Record<PartStatus, { readonly isSettled: boolean }>);
