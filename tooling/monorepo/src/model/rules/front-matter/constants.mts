import type { GlobListKey } from '../types.mts';

import { RuleFrontMatterKey } from '../../../config/rules.mts';

export const GlobListKeys = [
  RuleFrontMatterKey.Paths,
  RuleFrontMatterKey.Anticipates,
  RuleFrontMatterKey.ExcludePaths,
] as const satisfies readonly GlobListKey[];
