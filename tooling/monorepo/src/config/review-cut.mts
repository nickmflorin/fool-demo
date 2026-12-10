import { RegeneratedFiles } from './regeneration.mts';

/**
 * Defines the tiers a review cut proposal sorts each changed path into.
 */
export const ReviewCutTier = Object.freeze({
  Asset: 'asset',
  Manifest: 'manifest',
  Prose: 'prose',
  Rest: 'rest',
  SmallChange: 'small-change',
  TestSupport: 'test-support',
} as const);

export type ReviewCutTier = (typeof ReviewCutTier)[keyof typeof ReviewCutTier];

/**
 * Defines the paths each review cut tier matches and the rank it is cut at, the lowest rank first.
 */
export const ReviewCutTiers = Object.freeze({
  [ReviewCutTier.Asset]: {
    paths: [
      '**/*.{svg,png,jpg,jpeg,gif,webp,ico,pdf}',
      '**/*.{woff,woff2,ttf,otf,eot}',
      '**/*.{lock,map,snap}',
      '**/package-lock.json',
      '**/generated/**',
      '**/*.generated.*',
      ...RegeneratedFiles.map(({ pattern }) => pattern),
    ],
    rank: 0,
  },
  [ReviewCutTier.Manifest]: {
    paths: [
      '**/package.json',
      '**/index.{cjs,cts,js,jsx,mjs,mts,ts,tsx}',
      '**/constants.{cjs,cts,js,mjs,mts,ts}',
    ],
    rank: 4,
  },
  [ReviewCutTier.Prose]: { paths: [], rank: 2 },
  [ReviewCutTier.Rest]: { paths: [], rank: 5 },
  [ReviewCutTier.SmallChange]: { paths: [], rank: 1 },
  [ReviewCutTier.TestSupport]: {
    paths: [
      '**/fixtures/**',
      '**/__fixtures__/**',
      '**/*fixtures.*',
      '**/test-utils/**',
      '**/tests/**/*helpers.*',
    ],
    rank: 3,
  },
} as const satisfies Record<
  ReviewCutTier,
  { readonly paths: readonly string[]; readonly rank: number }
>);

/**
 * Defines the most changed lines a path's diff may hold for a review cut to treat it as a small
 * change.
 *
 * A unified diff shows a changed line as one removed line and one added line, so a rename that
 * changed two call lines in a file counts four.
 */
export const ReviewCutSmallChangeLines = 4;

/**
 * Defines how many of a diff's largest directories a review cut treats as its main ones, whose
 * paths it never ranks as small changes.
 */
export const ReviewCutMainDirectoryCount = 3;

/**
 * Defines how many of the largest per-path diffs a review classification summary names.
 */
export const ReviewLargestDiffCount = 5;
