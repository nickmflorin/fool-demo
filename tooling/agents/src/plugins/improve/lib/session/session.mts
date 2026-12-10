import fs from 'node:fs';

import type {
  CandidateErrorCode,
  EndedSession,
  NewSessionInput,
  PromoteCandidateInput,
  RaisedItems,
  RenderProtocolInput,
  SessionRead,
  SettingInputs,
  StopDecision,
  StopDecisionInput,
} from './types.mts';
import type { CommandErrorOptions } from '../cli/types.mts';
import type { FocusDefinition } from '../focus-areas/types.mts';
import type { SavedDocument } from '../ledger/types.mts';
import type { Candidate, Observation, SessionFile, Settings } from '../schema/types.mts';

import { CommandError } from '../cli/command.mts';
import {
  addTracking,
  discardsSightings,
  findObservation,
  foldDetails,
  formatTimestamp,
  historyEntry,
  minutesSince,
  newObservation,
  plainDisposition,
  readEntry,
  recordOccurrence,
  saveDocument,
  sightingInWindow,
  sightingWindowOf,
} from '../ledger/ledger.mts';
import { observationPath, sessionPath } from '../ledger/paths.mts';
import { DefaultSettings, SettingValues } from '../schema/constants.mts';

const SlugSeparators = /[^a-z0-9]+/g;
const EdgeDashes = /^-+|-+$/g;
const CandidateKeyNumber = /^c(\d+)$/;
const SlugMaxLength = 60;

export class CandidateError extends CommandError {
  declare code: CandidateErrorCode;

  constructor(code: CandidateErrorCode, message: string, options?: CommandErrorOptions) {
    super(message, options);
    this.name = 'CandidateError';
    this.code = code;
  }
}

const settingOr = <T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: NoInfer<T>,
): T => allowed.find(member => member === value) ?? fallback;

export const settingsFrom = (values: SettingInputs): Settings => ({
  focus: settingOr(SettingValues.focus, values.focus, DefaultSettings.focus),
  log: settingOr(SettingValues.log, values.log, DefaultSettings.log),
  raise: settingOr(SettingValues.raise, values.raise, DefaultSettings.raise),
});

export const settingsFromEnvironment = (environment: NodeJS.ProcessEnv): Settings =>
  settingsFrom({
    focus: environment.CLAUDE_PLUGIN_OPTION_FOCUS,
    log: environment.CLAUDE_PLUGIN_OPTION_LOG,
    raise: environment.CLAUDE_PLUGIN_OPTION_RAISE,
  });

export const readSession = (root: string, sessionId: string): SessionRead => {
  const file = sessionPath(root, sessionId);
  return { entry: fs.existsSync(file) ? readEntry(root, 'session', file) : null, file };
};

export const newSession = ({ cwd, now, sessionId, settings }: NewSessionInput): SessionFile => ({
  candidates: [],
  cwd,
  session: sessionId,
  settings,
  started: formatTimestamp(now),
});

/**
 * Returns the session file to write when a session id starts again, with its candidates kept, its
 * working directory and settings replaced, and its `ended` marker cleared.
 *
 * SessionStart fires again for a resumed session, and a kept `ended` would make every other session
 * count this live session's candidates as left over from an earlier session.
 */
export const resumeSession = (
  { ended, ...document }: SessionFile,
  { cwd, settings }: Pick<SessionFile, 'cwd' | 'settings'>,
): SessionFile => ({ ...document, cwd, settings });

const keyNumber = (candidate: Pick<Candidate, 'key'>): number =>
  Number(CandidateKeyNumber.exec(candidate.key)?.at(1) ?? 0);

export const nextCandidateKey = (candidates: readonly Pick<Candidate, 'key'>[]): string =>
  `c${candidates.reduce((highest, candidate) => Math.max(highest, keyNumber(candidate)), 0) + 1}`;

export const unhandledCandidates = (document: SessionFile): Candidate[] =>
  document.candidates.filter(candidate => !candidate.handled);

export const uniqueSlug = (base: string, takenIds: ReadonlySet<string>): string => {
  const trimmed = (suffix: number): string =>
    base.slice(0, SlugMaxLength - String(suffix).length - 1).replace(EdgeDashes, '');

  const free = (suffix: number): string => (suffix === 1 ? base : `${trimmed(suffix)}-${suffix}`);
  let suffix = 1;
  while (takenIds.has(free(suffix))) {
    suffix += 1;
  }
  return free(suffix);
};

export const slugFromTitle = (title: string, takenIds: ReadonlySet<string>): string => {
  const words = title.toLowerCase().replace(SlugSeparators, '-').replace(EdgeDashes, '');
  const cut =
    words.length > SlugMaxLength - 3
      ? words.slice(0, SlugMaxLength - 3).replace(EdgeDashes, '')
      : words;
  return uniqueSlug(cut.length >= 3 ? cut : `observation-${cut}`.replace(EdgeDashes, ''), takenIds);
};

export const saveOrThrow = (root: string, { document, file, kind }: SavedDocument): void => {
  const saved = saveDocument(root, kind, file, document);
  if (saved.ok) {
    return;
  }
  const errors = saved.findings.filter(finding => finding.severity === 'error');
  throw new CandidateError(
    'invalid',
    `refused, the result would be invalid: ` +
      `${errors.map(finding => `${finding.field}: ${finding.message}`).join('; ')}`,
  );
};

interface UnrecordedSightingInput {
  readonly folded: boolean;
  readonly id: string;
  readonly minutes: number;
  readonly now: Date;
  readonly stamp: string;
}

/**
 * Builds the notice that a repeat sighting of an observation fell inside the sighting window and
 * was not recorded, saying whether its details were folded into the earlier sighting.
 */
export const unrecordedSightingMessage = ({
  folded,
  id,
  minutes,
  now,
  stamp,
}: UnrecordedSightingInput): string =>
  `not recorded: ${id} was seen in this session ${minutesSince(stamp, now)} minute(s) ago, ` +
  `within the ${minutes}-minute sighting window` +
  (folded ? '; its details were folded into that sighting' : '');

export const promoteCandidate = ({
  branch,
  candidate,
  ledger,
  mainCommit,
  now,
  root,
  sessionId,
}: PromoteCandidateInput): string => {
  if (candidate.observation !== null) {
    throw new CandidateError(
      'promoted',
      `${candidate.key} is already promoted to ${candidate.observation}`,
    );
  }
  const sighting = historyEntry({
    branch,
    details: candidate.details ?? {},
    mainCommit,
    now,
    session: sessionId,
  });
  const coveringIssue = candidate.relation === 'covered' ? candidate.issue : undefined;
  if (candidate.match !== null) {
    const entry = findObservation(ledger, candidate.match);
    if (!entry?.usable) {
      throw new CandidateError(
        'match',
        `${candidate.key} matches ${candidate.match}, which is missing or corrupted; run improve ` +
          `doctor`,
      );
    }
    if (discardsSightings(entry.document, now)) {
      return entry.document.id;
    }
    const document = structuredClone(entry.document);
    const recent = sightingInWindow(document, {
      minutes: sightingWindowOf(ledger),
      now,
      session: sessionId,
    });
    const trackedBefore = document.tracking.length;
    const folded = recent !== null && foldDetails(recent, candidate.details ?? {});
    if (recent === null) {
      recordOccurrence(document, sighting);
    }
    if (coveringIssue !== undefined) {
      addTracking(document, { ...coveringIssue, at: formatTimestamp(now), kind: 'issue' });
    }
    if (recent === null || folded || document.tracking.length !== trackedBefore) {
      document.updated = formatTimestamp(now);
      saveOrThrow(root, { document, file: entry.file, kind: 'observation' });
    }
    return document.id;
  }
  if (candidate.focus === null) {
    throw new CandidateError(
      'focus',
      `${candidate.key} has no focus area; create one or pass one before promoting it`,
    );
  }
  const takenIds = new Set(ledger.observations.map(entry => entry.context.name));
  const id =
    candidate.slug === undefined
      ? slugFromTitle(candidate.title, takenIds)
      : uniqueSlug(candidate.slug, takenIds);
  const observation = newObservation({
    description: candidate.description,
    focus: candidate.focus,
    id,
    now,
    options: candidate.options,
    sighting,
    title: candidate.title,
  });
  if (coveringIssue !== undefined) {
    observation.disposition = plainDisposition({
      at: formatTimestamp(now),
      kind: 'address',
      session: sessionId,
    });
    addTracking(observation, { ...coveringIssue, at: formatTimestamp(now), kind: 'issue' });
  }
  saveOrThrow(root, {
    document: observation,
    file: observationPath(root, candidate.focus, id),
    kind: 'observation',
  });
  return id;
};

/**
 * Ends a session, keeping its file stamped with `now` as its `ended` time when candidates remain
 * unhandled and deleting the file otherwise.
 */
export const endSession = (root: string, sessionId: string, now: Date): EndedSession => {
  const { entry, file } = readSession(root, sessionId);
  if (entry === null) {
    return { file, state: 'missing', unhandled: 0 };
  }
  if (!entry.usable) {
    return { entry, file, state: 'corrupted', unhandled: null };
  }
  const unhandled = unhandledCandidates(entry.document).length;
  if (unhandled > 0) {
    saveOrThrow(root, {
      document: { ...entry.document, ended: formatTimestamp(now) },
      file,
      kind: 'session',
    });
    return { file, state: 'kept', unhandled };
  }
  fs.rmSync(file);
  return { file, state: 'deleted', unhandled: 0 };
};

const HandleHint = '/improve:handle decides them, /improve:explain shows the detail.';
const ExplainHint =
  'The developer may ask for /improve:explain on any item before deciding; follow the explain ' +
  'skill for it.';

const repeatLine = (
  candidate: Candidate,
  observationsById: ReadonlyMap<string, Observation>,
): string => {
  const observation =
    candidate.observation === null ? undefined : observationsById.get(candidate.observation);
  const resolution = observation?.resolution;
  const issueRefs = [
    ...new Set(
      observation?.tracking.flatMap(entry => (entry.kind === 'issue' ? [entry.ref] : [])) ?? [],
    ),
  ];
  return [
    `Noticed another occurrence of ${candidate.observation}: ` +
      `${observation?.title ?? candidate.title}.`,
    ...(resolution?.kind === 'fixed'
      ? [`It was marked fixed (${resolution.commit}), so it may have regressed.`]
      : []),
    ...(issueRefs.length > 0 ? [`Tracked in #${issueRefs.join(', #')}.`] : []),
  ].join(' ');
};

const regressedIdsOf = (
  candidate: Candidate,
  observationsById: ReadonlyMap<string, Observation>,
): string[] => {
  if (candidate.observation === null) {
    return [];
  }
  switch (observationsById.get(candidate.observation)?.resolution?.kind) {
    case 'fixed':
      return [candidate.observation];
    case 'in-flight':
    case 'in-pr':
    case 'noop':
    case undefined:
      return [];
  }
};

const candidateKeysOf = (candidates: readonly Candidate[]): string =>
  candidates.map(candidate => candidate.key).join(', ');

/**
 * Builds the notice that names a session's repeat sightings, the observations marked fixed that
 * were seen again as possible regressions, its new candidates and its finished research, on one
 * line for the repeat sightings, one for the new candidates and one for each other item.
 */
export const mentionNotice = ({ findings, fresh, regressed, repeated }: RaisedItems): string =>
  [
    ...(repeated.length > 0
      ? [`improve: ${repeated.length} repeat sighting(s) (${candidateKeysOf(repeated)}).`]
      : []),
    ...regressed.map(
      id => `improve: ${id} was marked fixed and was seen again; it may have regressed.`,
    ),
    ...(fresh.length > 0
      ? [`improve: ${fresh.length} new candidate(s) (${candidateKeysOf(fresh)}). ${HandleHint}`]
      : []),
    ...findings.map(document => `improve: research finished on ${document.id}; see its notes.`),
  ].join('\n');

export const promptReason = (
  sessionId: string,
  { findings, repeatLines }: Pick<RaisedItems, 'findings' | 'repeatLines'>,
): string =>
  [
    `Run the handle protocol of the improve:handle skill over the candidates of session ` +
      `${sessionId} now: ask, record, execute, report. Then stop.`,
    ...(findings.length > 0
      ? [`Include the research findings on ${findings.map(document => document.id).join(', ')}.`]
      : []),
    ExplainHint,
    ...(repeatLines.length > 0
      ? [`Then end your reply with these lines: ${repeatLines.join('\n')}`]
      : []),
  ].join(' ');

const candidateArea = (
  candidate: Candidate,
  observationsById: ReadonlyMap<string, Observation>,
): null | string => {
  const observationId = candidate.observation ?? candidate.match;
  return (
    candidate.focus ??
    (observationId === null ? null : (observationsById.get(observationId)?.focus ?? null))
  );
};

export const stopDecision = ({
  fallbackRaise,
  findings,
  observations,
  sessionDocument,
  sessionId,
  stopHookActive,
  suppressedAreas,
}: StopDecisionInput): StopDecision => {
  const observationsById = new Map(observations.map(document => [document.id, document]));

  const isSilenced = (candidate: Candidate): boolean => {
    const area = candidateArea(candidate, observationsById);
    return area !== null && suppressedAreas.has(area);
  };

  const unraised =
    sessionDocument === null
      ? []
      : sessionDocument.candidates.filter(candidate => !candidate.raised);
  const silencedKeys = unraised.flatMap(candidate =>
    isSilenced(candidate) ? [candidate.key] : [],
  );
  const candidates = unraised.filter(candidate => !isSilenced(candidate));
  if (candidates.length === 0 && findings.length === 0) {
    return { kind: 'silent', silencedKeys, why: 'nothing-to-raise' };
  }
  if (stopHookActive) {
    return { kind: 'silent', silencedKeys, why: 'stop-hook-active' };
  }
  const firstHandledByObservation = candidates.reduce<Map<string, Candidate>>(
    (byObservation, candidate) => {
      const id = candidate.observation ?? candidate.key;
      return candidate.handled && !byObservation.has(id)
        ? byObservation.set(id, candidate)
        : byObservation;
    },
    new Map(),
  );
  const repeated = [...firstHandledByObservation.values()];
  const items: RaisedItems = {
    findings,
    fresh: candidates.filter(candidate => !candidate.handled),
    regressed: repeated.flatMap(candidate => regressedIdsOf(candidate, observationsById)),
    repeated,
    repeatLines: repeated.map(candidate => repeatLine(candidate, observationsById)),
  };
  const raised = {
    candidateKeys: candidates.map(candidate => candidate.key),
    findingIds: findings.map(document => document.id),
    silencedKeys,
  };
  switch (sessionDocument?.settings.raise ?? fallbackRaise) {
    case 'mention':
      return { ...raised, kind: 'notice', message: mentionNotice(items) };
    case 'prompt':
      return items.fresh.length > 0 || findings.length > 0
        ? { ...raised, kind: 'block', reason: promptReason(sessionId, items) }
        : { ...raised, kind: 'notice', message: mentionNotice(items) };
    case 'silent':
      return { kind: 'silent', silencedKeys, why: 'silent' };
  }
};

export const focusAreaBlock = (document: FocusDefinition): string =>
  `### ${document.id}: ${document.name}\n\n${document.watch.trim()}\n\n${document.not.trim()}`;

export const renderProtocol = (
  template: string,
  { areas, cli, sessionId }: RenderProtocolInput,
): string =>
  template
    .replaceAll('{{cli}}', () => `node "${cli}"`)
    .replaceAll('{{sessionId}}', () => sessionId)
    .replaceAll('{{focusAreas}}', () => areas.map(focusAreaBlock).join('\n\n'));
