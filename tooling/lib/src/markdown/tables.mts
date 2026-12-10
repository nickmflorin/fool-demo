export const code = (text: string): string => `\`${text}\``;

/**
 * Renders a markdown table whose cells carry any pipe escaped, in the compact form Prettier lays
 * out afterwards.
 */
export const table = (header: readonly string[], rows: readonly (readonly string[])[]): string =>
  [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...rows.map(row => `| ${row.map(cell => cell.replaceAll('|', '\\|')).join(' | ')} |`),
  ].join('\n');
