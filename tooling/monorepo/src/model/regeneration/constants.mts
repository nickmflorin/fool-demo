/**
 * Defines the kinds of evidence that show a tracked file is generated.
 */
export const GeneratedEvidence = Object.freeze({
  Header: 'header',
  Regenerated: 'regenerated',
} as const);

export type GeneratedEvidence = (typeof GeneratedEvidence)[keyof typeof GeneratedEvidence];

/**
 * Defines the phrase that a report on an unmarked generated file gives each kind of
 * {@link GeneratedEvidence}.
 */
export const GeneratedEvidenceDescriptions = {
  [GeneratedEvidence.Header]: 'carries a generated-file header',
  [GeneratedEvidence.Regenerated]: 'matches a RegeneratedFiles entry',
} as const satisfies Record<GeneratedEvidence, string>;
