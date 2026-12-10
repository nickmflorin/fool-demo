/**
 * Defines the checkbox of an unticked item, which a tick replaces.
 */
export const OpenCheckbox = '[ ]';

/**
 * Defines the checkbox a tick writes into an item's line.
 */
export const TickedCheckbox = '[x]';

/**
 * Defines the pipe that divides the cells of a markdown table row.
 */
export const CellPipe = '|';

/**
 * Defines the dated sub-item a split writes under the item it leaves unticked, which carries the
 * original item's text verbatim.
 */
export const SplitSubItem = /^Split \d{4}-\d{2}-\d{2} from: (.*)$/;

export const TrailingPeriods = /\.+$/;
