import { createHash } from 'node:crypto';
import { posix } from 'node:path';

import { pathsOfRole, pathsOutsideRole } from '@tooling/testing/suite-files/roles';

import type {
  FileScan,
  FingerprintLookup,
  SpecFingerprint,
  SpecFingerprintsOptions,
  SpecReachOptions,
} from './types.mts';
import type { IImportGraph } from '../imports/types.mts';
import type { IRepository } from '../repository/types.mts';
import type { IWorkspace } from '../workspace/types.mts';

import { SpecFingerprintRootInputs } from '../../config/local-verifying.mts';
import { Lazy } from '../base/lazy.mts';

import { MockFile } from './constants.mts';
import { RunnerInputs } from './runner-inputs.mts';
import { SpecReach } from './types.mts';

/**
 * Fingerprints a workspace's specs over the files, workspaces and runtime each one's result can
 * depend on, so a spec's recorded pass holds while its fingerprint is unchanged.
 *
 * A spec that imports the checkout-root constant `RepoRoot` counts as one that locates the
 * checkout, as one that calls `fileURLToPath` does.
 */
export class SpecFingerprints {
  static readonly #BarePackage =
    /^(node:[\w/]+|@[a-z\d][\w.-]*\/[a-z\d][\w.-]*(\/.*)?|[a-z\d][\w.-]*(\/.*)?)$/i;
  static readonly #CheckoutLocating =
    /\b(fileURLToPath|__dirname|__filename|RepoRoot)\b|process\.cwd\(|import\.meta\.(dirname|url|filename)\b|--show-toplevel|\bRepository\.current\(/;
  static readonly #LocationReading = /\b(readFileSync|readdirSync|mkdtempSync)\b|\breadFile\(/;
  static readonly #RuntimeLoading =
    /\b(spawn|spawnSync|execSync|execFile|execFileSync|createRequire|importActual|importMock|child_process)\b|(?<!\.)\b(exec|fork|require)\(|new Worker\(|\bimport\(\s*(?![\s'"])|\bimport\.meta\.glob\b/;
  readonly #digestLines = new Map<string, string[]>();
  readonly #digests = new Map<string, string>();
  readonly #hashes = new Map<string, string>();
  readonly #imports: IImportGraph;
  readonly #lookup: FingerprintLookup;
  readonly #listed = new Lazy((): Set<string> => new Set(this.#lookup.files()));
  readonly #owner: IWorkspace;
  readonly #ownerFiles = new Lazy((): string[] =>
    [...this.#listed.value].filter(path => this.#owner.contains(path)),
  );
  readonly #ownerReach = new Lazy((): string[] => this.#workspaceLinesOf(this.#owner));
  readonly #runtime: string;
  readonly #scans = new Map<string, FileScan>();
  readonly #shared = new Lazy((): string[] => {
    const { starts } = RunnerInputs.of({
      files: () => this.#ownerFiles.value,
      text: path => this.#lookup.text(path),
    });
    return [
      `runtime\0${this.#runtime}`,
      ...this.#linesOf([
        ...[...this.#listed.value].filter(path =>
          SpecFingerprintRootInputs.some(input => input.test(path)),
        ),
        ...this.#ownerFiles.value.filter(path => MockFile.test(path)),
        ...starts,
        ...this.#imports.closureOf(starts).files,
      ]),
    ];
  });
  readonly #tree = new Lazy((): string => `tree\0${this.#lookup.tree()}`);
  readonly #workspaces: Pick<IRepository, 'findWorkspace' | 'transitiveDependenciesOf'>;

  private constructor({ imports, lookup, owner, runtime, workspaces }: SpecFingerprintsOptions) {
    this.#imports = imports;
    this.#lookup = lookup;
    this.#owner = owner;
    this.#runtime = runtime;
    this.#workspaces = workspaces;
  }

  static #matchesAlias(specifier: string, { alias }: { readonly alias: string }): boolean {
    const wildcard = alias.indexOf('*');
    return wildcard === -1
      ? specifier === alias
      : specifier.startsWith(alias.slice(0, wildcard)) &&
          specifier.endsWith(alias.slice(wildcard + 1));
  }

  static #namesPackage(specifier: string, owner: Pick<IWorkspace, 'compilerOptions'>): boolean {
    return (
      SpecFingerprints.#BarePackage.test(specifier) &&
      !Object.keys(owner.compilerOptions.paths ?? {}).some(alias =>
        SpecFingerprints.#matchesAlias(specifier, { alias }),
      )
    );
  }

  static #sha256Of(content: Buffer | string): string {
    return createHash('sha256').update(content).digest('hex');
  }

  #builtFromLinesOf(path: string): string[] {
    const workspace = this.#workspaces.findWorkspace({ path });
    return workspace === null ? [] : this.#workspaceLinesOf(workspace);
  }

  #digestOf(workspace: IWorkspace): string {
    const cached = this.#digests.get(workspace.name);
    if (cached !== undefined) {
      return cached;
    }
    const sources = pathsOutsideRole(
      [...this.#listed.value].filter(path => workspace.contains(path)),
      'spec',
    );
    const digest = SpecFingerprints.#sha256Of(
      [...sources, ...this.#lookup.buildOutputsOf(workspace.path)]
        .map(path => `${path}\0${this.hashOf(path)}`)
        .toSorted()
        .join('\n'),
    );
    this.#digests.set(workspace.name, digest);
    return digest;
  }

  #linesOf(paths: readonly string[]): string[] {
    return [...new Set(paths)].flatMap(path => [
      `${path}\0${this.hashOf(path)}`,
      ...(this.#listed.value.has(path) ? [] : this.#builtFromLinesOf(path)),
    ]);
  }

  #reachLinesOf(reach: SpecReach): string[] {
    switch (reach) {
      case SpecReach.Checkout:
        return [...this.#ownerReach.value, this.#tree.value];
      case SpecReach.Closed:
        return [];
      case SpecReach.Workspace:
        return this.#ownerReach.value;
    }
  }

  #reachOf({ closure, spec, unresolved }: SpecReachOptions): SpecReach {
    const reached = [...closure].filter(
      path => !path.endsWith('.d.ts') && this.#owner.contains(path),
    );
    const scanned = [spec, ...reached];
    const located = [spec, ...pathsOfRole(reached, 'test-support')];
    if (located.some(path => this.#scanOf(path).locatesCheckout)) {
      return SpecReach.Checkout;
    }
    if (
      unresolved.some(entry => SpecFingerprints.isInRepoMiss(entry, this.#owner)) ||
      scanned.some(path => this.#scanOf(path).loadsAtRuntime) ||
      located.some(path => this.#scanOf(path).readsLocation)
    ) {
      return SpecReach.Workspace;
    }
    return SpecReach.Closed;
  }

  #scanOf(path: string): FileScan {
    const cached = this.#scans.get(path);
    if (cached !== undefined) {
      return cached;
    }
    const text = this.#lookup.text(path) ?? '';
    const scan = {
      loadsAtRuntime: SpecFingerprints.#RuntimeLoading.test(text),
      locatesCheckout: SpecFingerprints.#CheckoutLocating.test(text),
      readsLocation: SpecFingerprints.#LocationReading.test(text),
    };
    this.#scans.set(path, scan);
    return scan;
  }

  #workspaceLinesOf(workspace: IWorkspace): string[] {
    const cached = this.#digestLines.get(workspace.name);
    if (cached !== undefined) {
      return cached;
    }
    const lines = [workspace, ...this.#workspaces.transitiveDependenciesOf(workspace)].map(
      member => `workspace\0${member.name}\0${this.#digestOf(member)}`,
    );
    this.#digestLines.set(workspace.name, lines);
    return lines;
  }

  public static isInRepoMiss(
    entry: string,
    owner: Pick<IWorkspace, 'compilerOptions' | 'contains'>,
  ): boolean {
    const separator = entry.indexOf(':');
    return (
      owner.contains(entry.slice(0, separator)) &&
      !SpecFingerprints.#namesPackage(entry.slice(separator + 1), owner)
    );
  }

  public static of(options: SpecFingerprintsOptions): SpecFingerprints {
    return new SpecFingerprints(options);
  }

  public fingerprintOf(spec: string): SpecFingerprint {
    const { files, unresolved } = this.#imports.closureOf([spec]);
    const closure = new Set([...files].filter(path => path !== spec));
    const reach = this.#reachOf({ closure, spec, unresolved });
    const snapshot = posix.join(
      posix.dirname(spec),
      '__snapshots__',
      `${posix.basename(spec)}.snap`,
    );
    const lines = new Set([
      ...this.#shared.value,
      ...this.#linesOf([spec, ...(this.#lookup.exists(snapshot) ? [snapshot] : []), ...closure]),
      ...this.#reachLinesOf(reach),
    ]);
    return {
      closure,
      fingerprint: SpecFingerprints.#sha256Of([...lines].toSorted().join('\n')),
      reach,
    };
  }

  public hashOf(path: string): string {
    const cached = this.#hashes.get(path);
    if (cached !== undefined) {
      return cached;
    }
    const bytes = this.#lookup.bytes(path);
    const hash = bytes === null ? '' : SpecFingerprints.#sha256Of(bytes);
    this.#hashes.set(path, hash);
    return hash;
  }
}
