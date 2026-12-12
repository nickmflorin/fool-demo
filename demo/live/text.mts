/**
 * Returns text with each commit named by the seven characters people read it by.
 */
export const shortHashes = (text: string): string =>
  text.replace(/\b([0-9a-f]{7})[0-9a-f]{33}\b/g, '$1');

/**
 * Returns text Claude wrote for GitHub as a person reads it there, with no markup a terminal would
 * show as it is.
 */
export const plain = (markdown: string): string =>
  shortHashes(markdown)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<table>[\s\S]*?<\/table>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/^```.*$/gm, '')
    .replace(/^#+\s+.*$/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
