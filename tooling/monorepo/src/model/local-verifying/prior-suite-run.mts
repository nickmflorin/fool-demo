import type {
  ChangeLookup,
  NarrowedRun,
  NarrowedRunInput,
  PriorSuiteRunLookup,
  RecordedSuiteRun,
} from './types.mts';

import { SuiteChange } from './suite-change.mts';

/**
 * Narrows a rerun from the latest usable test run it follows, passing or failing, or else from the
 * last pass over the same scope.
 */
export class PriorSuiteRun {
  public readonly at: string;
  public readonly coverageGaps: readonly string[];
  public readonly failedSpecs: readonly string[];
  public readonly tree: string;

  private constructor({
    at,
    coverageGaps,
    failedSpecs,
    tree,
  }: Pick<PriorSuiteRun, 'at' | 'coverageGaps' | 'failedSpecs' | 'tree'>) {
    this.at = at;
    this.coverageGaps = coverageGaps;
    this.failedSpecs = failedSpecs;
    this.tree = tree;
  }

  /**
   * Reads a record's last pass, or null where it has none over the scope being planned.
   */
  private static lastPassOf(
    passed: RecordedSuiteRun['passed'],
    lookup: PriorSuiteRunLookup,
  ): null | PriorSuiteRun {
    if (passed === undefined || !lookup.isSameScope(passed.command)) {
      return null;
    }
    return new PriorSuiteRun({
      at: passed.at,
      coverageGaps: [],
      failedSpecs: [],
      tree: passed.tree,
    });
  }

  /**
   * Reads the latest recorded run, or null where it cannot serve as a rerun's baseline.
   *
   * A run that failed with no failed spec and no coverage gap had crashed, as on a timeout or a
   * config error, and leaves nothing to narrow to.
   */
  private static latestOf(
    prior: RecordedSuiteRun | undefined,
    lookup: PriorSuiteRunLookup,
  ): null | PriorSuiteRun {
    if (
      prior?.command === undefined ||
      !lookup.isSameScope(prior.command) ||
      prior.at === undefined ||
      prior.tree === undefined ||
      prior.namedSpecRun !== undefined ||
      !(prior.failedSpecs ?? []).every(spec => lookup.exists(spec)) ||
      !PriorSuiteRun.narrowsRerun(prior, lookup)
    ) {
      return null;
    }
    return new PriorSuiteRun({
      at: prior.at,
      coverageGaps: (prior.coverageGaps ?? []).filter(path => lookup.exists(path)),
      failedSpecs: prior.failedSpecs ?? [],
      tree: prior.tree,
    });
  }

  private static narrowsRerun(
    { coverageGaps = [], failedSpecs = [], status }: RecordedSuiteRun,
    lookup: PriorSuiteRunLookup,
  ): boolean {
    switch (status) {
      case 'fail':
        return failedSpecs.length > 0 || coverageGaps.some(path => lookup.exists(path));
      case 'pass':
        return true;
    }
  }

  /**
   * Reads the run a rerun may narrow from: the latest recorded run where it can serve, otherwise
   * the last pass over the same scope, or null where neither serves.
   */
  public static of(
    prior: RecordedSuiteRun | undefined,
    lookup: PriorSuiteRunLookup,
  ): null | PriorSuiteRun {
    return PriorSuiteRun.latestOf(prior, lookup) ?? PriorSuiteRun.lastPassOf(prior?.passed, lookup);
  }

  /**
   * Selects a rerun's specs and measured sources from this run, or names the reason the files
   * changed since it need the whole suite.
   *
   * A narrowed rerun stands for a pass on the assumption the first run already made, that a spec
   * changes outcome only where its imports reach a changed file. A test-support file can be edited
   * and then reverted to its base, so only the files changed since this run show it.
   *
   * A source's coverage is complete only where its full related set ran, so a narrowed rerun never
   * measures a source the full scoped run would not, and it measures again every source this run
   * left short.
   */
  public narrowedRun({ changedSince, scope }: NarrowedRunInput, lookup: ChangeLookup): NarrowedRun {
    const since = SuiteChange.of(changedSince, lookup);
    if (since.wholeSuiteReason !== null) {
      return { wholeSuiteReason: since.wholeSuiteReason };
    }
    const measured = new Set(scope);
    const shortSources = this.coverageGaps.filter(path => measured.has(path));
    return {
      run: {
        related: [...new Set([...this.failedSpecs, ...since.scopedRun.related, ...shortSources])],
        scope: [
          ...new Set([
            ...since.scopedRun.scope.filter(path => measured.has(path)),
            ...shortSources,
          ]),
        ],
      },
      wholeSuiteReason: null,
    };
  }
}
