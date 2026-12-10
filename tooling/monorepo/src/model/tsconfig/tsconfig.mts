import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import ts from 'typescript';
import { z } from 'zod';
import { RepoRoot } from '@tooling/lib/constants';

import type { ITsconfig, TsconfigFromOptions } from './types.mts';

import { Paths } from '../../config/paths.mts';
import { WorkspaceId } from '../../config/workspaces.mts';
import { Lazy, Model } from '../base/index.mts';

const DeclaredPathsSchema = z.object({
  compilerOptions: z
    .object({ paths: z.record(z.string(), z.array(z.string())).optional() })
    .optional(),
});

/**
 * Defines the prefix of an `extends` entry naming one of the shared bases by its published name.
 */
const SharedConfigPrefix = '@tooling/tsconfig/';

const AliasWildcard = /\/\*$/;

interface TsconfigLocation {
  readonly path: string;
  readonly root: string;
}

const isRecord = (value: unknown): value is Partial<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Models one `tsconfig.json`, read from its text on the first member that needs it.
 */
export class Tsconfig extends Model<string> implements ITsconfig {
  public readonly path: string;
  /**
   * The compiler options the file resolves to, parsed once.
   *
   * The parse is handed a host that lists no directory: with the system's own host, TypeScript
   * expands `include` and `files` by walking the file system, which rescans a workspace's sources
   * on every read when only the options and the `extends` chain are wanted.
   */
  readonly #compilerOptions = new Lazy(
    () =>
      ts.parseJsonConfigFileContent(
        this.json,
        {
          fileExists: path => ts.sys.fileExists(path),
          readDirectory: () => [],
          readFile: path => ts.sys.readFile(path),
          useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
        },
        dirname(this.path),
        undefined,
        this.path,
      ).options,
  );
  readonly #root: string;

  private constructor(text: Lazy<string>, { path, root }: TsconfigLocation) {
    super(text);
    this.path = path;
    this.#root = root;
  }

  public get compilerOptions(): ts.CompilerOptions {
    return this.#compilerOptions.value;
  }

  public get declaredPaths(): null | Readonly<Partial<Record<string, readonly string[]>>> {
    const parsed = DeclaredPathsSchema.safeParse(this.json);
    return parsed.success ? (parsed.data.compilerOptions?.paths ?? null) : null;
  }

  public get extendsDeclaration(): readonly unknown[] {
    const declared = this.config.extends;
    if (Array.isArray(declared)) {
      return Array.from<unknown>(declared);
    }
    return declared === undefined ? [] : [declared];
  }

  public get extendsEntries(): readonly string[] {
    return this.extendsDeclaration.filter((entry): entry is string => typeof entry === 'string');
  }

  public get extendsResolved(): boolean {
    return !this.hasMalformedExtends && this.extendsTargets.length === this.extendsEntries.length;
  }

  public get extendsTargets(): readonly Tsconfig[] {
    return this.extendsEntries.flatMap(entry => {
      const target = this.targetOf(entry);
      return target === null ? [] : [Tsconfig.from(target, { root: this.#root })];
    });
  }

  public get hasMalformedExtends(): boolean {
    return this.extendsEntries.length !== this.extendsDeclaration.length;
  }

  public get noEmit(): boolean | undefined {
    return this.noEmitOutside(new Set());
  }

  private get config(): Partial<Record<string, unknown>> {
    const parsed = ts.parseConfigFileTextToJson(this.path, this.raw);
    if (parsed.error !== undefined) {
      throw new Error(
        `${this.path}: ${ts.flattenDiagnosticMessageText(parsed.error.messageText, ' ')}`,
      );
    }
    const config: unknown = parsed.config;
    /* istanbul ignore next -- the reader reports a diagnostic for any root that is not an object,
       and that diagnostic throws above, so the fallback is unreachable; it is written because the
       declaration types the config as `any`. */
    return isRecord(config) ? config : {};
  }

  private get json(): unknown {
    const parsed: { readonly config?: unknown } = ts.parseConfigFileTextToJson(this.path, this.raw);
    return parsed.config;
  }

  private noEmitOutside(visited: ReadonlySet<string>): boolean | undefined {
    if (visited.has(this.path) || !existsSync(this.path)) {
      return undefined;
    }
    const config = this.config;
    const declared = isRecord(config.compilerOptions) ? config.compilerOptions.noEmit : undefined;
    if (typeof declared === 'boolean') {
      return declared;
    }
    const chain = new Set([...visited, this.path]);
    for (const target of this.extendsTargets.toReversed()) {
      const inherited = target.noEmitOutside(chain);
      if (inherited !== undefined) {
        return inherited;
      }
    }
    return undefined;
  }

  private targetOf(entry: string): null | string {
    if (entry.startsWith(SharedConfigPrefix)) {
      return join(
        this.#root,
        Paths.workspaces[WorkspaceId.ToolingTsconfig].sources.path,
        entry.slice(SharedConfigPrefix.length),
      );
    }
    if (!entry.startsWith('.')) {
      return null;
    }
    const target = resolve(dirname(this.path), entry);
    return target.endsWith('.json') ? target : `${target}.json`;
  }

  /**
   * Builds the model over the file at an absolute path, read on the first member that needs it.
   *
   * @param {string} path The file's absolute path.
   * @param {TsconfigFromOptions} [options] The checkout a shared base resolves against.
   */
  public static from(path: string, { root = RepoRoot }: TsconfigFromOptions = {}): Tsconfig {
    return new Tsconfig(new Lazy(() => readFileSync(path, 'utf8')), { path, root });
  }

  public aliasTarget(alias: string): null | string {
    return this.declaredPaths?.[alias]?.at(0)?.replace(AliasWildcard, '') ?? null;
  }
}
