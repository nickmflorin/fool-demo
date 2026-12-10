import { join } from 'node:path';

import { format, resolveConfig } from 'prettier';
import { RepoRoot } from '@tooling/lib/constants';

const ConfigPath = join(RepoRoot, '.prettierrc.yaml');

/**
 * Formats markdown with the repository's Prettier configuration, so a generated page is
 * byte-identical to what a formatting run leaves behind.
 *
 * @param {string} text The markdown as a generator renders it.
 *
 * @returns {Promise<string>} The markdown as Prettier lays it out.
 */
export const formatMarkdown = async (text: string): Promise<string> => {
  const options = await resolveConfig(ConfigPath, { config: ConfigPath });
  return format(text, { ...options, parser: 'markdown' });
};
