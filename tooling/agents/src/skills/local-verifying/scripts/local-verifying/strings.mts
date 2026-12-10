/**
 * Returns a check id with every run of characters a file name should not carry replaced.
 *
 * @returns {string} The id, safe to name a record, a log or a lock file by.
 */
export const safeName = (id: string): string => id.replace(/[^\w.-]+/g, '_');
