import type { ISectionStructureFinding, SectionStructureFindingOptions } from './types.mts';
import type { SectionStructureKind } from '../../../config/section-structure.mts';

import { SectionStructureChecks } from './checks.mts';

const LeadLabel = '(before the first heading)';

const HeadingSeparator = ' > ';

/**
 * Records one section of a page that breaches a section-structure test.
 */
export class SectionStructureFinding implements ISectionStructureFinding {
  readonly #options: SectionStructureFindingOptions;

  private constructor(options: SectionStructureFindingOptions) {
    this.#options = options;
  }

  public get headingPath(): readonly string[] {
    return this.#options.headingPath;
  }

  public get key(): string {
    return JSON.stringify([this.kind, ...this.headingPath]);
  }

  public get kind(): SectionStructureKind {
    return this.#options.kind;
  }

  public get line(): string {
    const heading =
      this.headingPath.length === 0 ? LeadLabel : this.headingPath.join(HeadingSeparator);
    return `${this.path}: ${heading}: ${SectionStructureChecks[this.kind].describe(this.measure)}`;
  }

  public get measure(): number {
    return this.#options.measure;
  }

  public get path(): string {
    return this.#options.path;
  }

  public static of(options: SectionStructureFindingOptions): SectionStructureFinding {
    return new SectionStructureFinding(options);
  }
}
