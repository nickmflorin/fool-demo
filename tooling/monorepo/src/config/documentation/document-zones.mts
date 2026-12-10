import { JournalDirectory, JournalZone } from '../journal.mts';

/**
 * Defines the extensions of the text files the zone check reads for references to the journal,
 * whichever zone a file sits in.
 */
export const ZoneTextExtensions: ReadonlySet<string> = new Set([
  '.cjs',
  '.example',
  '.js',
  '.json',
  '.md',
  '.mjs',
  '.mts',
  '.py',
  '.rs',
  '.sh',
  '.svg',
  '.toml',
  '.ts',
  '.tsx',
  '.txt',
  '.yaml',
  '.yml',
]);

/**
 * Defines the file extensions of the diagrams a wiki page is expected to embed.
 */
export const DiagramExtensions: ReadonlySet<string> = new Set(['.png', '.svg']);

/**
 * Defines the directories and files, anywhere in the repository, whose text may name a journal path
 * of any depth.
 */
export const JournalPathExemptDirectories: readonly string[] = [
  'docs/wiki/practices/documentation/design-documents/',
  '.rule-library/documentation/design-documents/',
  '.github/instructions/documentation/design-documents/',
  '.rule-cards/documentation/design-documents/',
  '.claude/skills/docs-',
  '.claude/skills/wrapping-strings/',
  '.github/instructions/architecture/',
  '.github/instructions/documentation/',
  '.rule-library/architecture/',
  '.rule-library/documentation/',
  '.rule-library/review-focus/',
];

/**
 * Defines the directories and files, anywhere in the repository, whose text may name the journal
 * zone or one kind folder of it, but no path deeper than that.
 */
export const JournalZoneNamingDirectories: readonly string[] = [
  'docs/wiki/practices/',
  'docs/wiki/reference/ai/',
  '.rule-library/',
  '.github/instructions/',
  '.rule-cards/',
  '.claude/',
  'CLAUDE.md',
  'AGENTS.md',
  'README.md',
  'docs/index.md',
  'CONTRIBUTING.md',
];

/**
 * Defines the paths the zone check does not read, because they operate on the journal itself or
 * cannot be edited, as landed API migrations cannot.
 */
export const JournalOperatingPaths: readonly string[] = [
  'tooling/',
  '.claude/rules/',
  '.claude/settings.json',
  '.husky/',
  '.gitattributes',
  '.github/workflows/',
  'cspell.config.mts',
  'context-budget.ledger.yaml',
  'services/api/src/migrations/',
];

/**
 * Defines the matcher for the tail a journal path writes after the zone directory where it reaches
 * no deeper than one kind folder, a wildcard or a placeholder standing for one included.
 */
export const JournalZoneShallowTail = new RegExp(
  `^(?:(?:${Object.values(JournalZone).join('|')})\\/?)?(?:\\*\\*|\\*|<[^>]*>)?$`,
);

/**
 * Defines the ways a file can break the separation between the journal and the rest of the
 * repository.
 */
export const ZoneSeparationFindingKind = Object.freeze({
  DiagramNotEmbedded: 'diagram-not-embedded',
  LinksJournal: 'links-journal',
  NamesJournalPath: 'names-journal-path',
} as const);

export type ZoneSeparationFindingKind =
  (typeof ZoneSeparationFindingKind)[keyof typeof ZoneSeparationFindingKind];

/**
 * Defines, for each kind of zone separation finding, the heading of the zone rule's section it
 * breaks and the description the report prints.
 */
export const ZoneSeparationFindingKinds = {
  [ZoneSeparationFindingKind.DiagramNotEmbedded]: {
    description: 'is a diagram that no wiki page embeds as an image',
    section: 'Every Wiki Diagram Is Embedded',
  },
  [ZoneSeparationFindingKind.LinksJournal]: {
    description:
      `links or points at a path under ${JournalDirectory}, ` + 'which nothing outside it does',
    section: 'Nothing Outside the Journal References It',
  },
  [ZoneSeparationFindingKind.NamesJournalPath]: {
    description: `names a path under ${JournalDirectory} deeper than the zone or one kind folder`,
    section: 'Nothing Outside the Journal References It',
  },
} as const satisfies Record<
  ZoneSeparationFindingKind,
  { readonly description: string; readonly section: string }
>;
