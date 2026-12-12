import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { exitStatusOf } from '@larder/node-lib/cli';
import { stdout } from '@larder/node-lib/output/stdout';
import { Paths } from '@tooling/monorepo/config/paths';
import { BranchCoordination, PullRequestStatusBoard } from '@tooling/monorepo/model';

import type { RecordArguments, RecordEnvironment } from './types.mts';
import type { ActivityRecord, DerivedRunEvent, RunStep } from '../model/index.mts';

import { RecorderIntervalsMs } from '../config/run-recording.mts';
import {
  ActivityLog,
  ActivityPhase,
  ActivityRecordType,
  RecordedRun,
  RuleTitles,
  RunLog,
  RunSurroundings,
  TranscriptTail,
} from '../model/index.mts';

import { parseRecordArguments } from './arguments.mts';
import { RecordAction, RunLogStampFormat } from './constants.mts';

type Source = keyof typeof RecorderIntervalsMs;

const BranchCoordinationDirectory = join(Paths.store.data.path, 'branch-coordination');

/**
 * Lists the branches that have coordination files under a primary checkout.
 */
const branchesAt = (primaryCheckoutRoot: string): readonly string[] => {
  const directory = join(primaryCheckoutRoot, BranchCoordinationDirectory);
  return existsSync(directory)
    ? readdirSync(directory, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => decodeURIComponent(entry.name))
    : [];
};

/**
 * Defines what a recording in progress has read and written so far.
 */
interface RecordingState {
  /**
   * The session that conducts the run, or null until a hook reports one.
   */
  conductor: null | string;
  /**
   * Why the log could not be written, or null while every write has landed.
   */
  failure: null | string;
  /**
   * Whether the run's first event is written, which every other event waits for.
   */
  isOpen: boolean;
  offset: number;
  run: RecordedRun;
  surroundings: RunSurroundings;
  written: number;
}

type EndingRecord = Extract<
  ActivityRecord,
  { type: typeof ActivityRecordType.Agent | typeof ActivityRecordType.Session }
>;

const isEnding = (record: ActivityRecord): record is EndingRecord =>
  (record.type === ActivityRecordType.Agent && record.phase === ActivityPhase.Stop) ||
  (record.type === ActivityRecordType.Session && record.phase === ActivityPhase.End);

/**
 * Records a run until the recording is stopped: it turns what the hooks appended, what the agents'
 * transcripts gained and what changed around them into events, and writes each to the run's log.
 *
 * The run's first event waits for the session that conducts it, which is the one the command named
 * or else the first a hook reports, so every event read before it is held and written after it.
 */
const record = async (
  { agentCap, out, product, scenario, session, teammate }: RecordArguments,
  { github, isAlive, now, pid, primaryCheckoutRoot, readSessions, signal, wait }: RecordEnvironment,
): Promise<number> => {
  const activity = ActivityLog.at({ primaryCheckoutRoot });
  const running = activity.marker;
  if (running !== null && isAlive(running.pid)) {
    stdout.error(`record: a recording is already in progress, writing ${running.log}`);
    return 1;
  }
  const startedAt = now();
  const created = RunLog.create(
    out ??
      join(activity.runsDirectory, `${scenario}-${startedAt.toFormat(RunLogStampFormat)}.jsonl`),
  );
  if (created.error !== undefined) {
    stdout.error(`record: ${created.error.message}`);
    return 1;
  }
  const log = created.data;
  const begun = activity.begin({ log: log.path, pid, startedAt: startedAt.toISO() });
  if (begun.error !== undefined) {
    stdout.error(`record: ${begun.error.message}`);
    return 1;
  }
  stdout.write(`recording to ${log.path}`);

  const viewer = github.readRunSnapshot().data?.viewer ?? '';
  const lastRead = new Map<Source, number>();
  const transcriptOffsets = new Map<string, number>();
  const held: DerivedRunEvent[] = [];
  const state: RecordingState = {
    conductor: session,
    failure: null,
    isOpen: false,
    offset: 0,
    run: RecordedRun.starting(RuleTitles.at(primaryCheckoutRoot)),
    surroundings: RunSurroundings.starting(startedAt),
    written: 0,
  };

  const write = (events: readonly DerivedRunEvent[]): void => {
    if (!state.isOpen) {
      held.push(...events);
      return;
    }
    const appended = log.append(events, state.written);
    if (appended.error === undefined) {
      state.written += appended.data.written;
      for (const refusal of appended.data.refused) {
        stdout.error(`record: left out an event the dashboard would not read: ${refusal}`);
      }
    } else {
      state.failure = appended.error.message;
    }
  };

  const open = (conductedBy: string): void => {
    state.conductor = conductedBy;
    state.isOpen = true;
    write([
      RecordedRun.opening(
        { agentCap, product, scenario, session: conductedBy, teammate, you: viewer },
        startedAt,
      ),
      ...held.splice(0),
    ]);
  };

  const follow = ({ events, next }: RunStep<RecordedRun>): void => {
    state.run = next;
    write(events);
  };

  const look = ({ events, next }: RunStep<RunSurroundings>): void => {
    state.surroundings = next;
    write(events);
  };

  const isDue = (source: Source, at: number): boolean => {
    if (at - (lastRead.get(source) ?? 0) < RecorderIntervalsMs[source]) {
      return false;
    }
    lastRead.set(source, at);
    return true;
  };

  const hear = (agentId: string, at: string): void => {
    const agent = state.run.agents.find(candidate => candidate.agentId === agentId);
    if (agent === undefined || agent.transcript === null) {
      return;
    }
    const gain = TranscriptTail.at(agent.transcript).gainFrom(transcriptOffsets.get(agentId) ?? 0);
    transcriptOffsets.set(agentId, gain.offset);
    if (gain.said !== null || gain.usage.size > 0) {
      follow(state.run.hearing({ agentId, at, said: gain.said, usage: gain.usage }));
    }
  };

  const take = (): void => {
    const read = activity.readFrom(state.offset);
    state.offset = read.offset;
    for (const taken of read.records) {
      if (!state.isOpen && 'session' in taken) {
        open(taken.session);
      }
      if (isEnding(taken)) {
        hear(taken.agentId ?? taken.session, taken.at);
      }
      follow(state.run.taking(taken));
    }
  };

  if (session !== null) {
    open(session);
  }
  while (!signal.aborted && activity.isRecording && state.failure === null) {
    const moment = now();
    const at = moment.toISO();
    const millis = moment.toMillis();
    take();
    for (const agent of state.run.agents.filter(candidate => !candidate.isFinished)) {
      hear(agent.agentId, at);
    }
    if (isDue('metrics', millis)) {
      follow(state.run.counting(at));
    }
    if (isDue('board', millis)) {
      if (state.conductor !== null) {
        const board = PullRequestStatusBoard.at({
          primaryCheckoutRoot,
          sessionId: state.conductor,
        });
        look(state.surroundings.seeingBoard(board.read().data ?? []));
      }
      for (const branch of branchesAt(primaryCheckoutRoot)) {
        const ledger = BranchCoordination.readingAt({ branch, primaryCheckoutRoot });
        look(state.surroundings.seeingLedger(branch, ledger.events()));
      }
    }
    if (isDue('sessions', millis)) {
      look(state.surroundings.seeingSessions(readSessions(), at));
    }
    if (isDue('github', millis)) {
      const snapshot = github.readRunSnapshot();
      if (snapshot.data !== undefined) {
        look(state.surroundings.seeingGitHub(snapshot.data, at));
      }
    }
    await wait(RecorderIntervalsMs.activity);
  }

  const endedAt = now().toISO();
  take();
  if (!state.isOpen) {
    open('');
  }
  for (const agent of state.run.agents.filter(candidate => !candidate.isFinished)) {
    hear(agent.agentId, endedAt);
  }
  follow(state.run.counting(endedAt));
  follow(state.run.closing(endedAt));
  activity.end();
  if (state.failure !== null) {
    stdout.error(`record: ${state.failure}`);
    return 1;
  }
  stdout.write(`recorded ${String(state.written)} events to ${log.path}`);
  return 0;
};

/**
 * Runs, stops or reports a recording.
 *
 * @param {readonly string[]} argv The command's arguments, without the node binary and the script.
 * @param {RecordEnvironment} environment What the command reads the run and its surroundings with.
 *
 * @returns {Promise<number>} The exit status: 0 on success, and nonzero on a usage error, a
 *   recording already in progress or a log that could not be written.
 */
export const main = async (
  argv: readonly string[],
  environment: RecordEnvironment,
): Promise<number> => {
  const parsed = parseRecordArguments(argv);
  if (parsed.error !== undefined) {
    return exitStatusOf(parsed.error, {
      error: text => stdout.error(text),
      out: text => stdout.write(text),
    });
  }
  const activity = ActivityLog.at({ primaryCheckoutRoot: environment.primaryCheckoutRoot });
  const marker = activity.marker;
  switch (parsed.data.action) {
    case RecordAction.Run:
      return record(parsed.data, environment);
    case RecordAction.Status: {
      // A marker whose process has gone is a recording that was killed, not one in progress.
      const recording = marker !== null && environment.isAlive(marker.pid);
      stdout.write(
        parsed.data.json
          ? JSON.stringify({
              kind: 'record.status',
              log: marker?.log ?? null,
              recording,
              startedAt: marker?.startedAt ?? null,
            })
          : marker === null
            ? 'no recording is in progress'
            : recording
              ? `recording to ${marker.log} since ${marker.startedAt}`
              : `no recording is in progress; the last one, to ${marker.log}, was not stopped cleanly`,
      );
      return 0;
    }
    case RecordAction.Stop:
      activity.end();
      stdout.write(
        marker === null ? 'no recording is in progress' : `stopping the recording to ${marker.log}`,
      );
      return 0;
  }
};
