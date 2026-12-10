import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';

import ts from 'typescript';
import { toPosixPath } from '@tooling/lib/fs';

import type { FileImports, ProjectSettings } from './types.mts';

import { ConfigHost, NoImports, ResolvableExtensions } from './constants.mts';

/**
 * Reads the imports of a file under a checkout root, resolving each specifier to a checkout file.
 *
 * Resolution goes through the TypeScript compiler's own module resolution, so a workspace's
 * `paths`, `rootDirs` and package `exports` resolve exactly as they do in its typecheck. A target
 * is judged inside the root by its real path, so an import of another workspace through its
 * symlink lands in that workspace rather than under `node_modules`.
 */
export class CompilerImports {
  readonly #projects = new Map<string, ProjectSettings>();
  readonly #root: string;

  private constructor(root: string) {
    this.#root = root;
  }

  private insideRoot(absolute: string): null | string {
    const path = relative(this.#root, realpathSync(absolute));
    return path.startsWith('..') || isAbsolute(path) || path.split(sep).includes('node_modules')
      ? null
      : toPosixPath(path);
  }

  private projectFor(file: string): ProjectSettings {
    const configPath = ts.findConfigFile(dirname(file), path => ts.sys.fileExists(path)) ?? '';
    const known = this.#projects.get(configPath);
    if (known !== undefined) {
      return known;
    }
    const options =
      configPath === ''
        ? {}
        : (ts.getParsedCommandLineOfConfigFile(configPath, undefined, ConfigHost)?.options ?? {});
    const created = {
      cache: ts.createModuleResolutionCache(dirname(configPath || file), name => name, options),
      options,
    };
    this.#projects.set(configPath, created);
    return created;
  }

  public static at(root: string): CompilerImports {
    return new CompilerImports(root);
  }

  public read(path: string): FileImports {
    const file = join(this.#root, path);
    if (!ResolvableExtensions.some(extension => path.endsWith(extension)) || !existsSync(file)) {
      return NoImports;
    }
    const { cache, options } = this.projectFor(file);
    const targets = ts
      .preProcessFile(readFileSync(file, 'utf8'), true, true)
      .importedFiles.map(({ fileName }) => ({
        fileName,
        target: ts.resolveModuleName(fileName, file, options, ts.sys, cache).resolvedModule,
      }));
    return {
      resolved: targets.flatMap(({ target }) => {
        if (target === undefined) {
          return [];
        }
        const internal = this.insideRoot(target.resolvedFileName);
        return internal === null ? [] : [internal];
      }),
      unresolved: targets.flatMap(({ fileName, target }) =>
        target === undefined ? [fileName] : [],
      ),
    };
  }
}
