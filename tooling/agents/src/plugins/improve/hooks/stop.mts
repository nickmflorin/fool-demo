import path from 'node:path';

import type { TurnDecision } from '@tooling/lib/claude-hooks';
import { renderAnswer } from '@tooling/lib/claude-hooks';

import type { HookHandler } from '../lib/hook-runtime/types.mts';
import type { Ledger, UsableEntry } from '../lib/ledger/types.mts';
import type { StopDecision } from '../lib/session/types.mts';

import { readFocusSettings } from '../lib/focus-areas/focus-settings.mts';
import { describeCorruptedEntry, describeThrown } from '../lib/hook-runtime/runtime.mts';
import { loadLedger, usableObservations } from '../lib/ledger/ledger.mts';
import { ledgerExists, locateLedger } from '../lib/ledger/paths.mts';
import { isSessionId } from '../lib/schema/predicates.mts';
import {
  readSession,
  saveOrThrow,
  settingsFromEnvironment,
  stopDecision,
} from '../lib/session/session.mts';

interface MarkRaisedInput {
  readonly findings: readonly UsableEntry<'observation'>[];
  readonly keys: readonly string[];
  readonly root: string;
  readonly session: null | UsableEntry<'session'>;
}

const pendingFindings = (ledger: Ledger): UsableEntry<'observation'>[] =>
  usableObservations(ledger).filter(
    entry =>
      entry.document.research?.state === 'findings-ready' &&
      entry.document.research.raised === false,
  );

const markRaised = ({ findings, keys, root, session }: MarkRaisedInput): void => {
  const raisedKeys = new Set(keys);
  if (session !== null && raisedKeys.size > 0) {
    const candidates = session.document.candidates.map(candidate =>
      raisedKeys.has(candidate.key) ? { ...candidate, raised: true } : candidate,
    );
    saveOrThrow(root, {
      document: { ...session.document, candidates },
      file: session.file,
      kind: 'session',
    });
  }
  for (const entry of findings) {
    saveOrThrow(root, {
      document: {
        ...entry.document,
        research: { ...entry.document.research, raised: true },
      },
      file: entry.file,
      kind: 'observation',
    });
  }
};

const tryMarkRaised = (input: MarkRaisedInput): null | string => {
  try {
    markRaised(input);
  } catch (error) {
    return describeThrown(error);
  }
  return null;
};

const turnDecisionOf = (decision: Exclude<StopDecision, { kind: 'silent' }>): TurnDecision => {
  switch (decision.kind) {
    case 'block':
      return { decision: 'block', reason: decision.reason };
    case 'notice':
      return { systemMessage: decision.message };
  }
};

export const handler: HookHandler = (input, { cwd: processDirectory, environment }) => {
  const cwd = typeof input.cwd === 'string' ? input.cwd : processDirectory;
  const located = locateLedger(path.resolve(processDirectory, cwd));
  if (!located.ok || !ledgerExists(located.root)) {
    return {};
  }
  const sessionId =
    typeof input.session_id === 'string' && isSessionId(input.session_id) ? input.session_id : null;
  const session = sessionId === null ? null : readSession(located.root, sessionId).entry;
  if (session !== null && !session.usable) {
    return {
      stderr: [
        `${describeCorruptedEntry(session)}; its candidates were not raised and the file was ` +
          'left untouched',
      ],
    };
  }
  const ledger = loadLedger(located.root, readFocusSettings(located));
  const findings = pendingFindings(ledger);
  const decision = stopDecision({
    fallbackRaise: settingsFromEnvironment(environment).raise,
    findings: findings.map(entry => entry.document),
    observations: usableObservations(ledger).map(entry => entry.document),
    sessionDocument: session?.document ?? null,
    sessionId: sessionId ?? '<session id>',
    stopHookActive: input.stop_hook_active === true,
    suppressedAreas: ledger.suppressedAreas,
  });
  if (decision.kind === 'silent') {
    markRaised({ findings: [], keys: decision.silencedKeys, root: located.root, session });
    return {};
  }
  const failure = tryMarkRaised({
    findings,
    keys: [...decision.candidateKeys, ...decision.silencedKeys],
    root: located.root,
    session,
  });
  return {
    stderr: failure === null ? [] : [`the raised flags were not saved: ${failure}`],
    stdout: `${renderAnswer(turnDecisionOf(decision))}\n`,
  };
};
