import type { JournalNamingFindingKind } from '../../config/journal.mts';

export type JournalNameMismatch = Extract<
  JournalNamingFindingKind,
  typeof JournalNamingFindingKind.EntryName | typeof JournalNamingFindingKind.ResearchPageName
>;

export type JournalSubjectViolation = Extract<
  JournalNamingFindingKind,
  | typeof JournalNamingFindingKind.EntryDate
  | typeof JournalNamingFindingKind.EntrySubjectOpening
  | typeof JournalNamingFindingKind.EntrySubjectSuffix
>;

export type JournalFileEntryViolation =
  | Extract<
      JournalNamingFindingKind,
      typeof JournalNamingFindingKind.EntryExtension | typeof JournalNamingFindingKind.EntryName
    >
  | JournalSubjectViolation;

export type JournalResearchPageViolation =
  | Extract<JournalNamingFindingKind, typeof JournalNamingFindingKind.ResearchPageName>
  | JournalSubjectViolation;

export type JournalPlanPageViolation =
  | Extract<
      JournalNamingFindingKind,
      typeof JournalNamingFindingKind.PhasePageName | typeof JournalNamingFindingKind.PlanPart
    >
  | JournalResearchPageViolation;

/**
 * Defines a breach of the engineering journal's naming convention at one path.
 */
export interface JournalNamingFinding {
  readonly kind: JournalNamingFindingKind;
  readonly path: string;
}

/**
 * Defines the checkout and the exempt paths a {@link DesignJournal} audits.
 */
export interface DesignJournalOptions {
  readonly grandfathered: readonly string[];
  readonly paths: readonly string[];
  readonly root: string;
}
