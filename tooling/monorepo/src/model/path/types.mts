export type WithoutLeadingSlash<S extends string> = S extends `/${infer Rest}`
  ? WithoutLeadingSlash<Rest>
  : S;

export type WithoutTrailingSlash<S extends string> = S extends `${infer Rest}/`
  ? WithoutTrailingSlash<Rest>
  : S;

export type CollapsedSlashes<S extends string> = S extends `${infer Head}//${infer Tail}`
  ? CollapsedSlashes<`${Head}/${Tail}`>
  : S;

/**
 * Defines a path in its canonical form: repository-relative, with no leading or trailing slash and
 * no run of slashes inside it.
 */
export type NormalizedPath<S extends string> = CollapsedSlashes<
  WithoutTrailingSlash<WithoutLeadingSlash<S>>
>;

/**
 * Defines the canonical path a segment joins under a parent to: the segment alone under the root,
 * and the parent alone for an empty segment.
 */
export type JoinedPath<P extends string, S extends string> =
  NormalizedPath<S> extends '' ? P : P extends '' ? NormalizedPath<S> : `${P}/${NormalizedPath<S>}`;

/**
 * Defines a repository-relative path, held in its canonical form and read in each other form a
 * consumer needs, so no consumer adds or strips a slash itself.
 */
export interface IRepoPath<P extends string = string> {
  /**
   * Reports whether a repository-relative path, in any slash form, is this path or sits under it.
   */
  contains(path: string): boolean;
  /**
   * Returns the canonical path a segment, in any slash form, names under this one.
   */
  join<S extends string>(segment: S): JoinedPath<P, S>;
  /**
   * The canonical form: no leading or trailing slash, empty for the repository root.
   */
  readonly path: P;
  /**
   * The path's segments, empty for the repository root.
   */
  readonly segments: readonly string[];
  /**
   * The path with one leading slash, read as anchored at the repository root.
   */
  readonly withLeadingSlash: `/${P}`;
  /**
   * The path with one trailing slash, read as a directory prefix.
   */
  readonly withTrailingSlash: `${P}/`;
}
