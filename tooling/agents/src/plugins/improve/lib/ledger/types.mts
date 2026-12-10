import type { Statuses } from './constants.mts';
import type { FocusSettings, SettingsFocusArea } from '../focus-areas/types.mts';
import type { PathPart } from '../formats/types.mts';
import type { DocumentKind, FindingKind, Severity } from '../schema/constants.mts';
import type {
  ContextFor,
  Details,
  DocumentFor,
  Finding,
  HistoryEntry,
  Option,
} from '../schema/types.mts';

export type Status = (typeof Statuses)[number];

type EntryBase<K extends DocumentKind> = {
  readonly context: ContextFor[K];
  readonly file: string;
  readonly findings: Finding[];
  readonly kind: K;
  readonly rel: string;
  readonly text: null | string;
};

export type UsableEntry<K extends DocumentKind = DocumentKind> = EntryBase<K> & {
  readonly document: DocumentFor[K];
  readonly text: string;
  readonly usable: true;
};

export type UnusableEntry<K extends DocumentKind = DocumentKind> = EntryBase<K> & {
  readonly document: unknown;
  readonly usable: false;
};

export type LoadedEntry<K extends DocumentKind = DocumentKind> = UnusableEntry<K> | UsableEntry<K>;

export type ConfigEntry = LoadedEntry<'config'>;

export type FocusEntry = LoadedEntry<'focus'>;

export type ObservationEntry = LoadedEntry<'observation'>;

export type SessionEntry = LoadedEntry<'session'>;

export type LedgerFocusArea = {
  readonly definition?: never;
  readonly entry: FocusEntry | null;
  readonly file: string;
  readonly id: string;
  readonly rel?: never;
  readonly source: 'ledger';
};

export type FocusAreaSlot = LedgerFocusArea | SettingsFocusArea;

export type UsableArea =
  | (LedgerFocusArea & { readonly entry: UsableEntry<'focus'> })
  | SettingsFocusArea;

export type Ledger = {
  readonly areas: FocusAreaSlot[];
  readonly config: ConfigEntry | null;
  readonly entries: LoadedEntry[];
  readonly findings: Finding[];
  readonly observations: ObservationEntry[];
  readonly root: string;
  readonly sessions: SessionEntry[];
  readonly suppressedAreas: ReadonlySet<string>;
};

export interface ScanLedgerOptions {
  readonly files?: null | readonly string[];
}

export interface ApplyRepairsOptions {
  readonly now: Date;
  readonly settings?: FocusSettings;
}

export type SaveResult = {
  readonly findings: Finding[];
  readonly ok: boolean;
};

/**
 * Defines a document to save and the file and kind it is saved as.
 */
export interface SavedDocument {
  readonly document: unknown;
  readonly file: string;
  readonly kind: DocumentKind;
}

/**
 * Defines a document to move from one file to another and the kind it is saved as.
 */
export interface MovedDocument {
  readonly document: unknown;
  readonly from: string;
  readonly kind: DocumentKind;
  readonly to: string;
}

export type SkippedFile = {
  readonly file: string;
  readonly findings: string[];
};

export type LocatedLedger =
  | {
      readonly checkout: string;
      readonly ok: true;
      readonly reason?: never;
      readonly root: string;
      readonly workTree: string;
    }
  | {
      readonly checkout?: never;
      readonly ok: false;
      readonly reason: 'not-a-repository';
      readonly root?: never;
      readonly workTree?: never;
    };

export interface HistoryEntryInput {
  readonly branch?: null | string;
  readonly details?: Details;
  readonly mainCommit?: null | string;
  readonly now: Date;
  readonly pr?: null | number | string;
  readonly session: string;
}

export interface NewObservationInput {
  readonly description?: string;
  readonly focus: string;
  readonly id: string;
  readonly notes?: string;
  readonly now: Date;
  readonly options?: Option[];
  readonly related?: string[];
  readonly sighting: HistoryEntry;
  readonly title: string;
}

export type RepairName = 'default' | 'drop' | 'quarantine' | 'set';

export type Repair =
  | {
      readonly area: string;
      readonly description: string;
      readonly name: 'default';
      readonly op: 'create-focus';
      readonly parts: PathPart[];
      readonly value?: never;
    }
  | {
      readonly area?: never;
      readonly description: string;
      readonly name: 'default';
      readonly op: 'create-config';
      readonly parts: PathPart[];
      readonly value?: never;
    }
  | {
      readonly area?: never;
      readonly description: string;
      readonly name: 'default';
      readonly op: 'sort-history';
      readonly parts: PathPart[];
      readonly value?: never;
    }
  | {
      readonly area?: never;
      readonly description: string;
      readonly name: 'default' | 'set';
      readonly op: 'set';
      readonly parts: PathPart[];
      readonly value?: unknown;
    }
  | {
      readonly area?: never;
      readonly description: string;
      readonly name: 'drop';
      readonly op: 'delete';
      readonly parts: PathPart[];
      readonly value?: never;
    }
  | {
      readonly area?: never;
      readonly description: string;
      readonly name: 'quarantine';
      readonly op: 'quarantine';
      readonly parts: PathPart[];
      readonly value?: never;
    };

export type ScannedFinding = Finding & { readonly repairs: Repair[] };

export type PublicFinding = {
  readonly code: string;
  readonly column?: null | number;
  readonly field: string;
  readonly file: string;
  readonly id: string;
  readonly kind: FindingKind;
  readonly line?: null | number;
  readonly message: string;
  readonly repairs: { readonly description: string; readonly name: RepairName }[];
  readonly severity: Severity;
};

export type RepairChoice =
  | { readonly findingId: string; readonly name: 'set'; readonly raw: string }
  | {
      readonly findingId: string;
      readonly name: Exclude<RepairName, 'set'>;
      readonly raw: undefined;
    };

export type RepairPick = RepairChoice & {
  readonly finding: ScannedFinding;
  readonly repair: Repair;
};

export type RepairOutcome = {
  readonly finding?: ScannedFinding;
  readonly findingId: string;
  readonly message: string;
  readonly name: RepairName;
  readonly ok: boolean;
  readonly raw: string | undefined;
  readonly repair?: Repair;
};

export type ParsedRepairChoice =
  | (RepairChoice & { readonly message?: never; readonly ok: true })
  | {
      readonly findingId?: never;
      readonly message: string;
      readonly name?: never;
      readonly ok: false;
      readonly raw?: never;
    };

export type RepairResult = {
  readonly file: string | undefined;
  readonly findingId: string;
  readonly message: string;
  readonly name: RepairName;
  readonly ok: boolean;
  readonly raw: string | undefined;
};

export type AppliedRepairs = {
  readonly remaining: ScannedFinding[];
  readonly results: RepairResult[];
};
