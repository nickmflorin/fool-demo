import type { FocusDefinition } from '../focus-areas/types.mts';
import type { Ledger, SessionEntry, UnusableEntry } from '../ledger/types.mts';
import type {
  Candidate,
  Observation,
  RaiseSetting,
  SessionFile,
  SettingName,
  Settings,
} from '../schema/types.mts';

export type CandidateErrorCode = 'focus' | 'invalid' | 'match' | 'promoted';

export type SessionRead = {
  readonly entry: null | SessionEntry;
  readonly file: string;
};

export type EndedSession =
  | {
      readonly entry: UnusableEntry<'session'>;
      readonly file: string;
      readonly state: 'corrupted';
      readonly unhandled: null;
    }
  | {
      readonly entry?: never;
      readonly file: string;
      readonly state: 'deleted' | 'missing';
      readonly unhandled: 0;
    }
  | {
      readonly entry?: never;
      readonly file: string;
      readonly state: 'kept';
      readonly unhandled: number;
    };

/**
 * Defines what the end of a turn does with a session's unraised candidates and finished research:
 * hold the turn on a reason, show a notice, or stay silent and say why.
 */
export type StopDecision =
  | {
      readonly candidateKeys: string[];
      readonly findingIds: string[];
      readonly kind: 'block';
      readonly message?: never;
      readonly reason: string;
      readonly silencedKeys: string[];
      readonly why?: never;
    }
  | {
      readonly candidateKeys: string[];
      readonly findingIds: string[];
      readonly kind: 'notice';
      readonly message: string;
      readonly reason?: never;
      readonly silencedKeys: string[];
      readonly why?: never;
    }
  | {
      readonly candidateKeys?: never;
      readonly findingIds?: never;
      readonly kind: 'silent';
      readonly message?: never;
      readonly reason?: never;
      readonly silencedKeys: string[];
      readonly why: 'nothing-to-raise' | 'silent' | 'stop-hook-active';
    };

export interface NewSessionInput {
  readonly cwd: string;
  readonly now: Date;
  readonly sessionId: string;
  readonly settings: Settings;
}

export interface PromoteCandidateInput {
  readonly branch: null | string;
  readonly candidate: Candidate;
  readonly ledger: Ledger;
  readonly mainCommit: null | string;
  readonly now: Date;
  readonly root: string;
  readonly sessionId: string;
}

export interface RaisedItems {
  readonly findings: readonly Observation[];
  readonly fresh: readonly Candidate[];
  readonly regressed: readonly string[];
  readonly repeated: readonly Candidate[];
  readonly repeatLines: readonly string[];
}

export interface StopDecisionInput {
  readonly fallbackRaise: RaiseSetting;
  readonly findings: readonly Observation[];
  readonly observations: readonly Observation[];
  readonly sessionDocument: null | SessionFile;
  readonly sessionId: string;
  readonly stopHookActive: boolean;
  readonly suppressedAreas: ReadonlySet<string>;
}

export interface RenderProtocolInput {
  readonly areas: readonly FocusDefinition[];
  readonly cli: string;
  readonly sessionId: string;
}

export type SettingInputs = Readonly<Partial<Record<SettingName, unknown>>>;
