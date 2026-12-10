/**
 * Defines the state a version 1 review manifest records its review in.
 *
 * The values are the spellings that manifests already on disk store, so renaming one strands them.
 */
export const ManifestStatus = Object.freeze({
  Closed: 'closed',
  Pending: 'pending',
  Submitted: 'submitted',
} as const);

export type ManifestStatus = (typeof ManifestStatus)[keyof typeof ManifestStatus];

/**
 * Defines the status a version 1 review manifest records for one of its comments.
 *
 * The values are the spellings that manifests already on disk store, so renaming one strands them.
 */
export const ManifestCommentStatus = Object.freeze({
  Dropped: 'dropped',
  Fixed: 'fixed',
  Held: 'held',
  Moved: 'moved',
  Outdated: 'outdated',
  Reworded: 'reworded',
} as const);

export type ManifestCommentStatus =
  (typeof ManifestCommentStatus)[keyof typeof ManifestCommentStatus];

/**
 * Defines who wrote a comment that a version 1 review manifest records.
 *
 * The values are the spellings that manifests already on disk store, so renaming one strands them.
 */
export const ManifestCommentSource = Object.freeze({
  Developer: 'developer',
  Review: 'review',
} as const);

export type ManifestCommentSource =
  (typeof ManifestCommentSource)[keyof typeof ManifestCommentSource];
