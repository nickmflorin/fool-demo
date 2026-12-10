import fs from 'node:fs';
import path from 'node:path';

import type {
  ConfigEntry,
  FocusAreaSlot,
  FocusEntry,
  HistoryEntryInput,
  Ledger,
  LedgerFocusArea,
  LoadedEntry,
  NewObservationInput,
  ObservationEntry,
  SaveResult,
  SessionEntry,
  SkippedFile,
  Status,
  UsableArea,
  UsableEntry,
} from './types.mts';
import type { OpenResult } from '../cli/types.mts';
import type {
  FocusDefinition,
  FocusSettings,
  FocusSource,
  SettingsFocusArea,
} from '../focus-areas/types.mts';
import type { ParseError } from '../formats/types.mts';
import type { DocumentKind } from '../schema/constants.mts';
import type {
  ContextFor,
  Details,
  Disposition,
  DocumentContext,
  DraftObservation,
  Finding,
  HistoryEntry,
  LedgerDocument,
  Observation,
  ObservationKind,
  ResearchState,
  ResolutionKind,
  SuppressDisposition,
  Tracking,
} from '../schema/types.mts';

import {
  FocusAreasPath,
  LocalSettingsRel,
  NoFocusSettings,
  readFocusSettings,
  SuppressedFocusAreasPath,
} from '../focus-areas/focus-settings.mts';
import { readYamlFile, stringifyYaml, writeFileAtomic } from '../formats/yaml.mts';
import { createGit } from '../git/git.mts';
import { DefaultSightingWindowMinutes } from '../schema/constants.mts';
import { flowPredicate, orderDocument } from '../schema/fields.mts';
import { hasErrorFindings, makeFinding, unparseableFinding } from '../schema/findings.mts';
import { validateDocument } from '../schema/validate-document.mts';
import { validateLedger } from '../schema/validate-ledger.mts';

import {
  configPath,
  focusAreasDir,
  focusConfigPath,
  ledgerExists,
  legacyLedgerExists,
  LegacyLedgerRelative,
  listDirectories,
  listYamlFiles,
  locateLedger,
  observationsDir,
  relativeTo,
  sessionsDir,
} from './paths.mts';

const pad = (value: number): string => String(value).padStart(2, '0');

export const formatTimestamp = (date: Date): string => {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const absolute = Math.abs(offset);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
  );
};

export const formatDate = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const isObjectValue = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object';

export const canonicalJson = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(',')}]`;
  }
  if (isObjectValue(value)) {
    return `{${Object.keys(value)
      .sort()
      .map(key => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value ?? null);
};

const observationContext = (file: string): ContextFor['observation'] => ({
  dir: path.basename(path.dirname(path.dirname(file))),
  name: path.basename(file, '.yaml'),
});

const directoryContext = (file: string): ContextFor['focus'] => ({
  name: path.basename(path.dirname(file)),
});

const fileContext = (file: string): ContextFor['session'] => ({
  name: path.basename(file, '.yaml'),
});

export const contextFor = (kind: DocumentKind, file: string): DocumentContext => {
  if (kind === 'observation') {
    return observationContext(file);
  }
  if (kind === 'focus') {
    return directoryContext(file);
  }
  if (kind === 'session') {
    return fileContext(file);
  }
  return {};
};

const isValidDocument = (findings: readonly Finding[], _value: unknown): _value is LedgerDocument =>
  !hasErrorFindings(findings);

export function readEntry(root: string, kind: 'config', file: string): ConfigEntry;
export function readEntry(root: string, kind: 'focus', file: string): FocusEntry;
export function readEntry(root: string, kind: 'observation', file: string): ObservationEntry;
export function readEntry(root: string, kind: 'session', file: string): SessionEntry;
export function readEntry(root: string, kind: DocumentKind, file: string): LoadedEntry {
  const rel = relativeTo(root, file);
  const context = contextFor(kind, file);
  const read = readYamlFile(file);

  const unparsed = (error: ParseError): LoadedEntry => ({
    context,
    document: null,
    file,
    findings: [unparseableFinding(rel, error, kind)],
    kind,
    rel,
    text: read.text,
    usable: false,
  });

  if (!read.exists) {
    return unparsed(read.parsed.error);
  }
  if (!read.parsed.ok) {
    return unparsed(read.parsed.error);
  }
  const document = read.parsed.value;
  const findings = validateDocument(kind, document, { context, file: rel });
  if (isValidDocument(findings, document)) {
    return { context, document, file, findings, kind, rel, text: read.text, usable: true };
  }
  return { context, document, file, findings, kind, rel, text: read.text, usable: false };
}

export const isUsable = <K extends DocumentKind>(entry: LoadedEntry<K>): entry is UsableEntry<K> =>
  entry.usable;

export const isUsableArea = (area: FocusAreaSlot): area is UsableArea =>
  area.source !== 'ledger' || area.entry?.usable === true;

export const areaDefinition = (area: UsableArea): FocusDefinition =>
  area.source === 'ledger' ? area.entry.document : area.definition;

export const definedAreaIds = (areas: readonly FocusAreaSlot[]): Set<string> =>
  new Set(
    areas.filter(area => area.source !== 'ledger' || area.entry !== null).map(area => area.id),
  );

export const areaSourceFile = (root: string, area: FocusAreaSlot): string =>
  area.source === 'ledger' ? relativeTo(root, area.file) : area.rel;

const IsKeyedInSettingsJson = {
  committed: true,
  'committed-file': false,
  ledger: false,
  'local-settings': true,
} as const satisfies Record<FocusSource, boolean>;

interface AppendedNote {
  readonly body: null | string | undefined;
  readonly line: string;
  readonly now: Date;
}

interface ShadowedAreas {
  readonly higher: FocusAreaSlot;
  readonly lower: FocusAreaSlot;
}

const shadowFinding = (root: string, { higher, lower }: ShadowedAreas): Finding =>
  makeFinding({
    code: 'shadowed-focus',
    file: areaSourceFile(root, higher),
    kind: 'inconsistent',
    message:
      `the focus area ${higher.id} here (${higher.source}) replaces its definition in ` +
      `${areaSourceFile(root, lower)} (${lower.source})`,
    parts: IsKeyedInSettingsJson[higher.source] ? [...FocusAreasPath, higher.id] : [],
    repairable: false,
    severity: 'warning',
  });

const inactiveSuppressFinding = (id: string, index: number): Finding =>
  makeFinding({
    code: 'settings-suppressed-inactive',
    file: LocalSettingsRel,
    kind: 'dangling',
    message:
      `improve.suppressedFocusAreas names ${id}, which is not an active focus area, so it has no ` +
      'effect',
    parts: [...SuppressedFocusAreasPath, index],
    repairable: false,
    severity: 'warning',
  });

const mergeAreas = (
  root: string,
  settingsAreas: readonly SettingsFocusArea[],
  ledgerAreas: readonly LedgerFocusArea[],
): { readonly areas: FocusAreaSlot[]; readonly findings: Finding[] } => {
  const byId = new Map<string, FocusAreaSlot>();
  const findings: Finding[] = [];
  for (const area of [...settingsAreas, ...ledgerAreas.filter(item => item.entry !== null)]) {
    const lower = byId.get(area.id);
    if (lower !== undefined) {
      findings.push(shadowFinding(root, { higher: area, lower }));
    }
    byId.set(area.id, area);
  }
  for (const area of ledgerAreas) {
    if (!byId.has(area.id)) {
      byId.set(area.id, area);
    }
  }
  return {
    areas: [...byId.values()].toSorted((left, right) => (left.id < right.id ? -1 : 1)),
    findings,
  };
};

const readLedgerAreas = (root: string): LedgerFocusArea[] =>
  listDirectories(focusAreasDir(root)).map(id => {
    const file = focusConfigPath(root, id);
    return {
      entry: fs.existsSync(file) ? readEntry(root, 'focus', file) : null,
      file,
      id,
      source: 'ledger',
    };
  });

/**
 * Loads a ledger's focus areas merged with those the settings declare, as {@link loadLedger} merges
 * them, without reading any observation or session file.
 *
 * Claude Code runs the trigger hooks on every slash prompt and every MCP call of each developer
 * with the plugin enabled, so the full load's parse of every observation and session file would be
 * paid on each of them.
 */
export const loadFocusAreas = (root: string, settings: FocusSettings): FocusAreaSlot[] =>
  mergeAreas(root, settings.areas, readLedgerAreas(root)).areas;

export const loadLedger = (root: string, settings: FocusSettings = NoFocusSettings): Ledger => {
  const configFile = configPath(root);
  const config: ConfigEntry | null = fs.existsSync(configFile)
    ? readEntry(root, 'config', configFile)
    : null;

  const looseFindings: Finding[] =
    config === null
      ? [
          makeFinding({
            code: 'missing-file',
            creatable: true,
            docKind: 'config',
            file: 'config.yaml',
            hasDefault: false,
            inList: false,
            kind: 'schema',
            message: 'the ledger has no config.yaml',
            nullable: false,
            required: true,
          }),
        ]
      : [];

  const ledgerAreas = readLedgerAreas(root);

  const merged = mergeAreas(root, settings.areas, ledgerAreas);

  const observations = ledgerAreas.flatMap(area =>
    listYamlFiles(observationsDir(root, area.id)).map(name =>
      readEntry(root, 'observation', path.join(observationsDir(root, area.id), name)),
    ),
  );

  const sessions = listYamlFiles(sessionsDir(root)).map(name =>
    readEntry(root, 'session', path.join(sessionsDir(root), name)),
  );

  const crossFindings = validateLedger({
    areaIds: definedAreaIds(merged.areas),
    observations,
    sessions,
  });

  const entries: LoadedEntry[] = [
    config,
    ...ledgerAreas.map(area => area.entry),
    ...observations,
    ...sessions,
  ].filter(entry => entry !== null);

  const crossFindingsByFile = new Map<string, Finding[]>();
  for (const finding of crossFindings) {
    crossFindingsByFile.set(finding.file, [
      ...(crossFindingsByFile.get(finding.file) ?? []),
      finding,
    ]);
  }

  for (const entry of entries) {
    const own = crossFindingsByFile.get(entry.rel) ?? [];
    for (const finding of own) {
      finding.docKind = entry.kind;
      entry.findings.push(finding);
    }
    if (own.length > 0) {
      Object.assign(entry, { usable: !hasErrorFindings(entry.findings) });
    }
  }
  const activeAreaIds = new Set(
    merged.areas.flatMap(area =>
      isUsableArea(area) && areaDefinition(area).status === 'active' ? [area.id] : [],
    ),
  );
  return {
    areas: merged.areas,
    config,
    entries,
    findings: [
      ...looseFindings,
      ...settings.findings,
      ...merged.findings,
      ...settings.suppressed.flatMap((id, index) =>
        activeAreaIds.has(id) ? [] : [inactiveSuppressFinding(id, index)],
      ),
      ...entries.flatMap(entry => entry.findings),
    ],
    observations,
    root,
    sessions,
    suppressedAreas: new Set(settings.suppressed.filter(id => activeAreaIds.has(id))),
  };
};

export const openLedger = (cwd: string): OpenResult => {
  const located = locateLedger(cwd);
  if (!located.ok) {
    return { ok: false, result: { data: null, message: 'not inside a git repository', ok: false } };
  }
  if (!ledgerExists(located.root)) {
    return {
      ok: false,
      result: {
        data: { root: located.root },
        exitCode: 2,
        message: legacyLedgerExists(located.checkout)
          ? `no ledger at ${located.root}; it is at the old location ` +
            `${LegacyLedgerRelative}; run /improve:init to move it`
          : `no ledger at ${located.root}; run /improve:init`,
        ok: false,
      },
    };
  }
  const settings = readFocusSettings(located);
  return {
    checkout: located.checkout,
    git: createGit(located.checkout),
    ledger: loadLedger(located.root, settings),
    ok: true,
    root: located.root,
    settings,
    workTree: located.workTree,
  };
};

export const skippedFiles = (ledger: Ledger): SkippedFile[] =>
  ledger.entries.flatMap(entry =>
    entry.usable
      ? []
      : [
          {
            file: entry.rel,
            findings: entry.findings.flatMap(finding =>
              finding.severity === 'error'
                ? [`${finding.field || '(file)'}: ${finding.message}`]
                : [],
            ),
          },
        ],
  );

export const skippedNotice = (skipped: readonly SkippedFile[]): string =>
  skipped.length === 0
    ? ''
    : `skipped ${skipped.length} corrupted file${skipped.length === 1 ? '' : 's'} ` +
      `(${skipped.map(item => item.file).join(', ')}); run improve doctor`;

export const usableObservations = (ledger: Ledger): UsableEntry<'observation'>[] =>
  ledger.observations.filter(isUsable);

/**
 * Finds the loaded entry of a ledger file by its relative path.
 *
 * Repairs are applied in the order they were chosen, so each finding's file is looked up here
 * rather than found by looping over the ledger's entries. A miss means the finding names a file the
 * ledger never loaded, which breaks an invariant, so it throws.
 *
 * @throws {Error} If the ledger holds no entry for the path.
 */
export const loadedEntryOf = (ledger: Ledger, rel: string): LoadedEntry => {
  const entry = ledger.entries.find(item => item.rel === rel);
  if (entry === undefined) {
    throw new Error(`the ledger has no loaded entry ${rel}`);
  }
  return entry;
};

export const findObservation = (ledger: Ledger, id: string): null | ObservationEntry =>
  ledger.observations.find(entry => entry.context.name === id) ?? null;

export const findArea = (ledger: Ledger, id: string): FocusAreaSlot | null =>
  ledger.areas.find(area => area.id === id) ?? null;

export const serializeDocument = (kind: DocumentKind, document: unknown): string =>
  stringifyYaml(orderDocument(kind, document), flowPredicate(kind));

export const saveDocument = (
  root: string,
  kind: DocumentKind,
  file: string,
  document: unknown,
): SaveResult => {
  const rel = relativeTo(root, file);

  const findings = validateDocument(kind, document, {
    context: contextFor(kind, file),
    file: rel,
  });

  if (hasErrorFindings(findings)) {
    return { findings, ok: false };
  }
  writeFileAtomic(file, serializeDocument(kind, document));
  return { findings, ok: true };
};

/**
 * Checks whether a suppress disposition is still in force on the given date, its `until` day
 * included.
 */
export const isSuppressActive = (disposition: SuppressDisposition, now: Date): boolean =>
  disposition.until === 'never' || formatDate(now) <= disposition.until;

/**
 * Checks whether an observation is under a suppress in force that discards new sightings rather
 * than recording them.
 */
export const discardsSightings = ({ disposition }: Observation, now: Date): boolean =>
  disposition?.kind === 'suppress' && !disposition.record && isSuppressActive(disposition, now);

const ClosingResolutions = {
  fixed: true,
  'in-flight': false,
  'in-pr': false,
  noop: true,
} as const satisfies Record<ResolutionKind, boolean>;

const ResearchStatuses = {
  'findings-ready': 'findings',
  researching: 'researching',
} as const satisfies Record<ResearchState, Status>;

export const deriveStatus = (
  { disposition, research, resolution }: Observation,
  now: Date,
): Status => {
  if (resolution && ClosingResolutions[resolution.kind]) {
    return 'resolved';
  }
  if (!disposition) {
    return 'open';
  }
  switch (disposition.kind) {
    case 'address':
      return 'handled';
    case 'log':
      return 'logged';
    case 'research':
      return research ? ResearchStatuses[research.state] : 'handled';
    case 'suppress':
      return isSuppressActive(disposition, now) ? 'suppressed' : 'open';
  }
};

export const historyEntry = ({
  branch,
  details = {},
  mainCommit,
  now,
  pr,
  session,
}: HistoryEntryInput): HistoryEntry => {
  const at = formatTimestamp(now);

  const entry: Pick<HistoryEntry, 'at' | 'branch' | 'pr' | 'session'> = {
    at,
    branch: branch ?? null,
    session,
  };

  if (pr !== undefined && pr !== null) {
    entry.pr = String(pr);
  }
  return { ...entry, count: 1, details, lastSeen: at, mainCommit: mainCommit ?? null };
};

export const newObservation = ({
  description,
  focus,
  id,
  notes,
  now,
  options = [],
  related = [],
  sighting,
  title,
}: NewObservationInput): DraftObservation => ({
  description,
  focus,
  id,
  title,
  ...(notes === undefined ? {} : { notes }),
  created: formatTimestamp(now),
  history: [sighting],
  mergedFrom: [],
  options,
  related,
  tracking: [],
  updated: formatTimestamp(now),
});

export const recordOccurrence = (
  document: Pick<Observation, 'history'>,
  entry: HistoryEntry,
): { readonly collapsed: boolean; readonly index: number } => {
  const history = document.history;
  const last = history.at(-1);
  if (
    last?.session === entry.session &&
    canonicalJson(last.details) === canonicalJson(entry.details)
  ) {
    last.count += 1;
    last.lastSeen = entry.lastSeen;
    return { collapsed: true, index: history.length - 1 };
  }
  history.push(entry);
  return { collapsed: false, index: history.length - 1 };
};

const MinuteMs = 60_000;

const ResemblanceThreshold = 0.5;

const MinimumTitleWordLength = 4;

const NonWordPattern = /[^\p{L}\p{N}]+/u;

const TitleStopwords = new Set([
  'about',
  'after',
  'before',
  'each',
  'every',
  'from',
  'into',
  'over',
  'than',
  'that',
  'their',
  'then',
  'there',
  'this',
  'under',
  'what',
  'when',
  'where',
  'which',
  'while',
  'with',
]);

/**
 * Defines the window a repeat sighting from one session is checked against by
 * {@link sightingInWindow}.
 */
export interface SightingWindow {
  readonly minutes: number;
  readonly now: Date;
  readonly session: string;
}

/**
 * Reads the sighting window, in minutes, from a ledger's config, falling back to
 * {@link DefaultSightingWindowMinutes} where the config names none or is missing or unusable.
 */
export const sightingWindowOf = (ledger: Pick<Ledger, 'config'>): number =>
  ledger.config?.usable === true
    ? (ledger.config.document.sightingWindowMinutes ?? DefaultSightingWindowMinutes)
    : DefaultSightingWindowMinutes;

/**
 * Counts the whole minutes from a timestamp to `now`, never fewer than zero.
 */
export const minutesSince = (stamp: string, now: Date): number =>
  Math.max(0, Math.floor((now.getTime() - Date.parse(stamp)) / MinuteMs));

/**
 * Finds the history entry in which a session last saw an observation, where that sighting falls
 * less than the window's minutes before `now`, or null where it does not or the window is zero or
 * less.
 */
export const sightingInWindow = (
  document: Pick<Observation, 'history'>,
  { minutes, now, session }: SightingWindow,
): HistoryEntry | null => {
  if (minutes <= 0) {
    return null;
  }
  const latest = document.history.reduce<HistoryEntry | null>(
    (newest, entry) =>
      entry.session === session &&
      (newest === null || Date.parse(entry.lastSeen) > Date.parse(newest.lastSeen))
        ? entry
        : newest,
    null,
  );
  return latest !== null && now.getTime() - Date.parse(latest.lastSeen) < minutes * MinuteMs
    ? latest
    : null;
};

/**
 * Merges a repeat sighting's details into an existing history entry, leaving its `count` and
 * `lastSeen` as they are, and reports whether the entry's details changed.
 */
export const foldDetails = (entry: Pick<HistoryEntry, 'details'>, details: Details): boolean => {
  const before = canonicalJson(entry.details);
  entry.details = { ...entry.details, ...details };
  return canonicalJson(entry.details) !== before;
};

const titleWords = (title: string): Set<string> =>
  new Set(
    title
      .toLowerCase()
      .split(NonWordPattern)
      .filter(word => word.length >= MinimumTitleWordLength && !TitleStopwords.has(word)),
  );

const jaccardIndex = (left: ReadonlySet<string>, right: ReadonlySet<string>): number => {
  const shared = [...left].filter(word => right.has(word)).length;
  return shared / (left.size + right.size - shared);
};

/**
 * Finds the usable observations whose titles resemble a given title in wording, most alike first,
 * limited to one focus area where `focus` names one.
 */
export const resemblingObservations = (
  ledger: Ledger,
  title: string,
  focus: null | string,
): UsableEntry<'observation'>[] => {
  const words = titleWords(title);
  if (words.size === 0) {
    return [];
  }
  return usableObservations(ledger)
    .flatMap(entry => {
      if (focus !== null && entry.document.focus !== focus) {
        return [];
      }
      const score = jaccardIndex(words, titleWords(entry.document.title));
      return score >= ResemblanceThreshold ? [{ entry, score }] : [];
    })
    .toSorted((left, right) => right.score - left.score)
    .map(({ entry }) => entry);
};

/**
 * Adds a tracking entry to an observation unless it already tracks the same kind and ref.
 */
export const addTracking = (document: Pick<Observation, 'tracking'>, entry: Tracking): void => {
  if (!document.tracking.some(item => item.kind === entry.kind && item.ref === entry.ref)) {
    document.tracking.push(entry);
  }
};

interface PlainDispositionInput {
  readonly at: string;
  readonly kind: Exclude<ObservationKind, 'suppress'>;
  readonly session: string;
}

/**
 * Builds a disposition of a kind that takes no `record` and no `until`.
 */
export const plainDisposition = ({ at, kind, session }: PlainDispositionInput): Disposition => ({
  at,
  kind,
  session,
  until: null,
});

export const appendNote = (
  document: Pick<Observation, 'notes'>,
  { body, line, now }: AppendedNote,
): void => {
  const block = `[${formatDate(now)}] ${line}${body ? `\n${body.replace(/\n+$/, '')}` : ''}\n`;
  document.notes = document.notes ? `${document.notes.replace(/\n*$/, '\n')}\n${block}` : block;
};

const unionBy = <T,>(items: readonly T[], keyOf: (item: T) => unknown): T[] => {
  const seen = new Set<unknown>();
  return items.filter(item => {
    const key = keyOf(item);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
};

export const mergeObservations = (from: Observation, to: Observation, now: Date): Observation => {
  const merged = structuredClone(to);
  const exclude = new Set([from.id, to.id]);
  merged.history = [...to.history, ...from.history]
    .map((entry, order) => ({ entry, order }))
    .sort(
      (left, right) =>
        Date.parse(left.entry.at) - Date.parse(right.entry.at) || left.order - right.order,
    )
    .map(({ entry }) => entry);
  merged.related = unionBy([...to.related, ...from.related], slug => slug).filter(
    slug => !exclude.has(slug),
  );
  merged.tracking = unionBy([...to.tracking, ...from.tracking], canonicalJson);
  merged.options = unionBy([...to.options, ...from.options], option => option.id);
  merged.mergedFrom = unionBy([...to.mergedFrom, ...from.mergedFrom, from.id], slug => slug).filter(
    slug => slug !== to.id,
  );
  if (from.notes) {
    appendNote(merged, { body: from.notes, line: `Merged from ${from.id}:`, now });
  }
  merged.updated = formatTimestamp(now);
  return merged;
};
