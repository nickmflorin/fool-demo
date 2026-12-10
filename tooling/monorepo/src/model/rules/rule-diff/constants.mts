import { join } from 'node:path';

/**
 * Defines the folder, relative to the checkout root, that holds the verdict cache and the claims on
 * it.
 */
export const RuleDiffCacheFolder = join('.cache', 'rule-diff');

/**
 * Defines the name of the file, in the folder {@link RuleDiffCacheFolder} names, that lists the
 * dismissals in force. Every pass that lists dismissals overwrites it.
 */
export const RuleDiffDismissalsInForceFile = 'dismissals-in-force.md';

/**
 * Defines the folder, relative to the checkout root, that holds the records which outlive the
 * verdict cache: the dismissals and the log of runs. A dismissal is the developer's record that a
 * finding is a false positive, and so is kept where a cleared cache does not take it.
 */
export const RuleDiffStoreFolder = join('.store', '.data.local', 'rule-diff');

/**
 * Defines the suffix of the file in which a background worker lists the keys it has yet to settle.
 */
export const QueuedSuffix = '.queued';
