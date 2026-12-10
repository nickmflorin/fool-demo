import { readFileSync } from 'node:fs';

import type { Result } from '@tooling/lib/errors';

import type {
  ISectionStructureFinding,
  ISectionStructurePage,
  SectionStructurePageLocation,
} from './types.mts';
import type { IRepository } from '../../repository/types.mts';

import { Paths } from '../../../config/paths.mts';
import { PathToken, PathTokenExpansions } from '../../../config/rules.mts';
import { UnparsedPageError } from '../../../errors/index.mts';
import { Lazy } from '../../base/index.mts';
import { ruleMatcher } from '../../rules/index.mts';

import { SectionStructureDocument } from './document.mts';

const GeneratedMarker = /<!--\s*generated (?:from|by)\b/i;

const HeadingLine = /^ {0,3}#{1,6}(?:\s|$)/;

/**
 * Judges one changed markdown page against the section-structure tests, keeping only the findings
 * its text at the base revision, read at the path the page had then, does not already carry.
 *
 * A base text that does not parse is treated as no base, so a page whose old text was broken can
 * still be edited and every finding on it counts.
 */
export class SectionStructurePage implements ISectionStructurePage {
  public readonly path: string;
  readonly #base: string;
  readonly #baseDocument = new Lazy((): null | SectionStructureDocument => {
    if (this.baseText === null) {
      return null;
    }
    const prior = SectionStructureDocument.read({ path: this.path, text: this.baseText });
    return prior.error === undefined ? prior.data : null;
  });
  readonly #basePath: string;
  readonly #repository: IRepository;
  readonly #baseText = new Lazy((): null | string =>
    this.#repository.fileAtRevision({ path: this.#basePath, revision: this.#base }),
  );
  readonly #findings = new Lazy(
    (): Result<readonly ISectionStructureFinding[], UnparsedPageError> => {
      const head = SectionStructureDocument.read({ path: this.path, text: this.text });
      return head.error === undefined
        ? { data: head.data.findingsSince(this.#baseDocument.value) }
        : {
            error: new UnparsedPageError({ cause: head.error, path: this.path }),
          };
    },
  );
  readonly #text = new Lazy((): string =>
    readFileSync(this.#repository.resolve(this.path), 'utf8'),
  );

  private constructor(
    repository: IRepository,
    { base, basePath, path }: SectionStructurePageLocation,
  ) {
    this.#base = base;
    this.#basePath = basePath;
    this.#repository = repository;
    this.path = path;
  }

  public get baseText(): null | string {
    return this.#baseText.value;
  }

  public get defectLines(): readonly string[] {
    const findings = this.findings;
    return findings.error === undefined
      ? findings.data.map(finding => finding.line)
      : [findings.error.message];
  }

  public get findings(): Result<readonly ISectionStructureFinding[], UnparsedPageError> {
    return this.#findings.value;
  }

  /**
   * Whether the page is a rule's requirements card.
   */
  public get isCard(): boolean {
    return this.path.startsWith(`${Paths['rule-cards'].path}/`);
  }

  /**
   * Whether the page is generated: its path is one the generated-file token names, or a
   * generated-file marker sits above its first heading.
   */
  public get isGenerated(): boolean {
    if (ruleMatcher(PathTokenExpansions[PathToken.GeneratedFile])(this.path)) {
      return true;
    }
    const lines = this.text.split('\n');
    const firstHeading = lines.findIndex(line => HeadingLine.test(line));
    return lines
      .slice(0, firstHeading === -1 ? lines.length : firstHeading)
      .some(line => GeneratedMarker.test(line));
  }

  public get text(): string {
    return this.#text.value;
  }

  public static at(
    repository: IRepository,
    location: SectionStructurePageLocation,
  ): SectionStructurePage {
    return new SectionStructurePage(repository, location);
  }
}
