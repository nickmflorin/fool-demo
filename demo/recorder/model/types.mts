import type { Result } from '@tooling/lib/errors';

import type { RunEventSource } from './constants.mts';
import type {
  ActivityRecordSchema,
  CodeEventRecordBodySchema,
  RecordingMarkerSchema,
  RunEventBodySchema,
  RunEventEnvelopeSchema,
  RunGitHubSnapshotSchema,
} from './schemas.mts';
import type { RunStation } from '../config/run-recording.mts';
import type { z } from 'zod';

export type ActivityRecord = z.infer<typeof ActivityRecordSchema>;

export type CodeEventRecordBody = z.infer<typeof CodeEventRecordBodySchema>;

export type RecordingMarker = z.infer<typeof RecordingMarkerSchema>;

export type RunEventBody = z.infer<typeof RunEventBodySchema>;

export type RunEvent = RunEventBody & z.infer<typeof RunEventEnvelopeSchema>;

export type RunGitHubSnapshot = z.infer<typeof RunGitHubSnapshotSchema>;

/**
 * Defines an event the recorder derived, before the log numbers it.
 */
export interface DerivedRunEvent {
  readonly at: string;
  readonly body: RunEventBody;
  readonly source: RunEventSource;
}

/**
 * Defines the result of one step of a derivation: the events it produced and the state after it.
 */
export interface RunStep<State> {
  readonly events: readonly DerivedRunEvent[];
  readonly next: State;
}

/**
 * Defines where a run's recording is kept.
 */
export interface RunRecordingLocation {
  readonly primaryCheckoutRoot: string;
}

/**
 * Defines the activity records read from an offset of the activity log, and the offset after them.
 */
export interface ActivityRead {
  readonly offset: number;
  readonly records: readonly ActivityRecord[];
}

/**
 * Defines what one append to a run's log wrote and left out.
 */
export interface RunLogAppend {
  /**
   * The kind of each event left out, with what its shape got wrong.
   */
  readonly refused: readonly string[];
  readonly written: number;
}

/**
 * Defines what an agent's transcript gained since an offset.
 */
export interface TranscriptGain {
  readonly offset: number;
  /**
   * The first line of the last text the agent wrote, or null where it wrote none.
   */
  readonly said: null | string;
  /**
   * The tokens of each model request the transcript gained, keyed by the request's message id.
   */
  readonly usage: ReadonlyMap<string, number>;
}

/**
 * Defines the tokens and the text a run's derivation takes from one agent's transcript.
 */
export interface AgentTranscriptGain extends Pick<TranscriptGain, 'said' | 'usage'> {
  readonly agentId: string;
  readonly at: string;
}

/**
 * Defines one agent of a run as the derivation follows it.
 */
export interface RunAgent {
  readonly agentId: string;
  readonly agentType: string;
  readonly cwd: null | string;
  readonly hasFailedCheck: boolean;
  readonly heldFiles: readonly string[];
  readonly hooksFired: number;
  readonly isFinished: boolean;
  readonly issue: null | number;
  /**
   * The last model request counted into the agent's tokens, which a transcript repeats on each
   * line of the request's answer.
   */
  readonly lastRequest: null | { readonly id: string; readonly tokens: number };
  readonly launchedAt: string;
  readonly progress: number;
  readonly pullRequest: null | number;
  readonly rulesRead: number;
  readonly session: string;
  readonly station: null | RunStation;
  readonly tokens: number;
  readonly toolCalls: number;
  readonly transcript: null | string;
}

/**
 * Defines a launch of an agent the session asked for and the harness has not started yet.
 */
export interface PendingLaunch {
  readonly agentType: string;
  readonly description: string;
  readonly model: null | string;
  readonly prompt: string;
}

/**
 * Defines the agents, the launches and the event bodies one step of a run's derivation builds up
 * before it settles into the next state.
 */
export interface RunDraft {
  readonly agents: Map<string, RunAgent>;
  readonly bodies: RunEventBody[];
  readonly pending: PendingLaunch[];
}

/**
 * Defines the counts a metrics event carries.
 */
export interface RunCounts {
  readonly hooksFired: number;
  readonly rulesRead: number;
  readonly tokens: number;
  readonly toolCalls: number;
}

/**
 * Defines what a run's first event says of the run.
 */
export interface RunOpening {
  readonly agentCap: number;
  readonly product: string;
  readonly scenario: string;
  readonly session: string;
  readonly teammate: string;
  readonly you: string;
}

/**
 * Defines the read of GitHub a run's recorder asks for.
 */
export interface IRunGitHub {
  readRunSnapshot(): Result<RunGitHubSnapshot, Error>;
}
