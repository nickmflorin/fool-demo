/**
 * Defines how many lines one edit may remove beyond the lines it adds before change-scope.md asks
 * for the deletion to be confirmed as intended.
 *
 * A routine rewrite of a section nets well under this many removed lines, so a lower value fires on
 * edits nobody needs to confirm.
 */
export const DeletedLineThreshold = 200;
