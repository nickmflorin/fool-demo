/**
 * Defines the most bytes a write-gate denial may carry.
 *
 * Claude Code cuts a hook's blocking output past 50,000 characters to its first and last 25,000,
 * so a longer denial loses the cards in its middle. The budget sits a tenth under that cap, and
 * counts bytes because a text's byte count is never below its character count.
 */
export const DenialByteBudget = 45_000;

/**
 * Defines the most bytes of cards carried ahead for later writes that one denial may spend, within
 * {@link DenialByteBudget}.
 */
export const AheadByteBudget = 17_000;
