import type {
  ActionNames,
  CandidateRelations,
  DocumentKind,
  FindingKind,
  FocusStatuses,
  ObservationKinds,
  ResearchStates,
  ResolutionKinds,
  ResolutionSources,
  SettingValues,
  Severity,
  TrackingKinds,
} from './constants.mts';
import type { JsonValue, PathPart } from '../formats/types.mts';

export type ActionName = (typeof ActionNames)[number];

export type FocusStatus = (typeof FocusStatuses)[number];

export type ObservationKind = (typeof ObservationKinds)[number];

export type ResearchState = (typeof ResearchStates)[number];

export type ResolutionKind = (typeof ResolutionKinds)[number];

export type ResolutionSource = (typeof ResolutionSources)[number];

export type TrackingKind = (typeof TrackingKinds)[number];

export type CandidateRelation = (typeof CandidateRelations)[number];

export type SettingName = keyof typeof SettingValues;

export type Settings = { -readonly [K in SettingName]: (typeof SettingValues)[K][number] };

export type RaiseSetting = Settings['raise'];

export type Actions = Record<ActionName, null | string>;

export type Config = {
  readonly actions: Actions;
  readonly created: string;
  sightingWindowMinutes?: number;
  tracker: null | string;
  readonly version: 1;
};

/**
 * Defines a focus area's trigger, which names either a skill or an MCP tool and never both.
 *
 * A skill is matched both when the Skill tool runs it and when the developer types it as a slash
 * command, because Claude Code runs a typed slash command without passing it through the Skill
 * tool.
 */
export type FocusTrigger =
  | { readonly skill: string; readonly tool?: never }
  | { readonly skill?: never; readonly tool: string };

export type FocusArea = {
  readonly created: string;
  examples: string[];
  readonly id: string;
  readonly name: string;
  readonly not: string;
  readonly status: FocusStatus;
  readonly triggers?: FocusTrigger[];
  readonly watch: string;
};

export type Option = {
  readonly id: string;
  readonly recommended: boolean;
  readonly summary: string;
  readonly touches: string[];
};

export type Tracking = {
  readonly at: string;
  readonly kind: TrackingKind;
  readonly ref: string;
  readonly url?: null | string;
};

/**
 * Defines the disposition that suppresses an observation, the one kind that carries `record` and a
 * required `until`.
 */
export type SuppressDisposition = {
  readonly at: string;
  readonly kind: 'suppress';
  /**
   * Whether new sightings are still recorded without being raised, rather than discarded.
   */
  readonly record: boolean;
  readonly session: string;
  /**
   * The last date the suppress holds, as `YYYY-MM-DD`, or `never`.
   */
  readonly until: string;
};

export type Disposition =
  | SuppressDisposition
  | {
      readonly at: string;
      readonly kind: Exclude<ObservationKind, 'suppress'>;
      readonly record?: never;
      readonly session: string;
      readonly until?: null;
    };

export type Research = {
  readonly agent: null | string;
  readonly completed: null | string;
  readonly raised: boolean;
  readonly started: string;
  readonly state: ResearchState;
};

export type Resolution = {
  readonly at: string;
  readonly commit?: null | string;
  readonly kind: ResolutionKind;
  readonly pr?: null | string;
  readonly source: ResolutionSource;
};

export type Details = Record<string, unknown>;

export type HistoryEntry = {
  at: string;
  readonly branch: null | string;
  count: number;
  details: Details;
  lastSeen: string;
  readonly mainCommit: null | string;
  pr?: null | string;
  readonly session: string;
};

export type Observation = {
  readonly created: string;
  readonly description: string;
  disposition?: Disposition;
  readonly focus: string;
  history: HistoryEntry[];
  readonly id: string;
  mergedFrom: string[];
  notes?: string;
  options: Option[];
  related: string[];
  research?: Research;
  resolution?: Resolution;
  readonly title: string;
  tracking: Tracking[];
  updated: string;
};

export type DraftObservation = Omit<Observation, 'description'> & { readonly description?: string };

export type CandidateIssue = {
  readonly ref: string;
  /**
   * The issue's url, absent or null when the entry it comes from carries none.
   */
  readonly url?: null | string;
};

export type Candidate = {
  readonly description?: string;
  readonly details?: Details;
  readonly focus: null | string;
  readonly handled: boolean;
  readonly issue?: CandidateIssue;
  readonly key: string;
  readonly match: null | string;
  readonly observation: null | string;
  readonly options: Option[];
  readonly raised: boolean;
  readonly relation?: CandidateRelation;
  readonly slug?: string;
  readonly staged: string;
  readonly title: string;
};

export type SessionFile = {
  readonly candidates: Candidate[];
  readonly cwd: string;
  /**
   * The instant the session ended, absent while the session may still be running.
   */
  readonly ended?: string;
  readonly session: string;
  readonly settings: Settings;
  readonly started: string;
};

export type DocumentFor = {
  config: Config;
  focus: FocusArea;
  observation: Observation;
  session: SessionFile;
};

export type LedgerDocument = DocumentFor[DocumentKind];

export type DocumentContext = {
  readonly dir?: string;
  readonly name?: string;
};

export type NamedContext = DocumentContext & { readonly name: string };

export type ObservationContext = {
  readonly dir: string;
  readonly name: string;
};

export type ContextFor = {
  readonly config: DocumentContext;
  readonly focus: NamedContext;
  readonly observation: ObservationContext;
  readonly session: NamedContext;
};

export type FindingFacts = {
  readonly area?: string;
  readonly column?: null | number;
  readonly creatable?: boolean;
  readonly defaultValue?: unknown;
  docKind?: DocumentKind;
  readonly droppable?: PathPart[];
  readonly hasDefault?: boolean;
  readonly inList?: boolean;
  readonly line?: null | number;
  readonly nullable?: boolean;
  readonly repairable?: boolean;
  readonly required?: boolean;
  readonly sortable?: boolean;
};

export interface FindingInput extends FindingFacts {
  readonly code: string;
  readonly file: string;
  readonly kind: FindingKind;
  readonly message: string;
  readonly parts?: PathPart[];
  readonly severity?: Severity;
}

export type Finding = FindingFacts & {
  readonly code: string;
  readonly field: string;
  readonly file: string;
  readonly id: string;
  readonly kind: FindingKind;
  readonly message: string;
  readonly parts: PathPart[];
  readonly severity: Severity;
};

export interface LedgerScan {
  readonly areaIds: ReadonlySet<string>;
  readonly observations: readonly {
    readonly context: ObservationContext;
    readonly document: unknown;
    readonly rel: string;
  }[];
  readonly sessions: readonly { readonly document: unknown; readonly rel: string }[];
}

export interface ValidateDocumentOptions {
  readonly context?: DocumentContext;
  readonly file: string;
}

export interface ValidateSettingsFocusEntryOptions {
  readonly file: string;
  readonly parts: PathPart[];
}

export type DefaultFactory = (context: DocumentContext) => unknown;

type SpecBase = {
  readonly default?: DefaultFactory | JsonValue;
  readonly flow?: boolean;
  readonly nullable?: boolean;
  readonly required?: boolean;
};

export type StringSpec = SpecBase & {
  readonly enum?: readonly string[];
  readonly maxLength?: number;
  readonly minLength?: number;
  readonly pattern?: RegExp;
  readonly type: 'string';
};

export type IntegerSpec = SpecBase & {
  readonly enum?: readonly number[];
  readonly minimum?: number;
  readonly type: 'integer';
};

export type ScalarSpec = SpecBase & {
  readonly type: 'boolean' | 'open-map' | 'timestamp' | 'until';
};

export type ListSpec = SpecBase & { readonly items: FieldSpec; readonly type: 'list' };

export type MapSpec = SpecBase & {
  readonly fields: Record<string, FieldSpec>;
  readonly type: 'map';
};

export type FieldSpec = IntegerSpec | ListSpec | MapSpec | ScalarSpec | StringSpec;

export type CoercedValue =
  | { readonly message: string; readonly ok: false; readonly value?: never }
  | { readonly message?: never; readonly ok: true; readonly value: unknown };
