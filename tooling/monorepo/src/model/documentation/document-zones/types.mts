import type { DocumentZone } from './constants.mts';
import type { ZoneSeparationFindingKind } from '../../../config/documentation/document-zones.mts';

/**
 * Defines one place a document breaks the separation between the two documentation zones.
 */
export interface ZoneSeparationFinding {
  readonly kind: ZoneSeparationFindingKind;
  readonly line: number;
  readonly path: string;
  readonly text: string;
}

/**
 * Defines one text file the zone check reads.
 */
export interface ZoneDocument {
  readonly path: string;
  /**
   * The file's whole text.
   *
   * A markdown image's alt text can wrap over lines, so an image is found only in the text whole,
   * never line by line.
   */
  readonly text: string;
  readonly zone: DocumentZone;
}

/**
 * Defines one line of text with the path of the document that holds it.
 */
export interface ZoneLine {
  readonly path: string;
  readonly text: string;
}

/**
 * Defines one link target as written in a document, with the path of the document that holds it.
 */
export interface ZoneTarget {
  readonly path: string;
  readonly target: string;
}

/**
 * Defines the checkout root and the repository-relative paths {@link DocumentZones} reads.
 */
export interface DocumentZonesOptions {
  readonly paths: readonly string[];
  readonly root: string;
}
