import type {
  IRepoPath,
  JoinedPath,
  NormalizedPath,
  WithoutLeadingSlash,
  WithoutTrailingSlash,
} from './types.mts';

import { CollidingPathKeyError, ReservedPathKeyError } from '../../errors/index.mts';

/**
 * Defines a child a node declares: a segment joined under it, which may span several levels, or a
 * callback handed the node that returns the child's path or a node built from it.
 *
 * A callback that returns a template literal declares it `as const`, so its path keeps its literal
 * type; one that builds through `parent.join` or `parent.paths` keeps it without.
 */
export type RepoPathChild<P extends string> =
  | ((parent: RepoPath<P>) => RepoPath<string> | string)
  | string;

type ReservedChildKey = 'collection' | 'paths' | keyof IRepoPath;

type RepoPathIdentifiers = Readonly<Record<string, string>>;

type RepoPathIdentifier<E extends RepoPathIdentifiers> = E[keyof E];

type RepoPathOwnMembers<E extends RepoPathIdentifiers> = Readonly<
  Partial<Record<RepoPathIdentifier<E>, RepoPath<string>>>
>;

type RepoPathMemberBuilders<Own, Args extends readonly unknown[]> = {
  readonly [K in keyof Own]: (...args: Args) => Own[K];
};

/**
 * Defines the members a keyed collection reads as: one per identifier, each the node its own
 * builder returns where it has one and the shared builder returns otherwise.
 */
export type RepoPathKeyedMembers<E extends RepoPathIdentifiers, Built, Own> = {
  readonly [K in RepoPathIdentifier<E>]: K extends keyof Own ? Own[K] : Built;
};

const ReservedChildKeyFlags = {
  collection: true,
  contains: true,
  join: true,
  path: true,
  paths: true,
  segments: true,
  withLeadingSlash: true,
  withTrailingSlash: true,
} as const satisfies Record<ReservedChildKey, true>;

const ReservedChildKeys = new Set(Object.keys(ReservedChildKeyFlags));

const keyedMembers = (
  ids: RepoPathIdentifiers,
  memberOf: (id: string) => RepoPath,
): Record<string, RepoPath> => Object.fromEntries(Object.values(ids).map(id => [id, memberOf(id)]));

/**
 * Defines the children a node declares, by the key each is read through.
 */
export type RepoPathChildren<P extends string> = Readonly<
  Partial<Record<ReservedChildKey, never>>
> &
  Readonly<Record<string, RepoPathChild<P>>>;

type ResolvedChild<P extends string, C> = C extends string
  ? RepoPath<JoinedPath<P, C>>
  : C extends (parent: RepoPath<P>) => infer R
    ? R extends RepoPath<string>
      ? R
      : R extends string
        ? RepoPath<NormalizedPath<R>>
        : never
    : never;

/**
 * Defines the children a node declares, each resolved to the node it reads as.
 */
export type ResolvedRepoPathChildren<P extends string, C> = {
  readonly [K in keyof C]: ResolvedChild<P, C[K]>;
};

/**
 * Holds a path inside the repository in its canonical form, and serves as the node a tree of named
 * paths is declared from.
 */
export class RepoPath<P extends string = string> implements IRepoPath<P> {
  public readonly path: P;

  private constructor(path: P) {
    this.path = path;
  }

  public get segments(): readonly string[] {
    return this.path === '' ? [] : this.path.split('/');
  }

  public get withLeadingSlash(): `/${P}` {
    return `/${this.path}`;
  }

  public get withTrailingSlash(): `${P}/` {
    return `${this.path}/`;
  }

  private static childOf(parent: RepoPath, child: RepoPathChild<string>): RepoPath {
    if (typeof child === 'string') {
      return new RepoPath(parent.join(child));
    }
    const built = child(parent);
    return typeof built === 'string' ? RepoPath.of(built) : built;
  }

  /**
   * Builds the record of an identifier set's members with no node of its own, for a collection
   * whose members share no directory.
   */
  public static keyed<
    E extends RepoPathIdentifiers,
    B extends RepoPath<string>,
    Own extends RepoPathOwnMembers<E> = Readonly<Record<never, never>>,
  >(
    ids: E,
    build: (id: RepoPathIdentifier<E>) => B,
    own?: RepoPathMemberBuilders<Own, []>,
  ): RepoPathKeyedMembers<E, B, Own>;
  public static keyed(
    ids: RepoPathIdentifiers,
    build: (id: string) => RepoPath,
    own: Readonly<Partial<Record<string, () => RepoPath>>> = {},
  ): Record<string, RepoPath> {
    return keyedMembers(ids, id => own[id]?.() ?? build(id));
  }

  /**
   * Returns the canonical form of a path given in any slash form.
   *
   * The runtime trims and collapses exactly the slashes the type does, so the result is what the
   * type claims; the compiler cannot follow a regular expression, which is why the claim is
   * asserted.
   */
  public static normalized<S extends string>(path: S): NormalizedPath<S> {
    return RepoPath.withoutTrailingSlash(
      RepoPath.withoutLeadingSlash(path.replaceAll(/\/{2,}/g, '/')),
    ) as NormalizedPath<S>;
  }

  /**
   * Returns the path a string names, in its canonical form.
   */
  public static of<S extends string>(path: S): RepoPath<NormalizedPath<S>> {
    return new RepoPath(RepoPath.normalized(path));
  }

  /**
   * Returns the node every tree of named paths is declared from: the repository root.
   */
  public static root(): RepoPath<''> {
    return new RepoPath('');
  }

  /**
   * Returns a path with every leading slash removed.
   *
   * The runtime removes exactly the slashes the type does, which the compiler cannot follow through
   * a regular expression, so the claim is asserted.
   */
  public static withoutLeadingSlash<S extends string>(path: S): WithoutLeadingSlash<S> {
    return path.replace(/^\/+/, '') as WithoutLeadingSlash<S>;
  }

  /**
   * Returns a path with every trailing slash removed.
   *
   * The runtime removes exactly the slashes the type does, which the compiler cannot follow through
   * a regular expression, so the claim is asserted.
   */
  public static withoutTrailingSlash<S extends string>(path: S): WithoutTrailingSlash<S> {
    return path.replace(/\/+$/, '') as WithoutTrailingSlash<S>;
  }

  /**
   * Declares a child of this node whose own keys are the values of an identifier set, each member
   * built by the shared builder or, for an identifier it names, by that identifier's own builder.
   *
   * Folders the collection also holds, whose keys are not identifiers, are declared as `children`.
   *
   * @throws {ReservedPathKeyError}
   *   If an identifier is a key a node reads its own members through, such as `path`.
   * @throws {CollidingPathKeyError} If a named child takes the key of an identifier.
   */
  public collection<
    const S extends string,
    E extends RepoPathIdentifiers,
    B extends RepoPath<string>,
    Own extends RepoPathOwnMembers<E> = Readonly<Record<never, never>>,
  >(
    segment: S,
    ids: E,
    build: (parent: RepoPath<JoinedPath<P, S>>, id: RepoPathIdentifier<E>) => B,
    own?: RepoPathMemberBuilders<Own, [parent: RepoPath<JoinedPath<P, S>>]>,
  ): RepoPath<JoinedPath<P, S>> & RepoPathKeyedMembers<E, B, Own>;
  public collection<
    const S extends string,
    E extends RepoPathIdentifiers,
    B extends RepoPath<string>,
    Own extends RepoPathOwnMembers<E> = Readonly<Record<never, never>>,
    const C extends RepoPathChildren<JoinedPath<P, S>> = Readonly<Record<never, never>>,
  >(
    segment: S,
    ids: E,
    build: (parent: RepoPath<JoinedPath<P, S>>, id: RepoPathIdentifier<E>) => B,
    own: RepoPathMemberBuilders<Own, [parent: RepoPath<JoinedPath<P, S>>]>,
    children: C,
  ): RepoPath<JoinedPath<P, S>> &
    RepoPathKeyedMembers<E, B, Own> &
    ResolvedRepoPathChildren<JoinedPath<P, S>, C>;
  public collection<const S extends string>(
    segment: S,
    ids: RepoPathIdentifiers,
    build: (parent: RepoPath<JoinedPath<P, S>>, id: string) => RepoPath,
    own: Readonly<Partial<Record<string, (parent: RepoPath<JoinedPath<P, S>>) => RepoPath>>> = {},
    children: RepoPathChildren<JoinedPath<P, S>> = {},
  ): RepoPath {
    const reserved = Object.values(ids).find(id => ReservedChildKeys.has(id));
    if (reserved !== undefined) {
      throw new ReservedPathKeyError({ key: reserved });
    }
    const identifiers = new Set(Object.values(ids));
    const colliding = Object.keys(children).find(key => identifiers.has(key));
    if (colliding !== undefined) {
      throw new CollidingPathKeyError({ key: colliding });
    }
    const node = this.paths(segment, children);
    return Object.assign(
      node,
      keyedMembers(ids, id => own[id]?.(node) ?? build(node, id)),
    );
  }

  public contains(path: string): boolean {
    const candidate = RepoPath.normalized(path);
    return (
      this.path === '' || candidate === this.path || candidate.startsWith(this.withTrailingSlash)
    );
  }

  /**
   * Returns the canonical path a segment names under this one.
   *
   * The two forms are built from normalized parts, so the result is the canonical join the type
   * names; the compiler cannot evaluate the template, which is why the claim is asserted.
   */
  public join<S extends string>(segment: S): JoinedPath<P, S> {
    const child = RepoPath.normalized(segment);
    if (child === '') {
      return this.path as JoinedPath<P, S>;
    }
    return (this.path === '' ? child : `${this.path}/${child}`) as JoinedPath<P, S>;
  }

  /**
   * Declares a child of this node, and with it the child's own children: each a segment joined
   * under the child, or a callback handed the child, typed with the child's full path.
   */
  public paths<const S extends string>(segment: S): RepoPath<JoinedPath<P, S>>;
  public paths<const S extends string, const C extends RepoPathChildren<JoinedPath<P, S>>>(
    segment: S,
    children: C,
  ): RepoPath<JoinedPath<P, S>> & ResolvedRepoPathChildren<JoinedPath<P, S>, C>;
  public paths(segment: string, children: RepoPathChildren<string> = {}): RepoPath {
    const node = new RepoPath(this.join(segment));
    return Object.assign(
      node,
      Object.fromEntries(
        Object.entries(children).map(([key, child]) => [key, RepoPath.childOf(node, child)]),
      ),
    );
  }
}
