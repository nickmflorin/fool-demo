import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { mergeConfig } from 'vitest/config';

import type { ConfigEnv, ViteUserConfig, ViteUserConfigExport } from 'vitest/config';

type AliasOptions = NonNullable<NonNullable<ViteUserConfig['resolve']>['alias']>;

type Alias = Extract<AliasOptions, readonly unknown[]>[number];

/**
 * Defines a compiled library a dependent imports, as the related run resolves it to source: its
 * package name, its `src/` directory and the source file each of its export subpaths maps to.
 */
export interface CompiledSource {
  readonly entries: Partial<Record<string, string>>;
  readonly name: string;
  readonly source: string;
}

/**
 * Defines the dependent's directory and the compiled libraries {@link relatedConfigOf} resolves to
 * source for it.
 */
export interface RelatedAliasOptions {
  readonly root: string;
  readonly sources: readonly CompiledSource[];
}

const EntrySuffixes = ['/index.ts', '/index.tsx', '/index.mts', '.ts', '.tsx', '.mts'] as const;

const EmittedExtension = /\.js$/;

const SpecifierSpecials = /[$()*+.?[\\\]^{|}]/g;

const TildeSubpath = /^~\/(.+)$/;

const entryOf = (directory: string, subpath: string): null | string =>
  EntrySuffixes.map(suffix =>
    join(directory, `${subpath.replace(EmittedExtension, '')}${suffix}`),
  ).find(candidate => existsSync(candidate)) ?? null;

const isAliasList = (alias: AliasOptions): alias is readonly Alias[] => Array.isArray(alias);

const aliasesOf = (alias: AliasOptions | undefined): readonly Alias[] => {
  if (alias === undefined) {
    return [];
  }
  return isAliasList(alias)
    ? alias
    : Object.entries(alias).map(([find, replacement]) => ({ find, replacement }));
};

const packageAliasOf = (compiled: CompiledSource): Alias => ({
  customResolver: (subpath: string) =>
    compiled.entries[subpath] ?? entryOf(compiled.source, subpath.slice(2)),
  find: new RegExp(`^${compiled.name.replaceAll(SpecifierSpecials, '\\$&')}(/.*)?$`),
  replacement: '.$1',
});

/**
 * Builds a dependent's Vitest config that resolves its imports of compiled libraries to their
 * source, on top of the dependent's own config.
 *
 * Vitest's module graph cannot follow an import into a compiled library's build back to the changed
 * source, so the related run resolves those imports to `src/`. Local verification therefore tests
 * the library's source where CI tests its built output, which is the same code for a `tsc` build. A
 * compiled library's own `~/` alias collides with the dependent's, so `~/` resolves by the package
 * the importing file belongs to.
 *
 * @param {ViteUserConfigExport} base The dependent's own Vitest config.
 * @param {RelatedAliasOptions} options The dependent's directory and its compiled libraries.
 *
 * @returns {(env: ConfigEnv) => Promise<ViteUserConfig>} The config function Vitest loads.
 */
export const relatedConfigOf =
  (base: ViteUserConfigExport, { root, sources }: RelatedAliasOptions) =>
  async (env: ConfigEnv): Promise<ViteUserConfig> => {
    const resolved = await (typeof base === 'function' ? base(env) : base);
    const merged: ViteUserConfig = mergeConfig(resolved, { root });
    const inherited = aliasesOf(merged.resolve?.alias);
    const ownSource = inherited.find(entry => entry.find === '~')?.replacement;

    const sourceOf = (importer: string | undefined): string | undefined =>
      sources.find(compiled => importer?.startsWith(`${compiled.source}/`) === true)?.source ??
      ownSource;
    return {
      ...merged,
      resolve: {
        ...merged.resolve,
        alias: [
          ...sources.map(packageAliasOf),
          {
            customResolver: (subpath: string, importer: string | undefined) => {
              const directory = sourceOf(importer);
              return directory === undefined ? null : entryOf(directory, subpath);
            },
            find: TildeSubpath,
            replacement: '$1',
          },
          ...inherited.filter(entry => entry.find !== '~'),
        ],
      },
    };
  };
