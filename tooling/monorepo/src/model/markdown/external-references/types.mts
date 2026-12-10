import type { IRepository } from '../../repository/types.mts';

export interface ExternalReferenceMatch {
  readonly index: number;
  readonly reference: string;
}

/**
 * Defines the matching an external-reference scan is given.
 */
export interface ExternalReferenceMatcher {
  readonly isExemptPath: (path: string) => boolean;
  readonly referencesIn: (text: string) => readonly ExternalReferenceMatch[];
}

export type ExternalReferenceCheckout = Pick<IRepository, 'resolve' | 'trackedPaths'>;

export interface ExternalReferenceFindingOptions {
  /**
   * The 1-based number of the line the reference starts on.
   */
  readonly lineNumber: number;
  readonly path: string;
  readonly reference: string;
}

export interface IExternalReferenceFinding extends ExternalReferenceFindingOptions {
  /**
   * The finding rendered as `path:line: reference`.
   */
  readonly line: string;
}

export interface IExternalReferences {
  readonly defectLines: readonly string[];
  readonly findings: readonly IExternalReferenceFinding[];
}
