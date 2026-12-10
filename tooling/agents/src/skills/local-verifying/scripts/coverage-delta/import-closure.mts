import { existsSync, readFileSync } from 'node:fs';
import { extname, join, relative } from 'node:path';

import ts from 'typescript';
import { fileAtRevision, git, linesOf } from '@tooling/github/git';
import type { IImportGraph, ImportReach, IWorkspace } from '@tooling/monorepo/model';
import { Repository, SpecFingerprints } from '@tooling/monorepo/model';
import { isIntegrationSpec, pathsOfRole, roleOf } from '@tooling/testing/suite-files/roles';

/**
 * Defines the extensions that mark an import as an asset rather than a module.
 *
 * The bundler resolves these file types rather than TypeScript, so an unresolved one is no lost
 * module, while any other dotted segment, such as `.service` or `.module`, is part of a module's
 * name. A `?raw` or `?url` suffix is the bundler's import query and is not part of the extension.
 */
const AssetExtensions = new Set([
  '.avif',
  '.css',
  '.csv',
  '.gif',
  '.gql',
  '.graphql',
  '.html',
  '.ico',
  '.jpeg',
  '.jpg',
  '.json',
  '.less',
  '.md',
  '.mdx',
  '.mp3',
  '.mp4',
  '.otf',
  '.png',
  '.sass',
  '.scss',
  '.sql',
  '.svg',
  '.toml',
  '.ttf',
  '.txt',
  '.wasm',
  '.wav',
  '.webm',
  '.webp',
  '.woff',
  '.woff2',
  '.yaml',
  '.yml',
]);

const QuerySuffix = /\?.*$/;

export interface ImportGraphOptions {
  readonly options: ts.CompilerOptions;
  readonly owner: IWorkspace;
  readonly root: string;
}

export interface SourcesImportedByOptions {
  readonly base: string;
}

interface UnresolvedImport {
  readonly path: string;
  readonly specifier: string;
}

/**
 * Resolves what one workspace's files reach through their imports in a checkout, and lists the
 * files, specs and unit specs the workspace holds, the unit specs leaving out its integration
 * specs.
 */
export class ImportGraph {
  public readonly owner: IWorkspace;
  public readonly root: string;
  private readonly graph: IImportGraph;
  private readonly options: ts.CompilerOptions;

  public constructor({ options, owner, root }: ImportGraphOptions) {
    this.graph = Repository.at(root, { cwd: root }).imports;
    this.options = options;
    this.owner = owner;
    this.root = root;
  }

  public files(): string[] {
    return linesOf(
      git(['ls-files', '-co', '--exclude-standard', '--', this.owner.directory], {
        cwd: this.root,
      }),
    );
  }

  public reachOf(starts: readonly string[]): ImportReach {
    const closure = this.graph.closureOf(starts);
    return {
      files: this.ownedOf(closure.files),
      missingImport: closure.unresolved.some(entry => this.isMissingModule(entry)),
    };
  }

  public sourcesImportedBy(spec: string, { base }: SourcesImportedByOptions): string[] {
    const file = join(this.root, spec);
    return [
      fileAtRevision(this.root, base, spec),
      existsSync(file) ? readFileSync(file, 'utf8') : null,
    ]
      .flatMap(text => (text === null ? [] : this.resolve(text, file)))
      .filter(path => roleOf(path) === 'source' && existsSync(join(this.root, path)));
  }

  public specs(): string[] {
    return pathsOfRole(this.files(), 'spec').filter(path => existsSync(join(this.root, path)));
  }

  public unitSpecs(): string[] {
    return this.specs().filter(path => !isIntegrationSpec(path));
  }

  /**
   * Decides whether an unresolved import in the workspace names a missing module rather than an
   * asset.
   */
  private isMissingModule(entry: string): boolean {
    if (!SpecFingerprints.isInRepoMiss(entry, this.owner)) {
      return false;
    }
    return !AssetExtensions.has(
      extname(this.unresolvedOf(entry).specifier.replace(QuerySuffix, '')),
    );
  }

  private ownedOf(files: ReadonlySet<string>): Set<string> {
    return new Set([...files].filter(path => !path.endsWith('.d.ts') && this.owner.contains(path)));
  }

  private resolve(text: string, file: string): string[] {
    return ts.preProcessFile(text, true, true).importedFiles.flatMap(({ fileName }) => {
      const { resolvedModule } = ts.resolveModuleName(fileName, file, this.options, ts.sys);
      return resolvedModule === undefined ||
        resolvedModule.isExternalLibraryImport === true ||
        resolvedModule.resolvedFileName.endsWith('.d.ts') ||
        !this.owner.contains(resolvedModule.resolvedFileName)
        ? []
        : [relative(this.root, resolvedModule.resolvedFileName)];
    });
  }

  private unresolvedOf(entry: string): UnresolvedImport {
    const separator = entry.indexOf(':');
    return { path: entry.slice(0, separator), specifier: entry.slice(separator + 1) };
  }
}
