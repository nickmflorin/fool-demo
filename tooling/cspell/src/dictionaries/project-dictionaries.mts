import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { DictionaryDefinition } from '@cspell/cspell-types';

/**
 * Defines where the project's own CSpell dictionaries live, one file per family.
 */
export const DictionaryDir = dirname(fileURLToPath(import.meta.url));

/**
 * Defines the project's own dictionaries, one file per family so that the filename says what its
 * words are and each file carries a `#` header naming the source they can be checked against.
 *
 * The `base` dictionary holds general vocabulary and takes `addWords`, so an entry added through
 * the checker lands there rather than in a family file.
 *
 * Each `path` is absolute, so the root config reaches the files through this package's name rather
 * than through a relative path naming its `src/`.
 */
export const ProjectDictionaries: readonly DictionaryDefinition[] = [
  { addWords: true, name: 'base', path: join(DictionaryDir, 'base.txt') },
];
