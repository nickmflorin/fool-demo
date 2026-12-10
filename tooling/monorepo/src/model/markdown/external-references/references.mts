import { lstatSync, readFileSync } from 'node:fs';

import type {
  ExternalReferenceCheckout,
  ExternalReferenceMatcher,
  IExternalReferenceFinding,
  IExternalReferences,
} from './types.mts';

import { Lazy } from '../../base/index.mts';

import { ExternalReferenceFinding } from './finding.mts';

const MarkdownExtension = '.md';

export class ExternalReferences implements IExternalReferences {
  readonly #checkout: ExternalReferenceCheckout;
  readonly #findings = new Lazy((): readonly IExternalReferenceFinding[] =>
    this.#checkout.trackedPaths.flatMap(path =>
      this.isScanned(path) ? this.findingsIn(path) : [],
    ),
  );
  readonly #matcher: ExternalReferenceMatcher;

  private constructor(checkout: ExternalReferenceCheckout, matcher: ExternalReferenceMatcher) {
    this.#checkout = checkout;
    this.#matcher = matcher;
  }

  public get defectLines(): readonly string[] {
    return this.findings.map(finding => finding.line);
  }

  public get findings(): readonly IExternalReferenceFinding[] {
    return this.#findings.value;
  }

  private findingsIn(path: string): readonly IExternalReferenceFinding[] {
    const text = readFileSync(this.#checkout.resolve(path), 'utf8');
    return this.#matcher.referencesIn(text).map(({ index, reference }) =>
      ExternalReferenceFinding.of({
        lineNumber: text.slice(0, index).split('\n').length,
        path,
        reference,
      }),
    );
  }

  /**
   * Tests whether a tracked path is a markdown file to read.
   *
   * Only a regular file that exists on disk is read, because `git ls-files` lists index entries
   * whose file is missing from the working tree.
   */
  private isScanned(path: string): boolean {
    return (
      path.endsWith(MarkdownExtension) &&
      !this.#matcher.isExemptPath(path) &&
      lstatSync(this.#checkout.resolve(path), { throwIfNoEntry: false })?.isFile() === true
    );
  }

  public static at(
    checkout: ExternalReferenceCheckout,
    matcher: ExternalReferenceMatcher,
  ): ExternalReferences {
    return new ExternalReferences(checkout, matcher);
  }
}
