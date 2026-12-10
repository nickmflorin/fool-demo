import type { Result } from '@tooling/lib/errors';
import type { MarkdownParseError } from '@tooling/lib/markdown';
import { MarkdownDocument } from '@tooling/lib/markdown';

import type { ISectionStructureFinding, SectionStructureDocumentSource } from './types.mts';

import { SectionStructureKind } from '../../../config/section-structure.mts';
import { Lazy } from '../../base/index.mts';

import { SectionStructureChecks } from './checks.mts';
import { SectionStructureFinding } from './finding.mts';

/**
 * Judges one markdown text, read at a path, against the section-structure tests.
 */
export class SectionStructureDocument {
  readonly #document: MarkdownDocument;
  readonly #path: string;
  readonly #findings = new Lazy((): readonly ISectionStructureFinding[] =>
    this.#document.sectionMeasures.flatMap(section =>
      Object.values(SectionStructureKind).flatMap(kind =>
        SectionStructureChecks[kind].breachesOf(section).map(measure =>
          SectionStructureFinding.of({
            headingPath: section.headingPath,
            kind,
            measure,
            path: this.#path,
          }),
        ),
      ),
    ),
  );

  private constructor(path: string, document: MarkdownDocument) {
    this.#document = document;
    this.#path = path;
  }

  public get findings(): readonly ISectionStructureFinding[] {
    return this.#findings.value;
  }

  private static rankedByKey(
    findings: readonly ISectionStructureFinding[],
  ): ReadonlyMap<string, readonly ISectionStructureFinding[]> {
    const ranked = new Map<string, readonly ISectionStructureFinding[]>();
    for (const finding of findings.toSorted((first, second) => second.measure - first.measure)) {
      ranked.set(finding.key, [...(ranked.get(finding.key) ?? []), finding]);
    }
    return ranked;
  }

  public static read({
    path,
    text,
  }: SectionStructureDocumentSource): Result<SectionStructureDocument, MarkdownParseError> {
    const document = MarkdownDocument.read(text);
    return document.error === undefined
      ? { data: new SectionStructureDocument(path, document.data) }
      : { error: document.error };
  }

  /**
   * Selects the findings this text introduces over a base, or every finding where there is no base.
   *
   * Under each kind and heading path, the findings of this text and of the base are each ordered by
   * measure, largest first, and paired by rank. A finding is new where the base has none at its
   * rank or its measure exceeds the base's at that rank, so a second over-long block added to a
   * section that already had one is caught.
   */
  public findingsSince(base: null | SectionStructureDocument): readonly ISectionStructureFinding[] {
    const prior = SectionStructureDocument.rankedByKey(base?.findings ?? []);
    const fresh = new Set(
      [...SectionStructureDocument.rankedByKey(this.findings)].flatMap(([key, ranked]) =>
        ranked.filter(
          (finding, rank) =>
            finding.measure > (prior.get(key)?.at(rank)?.measure ?? Number.NEGATIVE_INFINITY),
        ),
      ),
    );
    return this.findings.filter(finding => fresh.has(finding));
  }
}
