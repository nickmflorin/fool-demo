export type Range = readonly [number, number];

export interface ExternalReferenceMatch {
  readonly index: number;
  readonly reference: string;
}

export declare const isEngineeringJournalPath: (path: string) => boolean;

export declare const markerRangesIn: (text: string) => Range[];

export declare const labelledRangesIn: (text: string, range: Range) => Range[];

export declare const externalReferencesWithin: (
  text: string,
  range: Range,
  exemptRanges: Range[],
) => ExternalReferenceMatch[];

export declare const externalReferencesInMarkdown: (text: string) => ExternalReferenceMatch[];
