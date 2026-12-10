import { posix } from 'node:path';

import {
  isSourceFile,
  pathsOfRole,
  roleOf,
  specOfSnapshot,
} from '@tooling/testing/suite-files/roles';

import type { ChangeLookup, ImportReach, ScopedRun } from './types.mts';

import { NodeManifest } from '../../config/monorepo.mts';
import { Lazy } from '../base/lazy.mts';
import { PackageJsonChange } from '../package-json/index.mts';

import { MockFile } from './constants.mts';
import { RunnerInputs } from './runner-inputs.mts';

/**
 * Decides how one workspace's changed files, relative to the repository root, are tested: by a
 * scoped run or by the whole suite.
 */
export class SuiteChange {
  readonly #files: readonly string[];
  readonly #lookup: ChangeLookup;
  readonly #runnerInputs = new Lazy((): RunnerInputs => RunnerInputs.of(this.#lookup));
  /**
   * The workspace files the runner loads for every spec.
   *
   * A file the runner loads for every spec changes every spec's outcome, so the runner's
   * related-test selection cannot scope a change to it.
   */
  readonly #runnerReach = new Lazy(
    (): ImportReach => this.#lookup.reachOf(this.#runnerInputs.value.starts),
  );
  readonly #specs = new Lazy((): readonly string[] => this.#lookup.specs());
  readonly #specReach = new Lazy((): ImportReach => this.#lookup.reachOf(this.#specs.value));
  readonly #specsMissingAnImport = new Lazy((): string[] => {
    if (
      !this.#files.some(path => this.#isFollowedDeletion(path)) ||
      !this.#specReach.value.missingImport
    ) {
      return [];
    }
    return this.#specs.value.filter(spec => this.#lookup.reachOf([spec]).missingImport);
  });
  readonly #scopedRun = new Lazy((): ScopedRun => {
    const present = this.#files.filter(path => this.#lookup.exists(path));

    const scope = [
      ...new Set([
        ...pathsOfRole(present, 'source'),
        ...pathsOfRole(this.#files, 'spec').flatMap(spec =>
          this.#lookup.existedAtBase(spec) ? this.#lookup.sourcesImportedBy(spec) : [],
        ),
      ]),
    ];
    return {
      related: [
        ...new Set([
          ...present.map(path => specOfSnapshot(path) ?? path),
          ...scope,
          ...this.#specsMissingAnImport.value,
        ]),
      ].filter(path => this.#lookup.exists(path)),
      scope,
    };
  });
  readonly #wholeSuiteReason = new Lazy((): null | string => {
    const unfollowable = this.#files.filter(path => this.#forcesWholeSuite(path));
    return unfollowable.length === 0
      ? null
      : `${unfollowable.join(', ')} can change what any spec reaches`;
  });

  private constructor(files: readonly string[], lookup: ChangeLookup) {
    this.#files = files;
    this.#lookup = lookup;
  }

  /**
   * The paths a scoped run hands to the runner and the sources it measures, from the workspace's
   * changed files, with every spec left importing a missing module where the change deletes one.
   *
   * A spec that imports a deleted module fails, and the runner's related-test selection never
   * reports that failure.
   */
  public get scopedRun(): ScopedRun {
    return this.#scopedRun.value;
  }

  /**
   * The reason the changed files send the check back to the whole suite, or null where a
   * scoped run can answer.
   *
   * The runner's related-test selection follows imports from specs and sources alone. A suite input
   * or a test-support file changes what any spec reaches without being either, and a file the
   * runner loads for every spec changes every spec's outcome.
   *
   * A deleted source sends the check back only where the runner itself loses the file. Otherwise
   * {@link SuiteChange.scopedRun} holds the specs left importing it.
   */
  public get wholeSuiteReason(): null | string {
    return this.#wholeSuiteReason.value;
  }

  static #isCodeHelper(path: string): boolean {
    return isSourceFile(path) && !MockFile.test(path);
  }

  #forcesWholeSuite(path: string): boolean {
    switch (roleOf(path)) {
      case 'other':
      case 'snapshot':
      case 'spec':
        return false;
      case 'source':
        return !this.#lookup.exists(path) && this.#runnerLoses(path);
      case 'suite-input':
        return !this.#onlyAddsToManifest(path);
      case 'test-support':
        return this.#helperForcesWholeSuite(path);
    }
  }

  #helperForcesWholeSuite(path: string): boolean {
    if (!SuiteChange.#isCodeHelper(path)) {
      return true;
    }
    if (!this.#lookup.exists(path)) {
      return this.#runnerLoses(path);
    }
    return !this.#specReach.value.files.has(path) || this.#runnerReach.value.files.has(path);
  }

  #isFollowedDeletion(path: string): boolean {
    if (this.#lookup.exists(path)) {
      return false;
    }
    switch (roleOf(path)) {
      case 'other':
      case 'snapshot':
      case 'spec':
      case 'suite-input':
        return false;
      case 'source':
        return true;
      case 'test-support':
        return SuiteChange.#isCodeHelper(path);
    }
  }

  #onlyAddsToManifest(path: string): boolean {
    return (
      !this.#lookup.workspace.isTooling &&
      path === posix.join(this.#lookup.workspace.path, NodeManifest) &&
      PackageJsonChange.of({
        after: this.#lookup.text(path),
        before: this.#lookup.textAtBase(path),
      }).onlyAdds
    );
  }

  #runnerLoses(path: string): boolean {
    return this.#runnerInputs.value.isNamed(path) || this.#runnerReach.value.missingImport;
  }

  public static of(files: readonly string[], lookup: ChangeLookup): SuiteChange {
    return new SuiteChange(files, lookup);
  }
}
