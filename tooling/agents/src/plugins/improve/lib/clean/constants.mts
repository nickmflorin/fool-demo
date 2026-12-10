/**
 * Defines the order in which `clean apply` applies proposals, by group.
 *
 * The order is part of the command's contract: reopen runs first and remove-focus last, so a
 * promote cannot depend on a focus area that was just removed.
 */
export const CleanGroupRanks = {
  collapse: 1,
  'delete-session': 4,
  promote: 2,
  'remove-focus': 5,
  reopen: 0,
  strand: 3,
} as const;
