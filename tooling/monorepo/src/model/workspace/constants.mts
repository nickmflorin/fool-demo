import { CombinedCompileTask, ProducingTask } from '../../config/monorepo.mts';

/**
 * Defines whether a compiled workspace's emit is absent, current with its sources, or out of step
 * with them.
 */
export const WorkspaceBuildState = Object.freeze({
  Built: 'built',
  Stale: 'stale',
  Unbuilt: 'unbuilt',
} as const);

export type WorkspaceBuildState = (typeof WorkspaceBuildState)[keyof typeof WorkspaceBuildState];

/**
 * Defines the file suffix of the build info the TypeScript compiler writes.
 */
export const BuildInfoSuffix = '.tsbuildinfo';

/**
 * Defines the name of the file in a library's `dist` that records the sources its emit was compiled
 * from and the build info that compile left.
 */
export const SourceStampFile = '.sources.json';

/**
 * Defines the files under a library's `src` whose content its source stamp records.
 *
 * TypeScript's `resolveJsonModule` option lets a library compile the JSON it imports, so a JSON
 * file counts as a source.
 */
export const StampedSourceFile = /\.(?:[cm]?tsx?|json)$/;

/**
 * Defines the folders of a library whose files its `dist` carries as copies.
 */
export const CopiedAssetDirectories = ['model'] as const;

/**
 * Defines the names of the package scripts that compile a workspace.
 */
export const WorkspaceCompileScript = Object.freeze({
  Compile: ProducingTask.Compile,
  CompileFast: CombinedCompileTask,
} as const);

export type WorkspaceCompileScript =
  (typeof WorkspaceCompileScript)[keyof typeof WorkspaceCompileScript];

/**
 * Defines the directories under a compiled workspace's `dist` that each hold one module format's
 * emit.
 */
export const EmitFormatDirectories = ['esm', 'cjs'] as const;

/**
 * Defines the declaration and the module extensions a compile emits for each source extension.
 */
export const EmitExtensions = [
  { declaration: '.d.ts', module: '.js', source: '.ts' },
  { declaration: '.d.ts', module: '.js', source: '.tsx' },
  { declaration: '.d.mts', module: '.mjs', source: '.mts' },
  { declaration: '.d.cts', module: '.cjs', source: '.cts' },
] as const;

/**
 * Defines the suffixes that mark an emitted file of a compiled workspace as a declaration or a
 * module.
 */
export const EmittedSuffixes = ['.d.ts', '.d.mts', '.d.cts', '.js', '.mjs', '.cjs'] as const;

/**
 * Defines the suffix a source map appends to the name of the emitted file it maps.
 */
export const SourceMapSuffix = '.map';

/**
 * Defines the names of the directories that hold build output or installed dependencies.
 */
export const GeneratedDirectories: readonly string[] = [
  'build',
  'coverage',
  'dist',
  'node_modules',
];

/**
 * Defines the ending that marks an entry of a package list as naming every package of a scope.
 */
export const ScopeWildcardSuffix = '/*';
