import type ts from 'typescript';

/**
 * Defines what building a {@link ITsconfig} takes beyond the file's path.
 */
export interface TsconfigFromOptions {
  /**
   * The checkout root a shared base named by its published name resolves against, the root of the
   * checkout holding this tooling where omitted.
   */
  readonly root?: string;
}

/**
 * Defines one `tsconfig.json`, read on the first member that needs it and once.
 */
export interface ITsconfig {
  /**
   * Returns the first target the file's own `compilerOptions.paths` declares under an alias, its
   * trailing `/*` dropped and left unresolved, or null where the file declares none.
   */
  aliasTarget(alias: string): null | string;
  /**
   * The compiler options the file resolves to, with every config it extends applied and a config it
   * names that does not exist left out.
   *
   * @throws {Error} If the file itself cannot be read.
   */
  readonly compilerOptions: ts.CompilerOptions;
  /**
   * The `compilerOptions.paths` the file itself declares, without any config it extends, or null
   * where it declares none or the file is not a config TypeScript can parse.
   */
  readonly declaredPaths: null | Readonly<Partial<Record<string, readonly string[]>>>;
  /**
   * Every entry of the file's `extends` as written and in order, a single entry read as a list of
   * one, for a check that reports an entry that is not a string.
   *
   * @throws {Error} If the file cannot be read, or TypeScript reports a diagnostic for it.
   */
  readonly extendsDeclaration: readonly unknown[];
  /**
   * The string entries of the file's `extends`, as written and in order, empty where it extends
   * nothing.
   *
   * @throws {Error} If the file cannot be read, or TypeScript reports a diagnostic for it.
   */
  readonly extendsEntries: readonly string[];
  /**
   * Whether every `extends` entry is well formed and names a config that resolves.
   */
  readonly extendsResolved: boolean;
  /**
   * The config each `extends` entry names, in order and without consulting `node_modules`: a shared
   * base under `@tooling/tsconfig/` resolves to that workspace's sources, a relative entry against
   * the file's directory with `.json` added where it is missing, and any other entry is left out.
   *
   * Each config is built afresh on every read and reads its own file only when a member of it needs
   * that file, which may not exist. The configs they extend in turn are not resolved, so a config
   * extending itself, directly or through a loop, never recurses here.
   *
   * @throws {Error} If the file cannot be read, or TypeScript reports a diagnostic for it.
   */
  readonly extendsTargets: readonly ITsconfig[];
  /**
   * Whether an entry of the file's `extends` is not a string, which TypeScript refuses to resolve.
   *
   * @throws {Error} If the file cannot be read, or TypeScript reports a diagnostic for it.
   */
  readonly hasMalformedExtends: boolean;
  /**
   * The `compilerOptions.noEmit` in effect: the file's own boolean, or else the first one the
   * configs it extends resolve to, the last entry first, and undefined where none declares one or
   * the file does not exist.
   *
   * @throws {Error} If a config on the chain cannot be parsed.
   */
  readonly noEmit: boolean | undefined;
  /**
   * The file's absolute path.
   */
  readonly path: string;
}
