/**
 * Defines `U`, a subset of the union `T` named by listing its members, which fails to compile once
 * `U` names a member `T` no longer has.
 *
 * @template T The union the subset is taken from.
 * @template U The members of `T` the subset keeps.
 */
export type Subset<T, U extends T> = U;

/**
 * Defines a path and the directory it is tested against.
 */
export interface PathContainment {
  /**
   * The directory the path is looked for under.
   */
  readonly directory: string;
  /**
   * The path being tested.
   */
  readonly path: string;
}
