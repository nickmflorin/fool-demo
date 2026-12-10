import { Paths } from './paths.mts';
import { PlanParts } from './plans.mts';

export const JournalDirectory = Paths.docs['engineering-journal'].path;

export const JournalZone = Object.freeze({
  Adr: 'adr',
  Plans: 'plans',
  Specs: 'specs',
  Spikes: 'spikes',
} as const);

export type JournalZone = (typeof JournalZone)[keyof typeof JournalZone];

export const JournalZones = {
  [JournalZone.Adr]: { extensions: ['.md'] },
  [JournalZone.Plans]: { extensions: ['.md', '.yaml'] },
  [JournalZone.Specs]: { extensions: ['.md'] },
  [JournalZone.Spikes]: { extensions: ['.md'] },
} as const satisfies Record<JournalZone, { readonly extensions: readonly string[] }>;

export const JournalMonths = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export type JournalMonth = (typeof JournalMonths)[number];

export const JournalEntryName = new RegExp(
  `^([a-z0-9]+(?:-[a-z0-9]+)*)-(${JournalMonths.join('|')})(0[1-9]|[12][0-9]|3[01])(20[0-9]{2})$`,
);

export const JournalSubjectOpening = /^[a-z]/;

export const JournalSubjectSuffixes = ['design', 'plan', 'spec'] as const;

export const JournalExemptNames: ReadonlySet<string> = new Set(['README.md', 'index.md']);

export const JournalExemptDirectories: ReadonlySet<string> = new Set(['imports']);

export const PlanFolderDirectory = Object.freeze({
  Architecture: 'architecture',
  Phases: 'phases',
  Research: 'research',
} as const);

export type PlanFolderDirectory = (typeof PlanFolderDirectory)[keyof typeof PlanFolderDirectory];

export const PlanFolderFiles: ReadonlySet<string> = new Set(
  Object.values(PlanParts).map(part => part.file),
);

export const PlanPhasePageName = /^\d{2}(?:-\d+)?-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;

export const PlanArchitecturePageName = /^[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;

export const JournalNamingFindingKind = Object.freeze({
  DuplicateEntry: 'duplicate-entry',
  EntryDate: 'entry-date',
  EntryExtension: 'entry-extension',
  EntryName: 'entry-name',
  EntrySubjectOpening: 'entry-subject-opening',
  EntrySubjectSuffix: 'entry-subject-suffix',
  PhasePageName: 'phase-page-name',
  PlanPart: 'plan-part',
  ResearchPageName: 'research-page-name',
  StaleGrandfathered: 'stale-grandfathered',
} as const);

export type JournalNamingFindingKind =
  (typeof JournalNamingFindingKind)[keyof typeof JournalNamingFindingKind];

export const JournalNamingFindingKinds = {
  [JournalNamingFindingKind.DuplicateEntry]: {
    description: 'shares its name with another entry of the zone, ignoring case',
  },
  [JournalNamingFindingKind.EntryDate]: {
    description: 'is dated with a day that is not on the calendar',
  },
  [JournalNamingFindingKind.EntryExtension]: {
    description: 'is a file of a kind the zone does not hold',
  },
  [JournalNamingFindingKind.EntryName]: {
    description: 'is not named <subject>-<Mon><DD><YYYY>, as in post-merge-checks-Oct102026',
  },
  [JournalNamingFindingKind.EntrySubjectOpening]: {
    description: 'has a subject that opens on a digit rather than a letter',
  },
  [JournalNamingFindingKind.EntrySubjectSuffix]: {
    description: `has a subject that ends in -${JournalSubjectSuffixes.join(', -')}`,
  },
  [JournalNamingFindingKind.PhasePageName]: {
    description: 'is not a phase page named NN-<slug>.md or NN-M-<slug>.md',
  },
  [JournalNamingFindingKind.PlanPart]: {
    description: 'is not a part a plan folder holds, under the name the part takes',
  },
  [JournalNamingFindingKind.ResearchPageName]: {
    description: 'is not a research page named <subject>-<Mon><DD><YYYY>.md',
  },
  [JournalNamingFindingKind.StaleGrandfathered]: {
    description: 'is listed as grandfathered and no longer exists, so its line is removed',
  },
} as const satisfies Record<JournalNamingFindingKind, { readonly description: string }>;
