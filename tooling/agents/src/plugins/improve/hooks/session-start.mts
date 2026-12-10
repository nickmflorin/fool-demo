import fs from 'node:fs';
import path from 'node:path';

import type { HookHandler } from '../lib/hook-runtime/types.mts';
import type { Ledger } from '../lib/ledger/types.mts';
import type { Settings } from '../lib/schema/types.mts';

import { readFocusSettings } from '../lib/focus-areas/focus-settings.mts';
import {
  CliPath,
  describeCorruptedEntry,
  describeThrown,
  ProtocolTemplatePath,
} from '../lib/hook-runtime/runtime.mts';
import {
  areaDefinition,
  isUsable,
  isUsableArea,
  loadLedger,
  saveDocument,
} from '../lib/ledger/ledger.mts';
import {
  ledgerExists,
  legacyLedgerExists,
  LegacyLedgerRelative,
  locateLedger,
} from '../lib/ledger/paths.mts';
import { isSessionId } from '../lib/schema/predicates.mts';
import {
  newSession,
  readSession,
  renderProtocol,
  resumeSession,
  settingsFromEnvironment,
  unhandledCandidates,
} from '../lib/session/session.mts';

interface RecordSessionInput {
  readonly cwd: string;
  readonly now: Date;
  readonly root: string;
  readonly sessionId: string;
  readonly settings: Settings;
}

interface ProtocolInput {
  readonly sessionId: string;
  readonly settings: Settings;
}

const NoLedgerLine = 'improve: no ledger for this repository; /improve:init creates one';
const LegacyLedgerLine =
  `improve: the ledger is at the old location ${LegacyLedgerRelative}; ` + '/improve:init moves it';
const NoAreasLine = 'improve: no active focus areas; /improve:focus new defines one';
const OpenFocusLine =
  "Under this repository's settings you may also stage something no focus area describes: run " +
  '`candidate add` without `--focus`.';

const recordSession = ({ cwd, now, root, sessionId, settings }: RecordSessionInput): string[] => {
  const { entry, file } = readSession(root, sessionId);
  if (entry !== null && !entry.usable) {
    return [`${describeCorruptedEntry(entry)}; the session file was left untouched`];
  }
  const document =
    entry === null
      ? newSession({ cwd, now, sessionId, settings })
      : resumeSession(entry.document, { cwd, settings });
  const unwritten = `the session file ${sessionId}.yaml could not be written`;
  let saved: ReturnType<typeof saveDocument>;
  try {
    saved = saveDocument(root, 'session', file, document);
  } catch (error) {
    return [`${unwritten}: ${describeThrown(error)}`];
  }
  return saved.ok ? [] : [unwritten];
};

/**
 * Counts the unhandled candidates of the sessions that have ended, leaving out the current one.
 *
 * The ledger is shared across worktrees, so a session without an `ended` marker may be running
 * elsewhere, and counting its candidates would report them as left over from an earlier session.
 */
const earlierUnhandled = (ledger: Ledger, sessionId: null | string): number =>
  ledger.sessions
    .filter(isUsable)
    .reduce(
      (total, entry) =>
        entry.document.session === sessionId || entry.document.ended === undefined
          ? total
          : total + unhandledCandidates(entry.document).length,
      0,
    );

const protocolText = (ledger: Ledger, { sessionId, settings }: ProtocolInput): string => {
  const areas = ledger.areas
    .filter(isUsableArea)
    .map(areaDefinition)
    .filter(definition => definition.status === 'active');
  if (areas.length === 0) {
    return NoAreasLine;
  }
  const protocol = renderProtocol(fs.readFileSync(ProtocolTemplatePath, 'utf8'), {
    areas,
    cli: CliPath,
    sessionId,
  }).trimEnd();
  return settings.focus === 'open' ? `${protocol}\n\n${OpenFocusLine}` : protocol;
};

export const handler: HookHandler = (input, { cwd: processDirectory, environment, now }) => {
  const cwd = typeof input.cwd === 'string' ? input.cwd : processDirectory;
  const located = locateLedger(path.resolve(processDirectory, cwd));
  if (!located.ok || !ledgerExists(located.root)) {
    const line =
      located.ok && legacyLedgerExists(located.checkout) ? LegacyLedgerLine : NoLedgerLine;
    return { stdout: `${line}\n` };
  }
  const ledger = loadLedger(located.root, readFocusSettings(located));
  const corrupted = ledger.entries.filter(entry => !entry.usable);
  const settingsErrors = ledger.findings.filter(
    finding => finding.repairable === false && finding.severity === 'error',
  );
  const settings = settingsFromEnvironment(environment);
  const sessionId =
    typeof input.session_id === 'string' && isSessionId(input.session_id) ? input.session_id : null;
  const sessionNotes =
    sessionId === null
      ? ['the hook input carries no usable session_id, so no session file was written']
      : recordSession({ cwd, now, root: located.root, sessionId, settings });
  const earlier = earlierUnhandled(ledger, sessionId);
  const lines = [
    ...(corrupted.length > 0
      ? [
          `improve: ${corrupted.length} ledger file(s) are corrupted; run /improve:clean to ` +
            'repair them',
        ]
      : []),
    protocolText(ledger, { sessionId: sessionId ?? '<session id>', settings }),
    ...(earlier > 0
      ? [`${earlier} candidates from an earlier session await /improve:handle all`]
      : []),
  ];
  return {
    stderr: [
      ...corrupted.map(describeCorruptedEntry),
      ...settingsErrors.map(finding => `${finding.file} ${finding.field}: ${finding.message}`),
      ...sessionNotes,
    ],
    stdout: `${lines.join('\n\n')}\n`,
  };
};
