import type { SpecFingerprints } from './spec-fingerprints.mts';
import type { SpecRecords } from './spec-records.mts';
import type {
  ScopedSource,
  SpecCandidate,
  SpecCoverageRecord,
  SpecImporter,
  SpecReach,
  SpecRunRecord,
  SpecSelectionOptions,
  SpecSelectionState,
} from './types.mts';

import { Lazy } from '../base/lazy.mts';

import { SpecSkippable } from './types.mts';

/**
 * Selects the specs of one run that the cache skips and the sources the run still measures, and
 * records the run's outcome against the fingerprints its specs had before it.
 *
 * A source's importers are ordered by code-unit order, never `localeCompare`, which orders `_`, `.`
 * and case by the runtime's locale and ICU data. Under another `LANG` the recorded importer key
 * would differ and the record would be silently discarded.
 */
export class SpecSelection {
  readonly #candidates: readonly SpecCandidate[];
  readonly #candidateByPath = new Lazy(
    (): Map<string, SpecCandidate> =>
      new Map(this.#candidates.map(candidate => [candidate.path, candidate])),
  );
  readonly #fingerprints: SpecFingerprints;
  readonly #records: SpecRecords;
  readonly #skippable: SpecSelectionOptions['skippable'];
  readonly #scope: readonly string[];
  readonly #sources = new Lazy((): ScopedSource[] =>
    this.#scope.map(path => ({
      hash: this.#fingerprints.hashOf(path),
      importers: this.#importersOf(path),
      path,
      recorded: this.#records.coverageOf(path),
    })),
  );
  readonly #skip = new Lazy((): Set<string> => {
    const skip = new Set(
      this.#candidates.flatMap(candidate =>
        this.#skippable.has(candidate.reach) &&
        this.#records.passOf(candidate.path)?.fingerprint === candidate.fingerprint
          ? [candidate.path]
          : [],
      ),
    );
    let changed = true;
    while (changed) {
      changed = false;
      for (const source of this.#sources.value) {
        if (!SpecSelection.#isCarried(source, skip)) {
          for (const importer of source.importers) {
            changed = skip.delete(importer.path) || changed;
          }
        }
      }
    }
    return skip;
  });
  readonly #measured = new Lazy((): ScopedSource[] =>
    this.#sources.value.filter(
      source =>
        source.importers.length === 0 ||
        !source.importers.every(importer => this.#skip.value.has(importer.path)),
    ),
  );
  readonly #selects: SpecSelectionOptions['selects'];
  readonly #selected = new Lazy((): SpecCandidate[] =>
    this.#candidates.filter(candidate => this.#selects(candidate)),
  );
  readonly #skipped = new Lazy((): string[] =>
    this.#selected.value.flatMap(candidate =>
      this.#skip.value.has(candidate.path) ? [candidate.path] : [],
    ),
  );

  private constructor({
    candidates,
    fingerprints,
    records,
    scope,
    selects,
    skippable,
  }: SpecSelectionState) {
    this.#candidates = candidates;
    this.#fingerprints = fingerprints;
    this.#records = records;
    this.#scope = scope;
    this.#selects = selects;
    this.#skippable = skippable;
  }

  public get scope(): string[] {
    return this.#measured.value.map(source => source.path);
  }

  public get skipped(): string[] {
    return this.#skipped.value;
  }

  public get skipsEverySelected(): boolean {
    return (
      this.#selected.value.length > 0 && this.#skipped.value.length === this.#selected.value.length
    );
  }

  public get skipsEverything(): boolean {
    return this.skipsEverySelected && this.#measured.value.length === 0;
  }

  static #importerKeyOf(importers: readonly SpecImporter[]): string {
    return importers.map(importer => `${importer.path}\0${importer.fingerprint}`).join('\n');
  }

  static #isCarried(
    { hash, importers, recorded }: ScopedSource,
    skip: ReadonlySet<string>,
  ): boolean {
    return (
      recorded !== null &&
      recorded.hash === hash &&
      SpecSelection.#importerKeyOf(recorded.importers) ===
        SpecSelection.#importerKeyOf(importers) &&
      importers.every(importer => skip.has(importer.path))
    );
  }

  #importersOf(source: string): SpecImporter[] {
    return this.#candidates
      .flatMap(candidate =>
        candidate.closure.has(source)
          ? [{ fingerprint: candidate.fingerprint, path: candidate.path }]
          : [],
      )
      .toSorted((left, right) => (left.path < right.path ? -1 : Number(left.path > right.path)));
  }

  #recordCoverage({ after, afterFingerprints, uncovered }: SpecCoverageRecord): void {
    for (const source of this.#measured.value) {
      if (
        uncovered.has(source.path) ||
        after.hashOf(source.path) !== source.hash ||
        source.importers.some(
          importer => afterFingerprints.get(importer.path) !== importer.fingerprint,
        )
      ) {
        this.#records.deleteCoverage(source.path);
      } else {
        this.#records.writeCoverage({
          hash: source.hash,
          importers: source.importers,
          path: source.path,
        });
      }
    }
  }

  public static of({ specs, ...options }: SpecSelectionOptions): SpecSelection {
    return new SpecSelection({
      ...options,
      candidates: specs.map(path => ({ ...options.fingerprints.fingerprintOf(path), path })),
    });
  }

  /**
   * Resolves the reaches a run may skip: every reach where no dependency file changed, and
   * otherwise only the {@link SpecSkippable} `Dependent` reaches.
   *
   * @param {readonly string[]} dependencyFiles The dependency files the run carries as changed.
   *
   * @returns {ReadonlySet<SpecReach>} The reaches whose specs the run may skip.
   */
  public static skippableFor(dependencyFiles: readonly string[]): ReadonlySet<SpecReach> {
    return dependencyFiles.length === 0 ? SpecSkippable.Every : SpecSkippable.Dependent;
  }

  public record({ after, at, failed, gaps, passed }: SpecRunRecord): void {
    const passedCandidates = passed.flatMap(spec => {
      const candidate = this.#candidateByPath.value.get(spec);
      return candidate === undefined ? [] : [candidate];
    });
    const afterFingerprints = new Map(
      [
        ...new Set([
          ...passedCandidates.map(candidate => candidate.path),
          ...(gaps === null
            ? []
            : this.#measured.value.flatMap(source =>
                source.importers.map(importer => importer.path),
              )),
        ]),
      ].map(spec => [spec, after.fingerprintOf(spec).fingerprint]),
    );
    for (const candidate of passedCandidates) {
      if (afterFingerprints.get(candidate.path) === candidate.fingerprint) {
        this.#records.writePass({ at, fingerprint: candidate.fingerprint, path: candidate.path });
      }
    }
    for (const spec of failed) {
      this.#records.deletePass(spec);
    }
    if (gaps !== null) {
      this.#recordCoverage({ after, afterFingerprints, uncovered: new Set(gaps) });
    }
  }
}
