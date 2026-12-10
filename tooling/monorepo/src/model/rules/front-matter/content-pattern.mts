import type { ContentPatternParse } from './types.mts';

export const contentPatternOf = (source: string): ContentPatternParse => {
  try {
    return { pattern: new RegExp(source) };
  } catch (error) {
    return { reason: String(error), source };
  }
};
