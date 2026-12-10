import type { DesignJournalOptions, JournalNamingFinding } from './types.mts';

import { JournalNamingFindingKind } from '../../config/journal.mts';
import { Lazy } from '../base/index.mts';
import { Plan } from '../plans/index.mts';

import { JournalPath } from './journal-path.mts';

/**
 * Audits the engineering journal's names against its naming convention, and the phase sequencing of
 * each plan folder the grandfathered list leaves out.
 */
export class DesignJournal {
  readonly #options: DesignJournalOptions;
  readonly #journalPaths = new Lazy((): JournalPath[] =>
    this.#options.paths.flatMap(path => {
      const journalPath = JournalPath.of(path);
      return journalPath.zone === null ? [] : [journalPath];
    }),
  );
  readonly #entries = new Lazy(
    (): Map<string, string> =>
      new Map(
        this.#journalPaths.value.flatMap(({ entry, uniquenessKey }) =>
          entry === null || uniquenessKey === null ? [] : [[entry, uniquenessKey] as const],
        ),
      ),
  );
  readonly #grandfathered = new Lazy((): Set<string> => new Set(this.#options.grandfathered));
  readonly #namingFindings = new Lazy((): JournalNamingFinding[] => {
    const present = new Set([...this.#options.paths, ...this.#entries.value.keys()]);
    return [
      ...[...this.#violations(), ...this.#duplicates()].filter(
        finding => !this.#grandfathered.value.has(finding.path),
      ),
      ...this.#options.grandfathered.flatMap(path =>
        present.has(path) ? [] : [{ kind: JournalNamingFindingKind.StaleGrandfathered, path }],
      ),
    ].toSorted(
      (left, right) => left.path.localeCompare(right.path) || left.kind.localeCompare(right.kind),
    );
  });
  readonly #sequencingLines = new Lazy((): string[] =>
    [...new Set(this.#journalPaths.value.flatMap(path => path.planFolder ?? []))]
      .filter(path => !this.#grandfathered.value.has(path))
      .toSorted()
      .flatMap(path => {
        const plan = Plan.inWorkTree({ path, root: this.#options.root });
        return plan.error === undefined ? plan.data.sequencing.lines : [plan.error.message];
      }),
  );

  private constructor(options: DesignJournalOptions) {
    this.#options = options;
  }

  public get defects(): string[] {
    return [
      ...this.#namingFindings.value.map(finding => JournalPath.lineOf(finding)),
      ...this.#sequencingLines.value,
    ];
  }

  public get entryCount(): number {
    return this.#entries.value.size;
  }

  public get namingFindings(): JournalNamingFinding[] {
    return this.#namingFindings.value;
  }

  public get sequencingLines(): string[] {
    return this.#sequencingLines.value;
  }

  #duplicates(): JournalNamingFinding[] {
    const entries = [...this.#entries.value];
    const keys = entries.map(([, key]) => key);
    const repeated = new Set(keys.filter((key, index) => keys.indexOf(key) !== index));
    return entries.flatMap(([path, key]) =>
      repeated.has(key) ? [{ kind: JournalNamingFindingKind.DuplicateEntry, path }] : [],
    );
  }

  #violations(): JournalNamingFinding[] {
    return [
      ...new Map(
        this.#journalPaths.value
          .flatMap(path => path.violations)
          .map(violation => [`${violation.kind}:${violation.path}`, violation] as const),
      ).values(),
    ];
  }

  public static at(options: DesignJournalOptions): DesignJournal {
    return new DesignJournal(options);
  }
}
