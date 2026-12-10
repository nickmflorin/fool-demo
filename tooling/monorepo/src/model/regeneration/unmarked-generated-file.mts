import type { GeneratedEvidence } from './constants.mts';
import type { IUnmarkedGeneratedFile, UnmarkedGeneratedFileData } from './types.mts';

import { GeneratedEvidenceDescriptions } from './constants.mts';

/**
 * Reports a generated file that `.gitattributes` leaves without the `linguist-generated` mark.
 */
export class UnmarkedGeneratedFile implements IUnmarkedGeneratedFile {
  public readonly evidence: GeneratedEvidence;
  public readonly path: string;

  private constructor({ evidence, path }: UnmarkedGeneratedFileData) {
    this.evidence = evidence;
    this.path = path;
  }

  public get line(): string {
    return (
      `${this.path} ${GeneratedEvidenceDescriptions[this.evidence]}, and .gitattributes does not ` +
      'mark it linguist-generated'
    );
  }

  public static of(data: UnmarkedGeneratedFileData): UnmarkedGeneratedFile {
    return new UnmarkedGeneratedFile(data);
  }
}
