import fs from 'node:fs';
import path from 'node:path';

import { DateTime } from 'luxon';

import type {
  AppliedRepairs,
  ApplyRepairsOptions,
  Ledger,
  LoadedEntry,
  ParsedRepairChoice,
  PublicFinding,
  Repair,
  RepairChoice,
  RepairName,
  RepairOutcome,
  RepairPick,
  ScanLedgerOptions,
  ScannedFinding,
} from './types.mts';
import type { PathPart } from '../formats/types.mts';
import type { Git } from '../git/types.mts';
import type { DocumentKind } from '../schema/constants.mts';
import type { Finding } from '../schema/types.mts';

import { NoFocusSettings } from '../focus-areas/focus-settings.mts';
import { writeFileAtomic } from '../formats/yaml.mts';
import { assertPlainObject, isList, isPlainObject } from '../guards.mts';
import { CommitPattern } from '../schema/constants.mts';
import { coerceFieldValue } from '../schema/fields.mts';
import { formatFieldPath, makeFinding } from '../schema/findings.mts';
import { validateDocument } from '../schema/validate-document.mts';
import { validateLedger } from '../schema/validate-ledger.mts';

import { UnendedSessionIdleDuration } from './constants.mts';
import {
  contextFor,
  definedAreaIds,
  formatTimestamp,
  isUsable,
  loadedEntryOf,
  loadLedger,
  serializeDocument,
} from './ledger.mts';
import { configPath, focusConfigPath, quarantineDir } from './paths.mts';
import { defaultConfig, defaultFocus } from './templates.mts';

const QuarantineOnly = new Set(['unparseable', 'not-a-mapping', 'duplicate-id']);
const NotSettable = new Set([
  'unknown-key',
  'id-mismatch',
  'focus-mismatch',
  'dangling-related',
  'merge-unfinished',
  'research-without-disposition',
  'branch-missing',
  'duplicate-key',
  'history-order',
  'ignore-disposition',
]);
const DroppableWhenOptional = new Set(['type', 'enum', 'pattern', 'length', 'range']);
const RepairChoicePattern = /^([0-9a-f]{8})=([\s\S]*)$/;
const SetPrefix = 'set:';
const Removed = Symbol('removed');
const RetiredVaultActionParts: PathPart[] = ['actions', 'vault'];

const gitFindings = (ledger: Ledger, git: Git): Finding[] => {
  const findings: Finding[] = [];
  const checkMain = git.hasOriginMain();
  for (const entry of ledger.observations) {
    const document = entry.document;
    if (!isPlainObject(document)) {
      continue;
    }
    if (isList(document.tracking)) {
      document.tracking.forEach((item, index) => {
        if (!isPlainObject(item) || item.kind !== 'branch' || typeof item.ref !== 'string') {
          return;
        }
        if (git.branchExists(item.ref)) {
          return;
        }
        findings.push(
          makeFinding({
            code: 'branch-missing',
            docKind: 'observation',
            file: entry.rel,
            hasDefault: false,
            inList: false,
            kind: 'dangling',
            message:
              `tracking[${index}] names the branch ${item.ref}, which exists neither locally nor ` +
              `on origin`,
            nullable: false,
            parts: ['tracking', index, 'ref'],
            required: true,
            severity: 'warning',
          }),
        );
      });
    }
    if (checkMain && isList(document.history)) {
      document.history.forEach((item, index) => {
        if (
          !isPlainObject(item) ||
          typeof item.mainCommit !== 'string' ||
          !CommitPattern.test(item.mainCommit)
        ) {
          return;
        }
        if (git.isAncestor(item.mainCommit, 'origin/main')) {
          return;
        }
        findings.push(
          makeFinding({
            code: 'main-commit-unreachable',
            defaultValue: null,
            docKind: 'observation',
            file: entry.rel,
            hasDefault: true,
            inList: false,
            kind: 'inconsistent',
            message:
              `history[${index}].mainCommit ${item.mainCommit} is not ` +
              `reachable from origin/main`,
            nullable: true,
            parts: ['history', index, 'mainCommit'],
            required: true,
            severity: 'warning',
          }),
        );
      });
    }
  }
  return findings;
};

/**
 * Reports a warning for each session file that has unhandled candidates, no `ended` timestamp and
 * no write within {@link UnendedSessionIdleDuration} before `now`.
 *
 * A running session's own file has unhandled candidates and no `ended`, so without the idle
 * condition it would match. A file idle that long belongs to a session that ended without
 * SessionEnd running, so the finding never names a running session's own file, and doctor offers
 * repairs only against findings.
 *
 * A file that has vanished by the time the scan reaches it reports nothing, because another
 * worktree's SessionEnd can delete a session file at any moment (the ledger is shared across
 * worktrees) and a deleted file is a finished session with nothing to repair.
 */
const unendedSessionFindings = (ledger: Ledger, now: Date): Finding[] =>
  ledger.sessions.flatMap(entry => {
    if (
      !isUsable(entry) ||
      entry.document.ended !== undefined ||
      !entry.document.candidates.some(candidate => !candidate.handled)
    ) {
      return [];
    }
    const stats = fs.statSync(entry.file, { throwIfNoEntry: false });
    if (
      stats === undefined ||
      DateTime.fromJSDate(stats.mtime).plus(UnendedSessionIdleDuration) > DateTime.fromJSDate(now)
    ) {
      return [];
    }
    return [
      makeFinding({
        code: 'session-not-ended',
        defaultValue: formatTimestamp(stats.mtime),
        docKind: 'session',
        file: entry.rel,
        hasDefault: true,
        inList: false,
        kind: 'inconsistent',
        message:
          'the session file has unhandled candidates, no ended timestamp and no write for 24 ' +
          'hours or more, so its session ended without SessionEnd running and session start does ' +
          'not count its candidates',
        nullable: false,
        parts: ['ended'],
        required: false,
        severity: 'warning',
      }),
    ];
  });

const isRetiredVaultAction = (finding: Finding): boolean =>
  finding.code === 'unknown-key' &&
  finding.file === 'config.yaml' &&
  finding.parts.length === RetiredVaultActionParts.length &&
  RetiredVaultActionParts.every((part, index) => finding.parts.at(index) === part);

/**
 * Returns the description of the default `set` repair offered for a finding.
 *
 * A plain "set ended to X" would not tell the developer that the repair declares the session over,
 * which is right for the file the finding names because it has been idle for 24 hours.
 */
const setDefaultDescription = (finding: Finding): string => {
  if (finding.code === 'ignore-disposition') {
    return 'rename the ignore disposition to suppress, recording sightings as before';
  }
  if (finding.code === 'session-not-ended') {
    return (
      `set ended to ${JSON.stringify(finding.defaultValue)}, the file's last write, marking it ` +
      'as an ended session whose candidates session start counts'
    );
  }
  return `set ${finding.field} to ${JSON.stringify(finding.defaultValue)}`;
};

export const offeredRepairs = (finding: Finding): Repair[] => {
  const offers: Repair[] = [];
  if (finding.repairable === false) {
    return offers;
  }
  if (finding.code === 'missing-file') {
    return [
      {
        description: 'write a config.yaml with every default',
        name: 'default',
        op: 'create-config',
        parts: [],
      },
    ];
  }
  if (finding.code === 'dangling-focus' && finding.area !== undefined) {
    return [
      {
        area: finding.area,
        description: `recreate focus-areas/${finding.area}/config.yaml from the template defaults`,
        name: 'default',
        op: 'create-focus',
        parts: [],
      },
      {
        description: 'move the file unmodified into quarantine/',
        name: 'quarantine',
        op: 'quarantine',
        parts: [],
      },
    ];
  }
  if (QuarantineOnly.has(finding.code)) {
    return [
      {
        description: 'move the file unmodified into quarantine/',
        name: 'quarantine',
        op: 'quarantine',
        parts: [],
      },
    ];
  }
  if (finding.sortable) {
    offers.push({
      description: 'sort history by at',
      name: 'default',
      op: 'sort-history',
      parts: ['history'],
    });
  } else if (finding.hasDefault) {
    offers.push({
      description: setDefaultDescription(finding),
      name: 'default',
      op: 'set',
      parts: finding.parts,
      value: finding.defaultValue,
    });
  }
  if (!NotSettable.has(finding.code)) {
    offers.push({
      description: `set ${finding.field} to a value: set:<value>`,
      name: 'set',
      op: 'set',
      parts: finding.parts,
    });
  }
  let dropParts: null | PathPart[] = null;
  if (finding.code === 'unknown-key' || finding.inList) {
    dropParts = finding.parts;
  } else if (finding.droppable) {
    dropParts = finding.droppable;
  } else if (
    !finding.required &&
    finding.kind === 'schema' &&
    DroppableWhenOptional.has(finding.code)
  ) {
    dropParts = finding.parts;
  }
  if (dropParts !== null) {
    offers.push({
      description: isRetiredVaultAction(finding)
        ? `remove ${formatFieldPath(dropParts)}, an action this plugin no longer has`
        : `remove ${formatFieldPath(dropParts)}`,
      name: 'drop',
      op: 'delete',
      parts: dropParts,
    });
  }
  offers.push({
    description: 'move the file unmodified into quarantine/',
    name: 'quarantine',
    op: 'quarantine',
    parts: [],
  });
  return offers;
};

export const scanLedger = (
  ledger: Ledger,
  git: Git,
  now: Date,
  { files = null }: ScanLedgerOptions = {},
): ScannedFinding[] => {
  const all = [
    ...ledger.findings,
    ...gitFindings(ledger, git),
    ...unendedSessionFindings(ledger, now),
  ].map(finding => ({
    ...finding,
    repairs: offeredRepairs(finding),
  }));
  return files === null ? all : all.filter(finding => files.includes(finding.file));
};

export const describeFinding = (finding: ScannedFinding): string => {
  const where = finding.line ? ` (line ${finding.line}, column ${finding.column})` : '';
  const repairs = finding.repairs
    .map(repair => (repair.name === 'set' ? 'set:<value>' : repair.name))
    .join(', ');
  return (
    `${finding.id}  ${finding.severity}  ${finding.file}  ${finding.field || '(file)'}  ` +
    `${finding.kind}/${finding.code}: ` +
    `${finding.message}${where}${repairs ? `  [repairs: ${repairs}]` : ''}`
  );
};

export const publicFinding = (finding: ScannedFinding): PublicFinding => {
  const { code, column, field, file, id, kind, line, message, repairs, severity } = finding;
  return {
    code,
    field,
    file,
    id,
    kind,
    message,
    severity,
    ...(line ? { column, line } : {}),
    repairs: repairs.map(repair => ({
      description: repair.description,
      name: repair.name,
    })),
  };
};

const fixedRepairName = (choice: string): Exclude<RepairName, 'set'> | null =>
  choice === 'default' || choice === 'drop' || choice === 'quarantine' ? choice : null;

export const parseRepairChoice = (text: string): ParsedRepairChoice => {
  const refusal = {
    message: `--apply takes <finding-id>=default|set:<value>|drop|quarantine, not "${text}"`,
    ok: false,
  } as const;
  const match = RepairChoicePattern.exec(text);
  const findingId = match?.at(1);
  const choice = match?.at(2);
  if (findingId === undefined || choice === undefined) {
    return refusal;
  }
  if (choice.startsWith(SetPrefix)) {
    return { findingId, name: 'set', ok: true, raw: choice.slice(SetPrefix.length) };
  }
  const name = fixedRepairName(choice);
  if (name === null) {
    return refusal;
  }
  return { findingId, name, ok: true, raw: undefined };
};

const getAt = (document: unknown, parts: readonly PathPart[]): unknown =>
  parts.reduce<unknown>(
    (node, part) => (node == null ? undefined : Reflect.get(Object(node), part)),
    document,
  );

const setAt = (document: object, parts: readonly PathPart[], value: unknown): void => {
  let node = document;
  for (const part of parts.slice(0, -1)) {
    const child: unknown = Reflect.get(node, part);
    if (child === undefined || child === null || typeof child !== 'object') {
      const created = {};
      Reflect.set(node, part, created);
      node = created;
    } else {
      node = child;
    }
  }
  Reflect.set(node, String(parts.at(-1)), structuredClone(value));
};

const deleteAt = (document: object, parts: readonly PathPart[]): void => {
  const parent = parts.length === 1 ? document : getAt(document, parts.slice(0, -1));
  if (parent == null || typeof parent !== 'object') {
    return;
  }
  const last = String(parts.at(-1));
  if (Array.isArray(parent)) {
    Reflect.set(parent, last, Removed);
  } else {
    Reflect.deleteProperty(parent, last);
  }
};

const compact = (value: unknown): unknown => {
  if (isList(value)) {
    return value.filter(item => item !== Removed).map(compact);
  }
  if (isPlainObject(value)) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, compact(item)]));
  }
  return value;
};

const startsWith = (parts: readonly PathPart[], prefix: readonly PathPart[]): boolean =>
  prefix.every((part, index) => parts[index] === part);

const quarantineName = (root: string, rel: string, now: Date): string => {
  const stamp = formatTimestamp(now).replaceAll(':', '');
  const base = `${stamp}-${rel.replaceAll('/', '__')}`;
  let name = base;
  for (let suffix = 2; fs.existsSync(path.join(quarantineDir(root), name)); suffix += 1) {
    name = `${base}-${suffix}`;
  }
  return name;
};

const revalidate = (ledger: Ledger, entry: LoadedEntry, document: unknown): Finding[] => {
  const own = validateDocument(entry.kind, document, {
    context: contextFor(entry.kind, entry.file),
    file: entry.rel,
  });
  const isEntry = (item: unknown): boolean => item === entry;

  const swap = <T extends object>(items: readonly T[]): T[] =>
    items.map(item => (isEntry(item) ? { ...item, document } : item));

  const cross = validateLedger({
    areaIds: definedAreaIds(ledger.areas),
    observations: swap(ledger.observations),
    sessions: swap(ledger.sessions),
  }).filter(finding => finding.file === entry.rel);
  return [...own, ...cross];
};

const sortHistory = (history: readonly unknown[]): unknown[] =>
  history
    .map((item, order) => ({ item, order }))
    .sort(
      (left, right) =>
        Date.parse(String(getAt(left.item, ['at']))) -
          Date.parse(String(getAt(right.item, ['at']))) || left.order - right.order,
    )
    .map(({ item }) => item);

type EditRepair = Extract<Repair, { readonly op: 'delete' | 'set' | 'sort-history' }>;

type EditPick = RepairPick & { readonly repair: EditRepair };

const isEditPick = (pick: RepairPick): pick is EditPick =>
  pick.repair.op === 'delete' || pick.repair.op === 'set' || pick.repair.op === 'sort-history';

const applyEdit = (
  document: Record<string, unknown>,
  pick: EditPick,
  kind: DocumentKind,
): null | string => {
  const { repair } = pick;
  switch (repair.op) {
    case 'delete':
      deleteAt(document, repair.parts);
      return null;
    case 'set': {
      if (pick.name !== 'set') {
        setAt(document, repair.parts, repair.value);
        return null;
      }
      const coerced = coerceFieldValue(kind, repair.parts, pick.raw);
      if (!coerced.ok) {
        return coerced.message;
      }
      setAt(document, repair.parts, coerced.value);
      return null;
    }
    case 'sort-history':
      document.history = sortHistory([document.history].flat());
      return null;
  }
};

const applyToFile = (
  ledger: Ledger,
  entry: LoadedEntry,
  picks: readonly RepairPick[],
  now: Date,
): RepairOutcome[] => {
  const quarantine = picks.find(pick => pick.repair.op === 'quarantine');
  if (quarantine) {
    if (picks.length > 1) {
      return picks.map(pick => ({
        ...pick,
        message:
          'quarantine moves the whole file, so it cannot be combined with another repair to it',
        ok: false,
      }));
    }
    fs.mkdirSync(quarantineDir(ledger.root), { recursive: true });
    const target = path.join(
      quarantineDir(ledger.root),
      quarantineName(ledger.root, entry.rel, now),
    );
    fs.renameSync(entry.file, target);
    return [
      {
        ...quarantine,
        message: `moved ${entry.rel} to quarantine/${path.basename(target)}`,
        ok: true,
      },
    ];
  }

  const document: unknown = structuredClone(entry.document);
  assertPlainObject(document, entry.rel);
  for (const pick of picks.filter(isEditPick)) {
    const failure = applyEdit(document, pick, entry.kind);
    if (failure !== null) {
      return picks.map(other => ({ ...other, message: failure, ok: false }));
    }
  }
  const repaired = compact(document);
  const after = revalidate(ledger, entry, repaired);
  const blocking = after.filter(
    finding =>
      finding.severity === 'error' &&
      (picks.some(pick => pick.findingId === finding.id) ||
        picks.some(
          pick => pick.repair.op === 'set' && startsWith(finding.parts, pick.repair.parts),
        )),
  );
  if (blocking.length > 0) {
    const reason = blocking.map(finding => `${finding.field}: ${finding.message}`).join('; ');
    return picks.map(pick => ({
      ...pick,
      message: `refused, the file would still be invalid: ${reason}`,
      ok: false,
    }));
  }
  writeFileAtomic(entry.file, serializeDocument(entry.kind, repaired));
  return picks.map(pick => ({
    ...pick,
    message: `${pick.repair.description} in ${entry.rel}`,
    ok: true,
  }));
};

export const applyRepairs = (
  root: string,
  git: Git,
  choices: readonly RepairChoice[],
  { now, settings = NoFocusSettings }: ApplyRepairsOptions,
): AppliedRepairs => {
  const ledger = loadLedger(root, settings);
  const findings = new Map(scanLedger(ledger, git, now).map(finding => [finding.id, finding]));
  const results: RepairOutcome[] = [];
  const byFile = new Map<string, RepairPick[]>();
  for (const choice of choices) {
    const finding = findings.get(choice.findingId);
    if (!finding) {
      results.push({
        ...choice,
        message: `no finding ${choice.findingId}; run improve doctor for the current ids`,
        ok: false,
      });
      continue;
    }
    const repair = finding.repairs.find(offer => offer.name === choice.name);
    if (!repair) {
      const offered = finding.repairs.map(offer => offer.name).join(', ') || 'none';
      results.push({
        ...choice,
        message: `${choice.name} is not offered for ${finding.id} (offered: ${offered})`,
        ok: false,
      });
      continue;
    }
    const pick: RepairPick = { ...choice, finding, repair };
    if (repair.op === 'create-config' || repair.op === 'create-focus') {
      const target =
        repair.op === 'create-config' ? configPath(root) : focusConfigPath(root, repair.area);
      const rel =
        repair.op === 'create-config' ? 'config.yaml' : `focus-areas/${repair.area}/config.yaml`;
      if (fs.existsSync(target)) {
        results.push({ ...pick, message: `${rel} exists; nothing written`, ok: true });
      } else {
        const document =
          repair.op === 'create-config' ? defaultConfig(now) : defaultFocus(repair.area, { now });
        writeFileAtomic(
          target,
          serializeDocument(repair.op === 'create-config' ? 'config' : 'focus', document),
        );
        results.push({ ...pick, message: `wrote ${rel} from the template defaults`, ok: true });
      }
      continue;
    }
    const filePicks = byFile.get(finding.file);
    if (filePicks === undefined) {
      byFile.set(finding.file, [pick]);
    } else {
      filePicks.push(pick);
    }
  }
  for (const [rel, picks] of byFile) {
    results.push(...applyToFile(ledger, loadedEntryOf(ledger, rel), picks, now));
  }
  const remaining = scanLedger(loadLedger(root, settings), git, now);
  return {
    remaining,
    results: results.map(({ finding, repair, ...rest }) => ({
      ...rest,
      file: finding ? finding.file : undefined,
    })),
  };
};
