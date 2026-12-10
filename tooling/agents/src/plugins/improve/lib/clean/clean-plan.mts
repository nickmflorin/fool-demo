import fs from 'node:fs';

import { DateTime } from 'luxon';

import type {
  CleanFlag,
  CleanPlan,
  CleanProposal,
  PlannedProposal,
  PromoteStep,
} from './types.mts';
import type { Git } from '../git/types.mts';
import type { Ledger, LedgerFocusArea, ObservationEntry, UsableEntry } from '../ledger/types.mts';
import type { Candidate, HistoryEntry, SessionFile } from '../schema/types.mts';

import { isPlainObject } from '../guards.mts';
import {
  canonicalJson,
  definedAreaIds,
  findArea,
  foldDetails,
  isSuppressActive,
  isUsable,
  isUsableArea,
  sightingWindowOf,
  usableObservations,
} from '../ledger/ledger.mts';
import { focusDir, observationsDir, relativeTo } from '../ledger/paths.mts';
import { describeFinding, scanLedger } from '../ledger/repair.mts';
import { findingId } from '../schema/findings.mts';
import { isDate } from '../schema/predicates.mts';

interface BlockedCandidate {
  readonly candidate: Candidate;
  readonly index: number;
  readonly reason: string;
}

type CandidateVerdict =
  | { readonly blocked: BlockedCandidate; readonly kind: 'blocked'; readonly step?: never }
  | { readonly blocked?: never; readonly kind: 'step'; readonly step: PromoteStep };

interface PromotionContext {
  readonly ledger: Ledger;
  readonly observations: ReadonlyMap<string, ObservationEntry>;
}

interface PromotionPlan {
  readonly flags: CleanFlag[];
  readonly proposals: CleanProposal[];
}

const StaleMs = 14 * 86400000;

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

interface KeptSighting {
  anchor: DateTime;
  readonly entry: HistoryEntry;
}

const isWithinWindow = (
  item: HistoryEntry,
  { anchor }: KeptSighting,
  windowMinutes: number,
): boolean =>
  windowMinutes > 0 &&
  DateTime.fromISO(item.at, { setZone: true }).diff(anchor, 'minutes').minutes < windowMinutes;

/**
 * Collapses the sightings of an observation's history that recording would have folded together
 * under a window of `windowMinutes`, on a copy.
 *
 * A window of zero or less merges identical details alone.
 */
export const collapseObservationHistory = (
  history: readonly HistoryEntry[],
  windowMinutes: number,
): HistoryEntry[] => {
  const kept: KeptSighting[] = [];
  for (const item of history) {
    const last = kept.at(-1);
    const sameDetails =
      last?.entry.session === item.session &&
      canonicalJson(last.entry.details) === canonicalJson(item.details);
    const latest = kept.findLast(({ entry }) => entry.session === item.session);
    const target = sameDetails ? last : latest;
    if (target === undefined || !(sameDetails || isWithinWindow(item, target, windowMinutes))) {
      const entry = structuredClone(item);
      kept.push({ anchor: DateTime.fromISO(entry.lastSeen, { setZone: true }), entry });
      continue;
    }
    target.entry.count += item.count;
    if (Date.parse(item.lastSeen) > Date.parse(target.entry.lastSeen)) {
      target.entry.lastSeen = item.lastSeen;
    }
    if (sameDetails) {
      target.anchor = DateTime.fromISO(target.entry.lastSeen, { setZone: true });
    } else {
      foldDetails(target.entry, item.details);
    }
  }
  return kept.map(({ entry }) => entry);
};

export const hasUsableFocusArea = (ledger: Ledger, id: string): boolean => {
  const area = findArea(ledger, id);
  return area !== null && isUsableArea(area);
};

const lastActivity = (document: SessionFile): number =>
  Math.max(
    Date.parse(document.started),
    ...document.candidates.map(candidate => Date.parse(candidate.staged)),
  );

const reopenProposals = (ledger: Ledger, now: Date): CleanProposal[] =>
  usableObservations(ledger)
    .filter(({ document }) => {
      const { disposition, resolution } = document;
      if (disposition?.kind !== 'suppress' || !isDate(disposition.until)) {
        return false;
      }
      if (resolution && (resolution.kind === 'fixed' || resolution.kind === 'noop')) {
        return false;
      }
      return !isSuppressActive(disposition, now);
    })
    .map(
      (entry): CleanProposal => ({
        entry,
        file: entry.rel,
        group: 'reopen',
        summary:
          `reopen ${entry.document.id}: its suppress expired on ` +
          `${entry.document.disposition?.until}`,
      }),
    );

const collapseProposals = (ledger: Ledger): CleanProposal[] =>
  usableObservations(ledger).flatMap((entry): CleanProposal[] => {
    const { history, id } = entry.document;
    const windowMinutes = sightingWindowOf(ledger);
    const merged = history.length - collapseObservationHistory(history, windowMinutes).length;
    if (merged === 0) {
      return [];
    }
    const exact = history.length - collapseObservationHistory(history, 0).length;
    return [
      {
        entry,
        file: entry.rel,
        group: 'collapse',
        summary:
          merged > exact
            ? `fold ${plural(merged, 'sighting')} of ${id} within the ` +
              `${windowMinutes}-minute window into count`
            : `re-collapse ${plural(merged, 'neighboring sighting')} of ${id} into count`,
      },
    ];
  });

const judgeCandidate = (
  candidate: Candidate,
  index: number,
  { ledger, observations }: PromotionContext,
): CandidateVerdict => {
  const target = candidate.observation ?? candidate.match;
  if (target !== null) {
    const observation = observations.get(target);
    return observation?.usable
      ? {
          kind: 'step',
          step: { candidate, observation, op: candidate.observation === null ? 'occur' : 'log' },
        }
      : {
          blocked: { candidate, index, reason: `${target} is not a usable observation` },
          kind: 'blocked',
        };
  }
  if (candidate.focus !== null && hasUsableFocusArea(ledger, candidate.focus)) {
    return { kind: 'step', step: { candidate, focus: candidate.focus, op: 'add' } };
  }
  return {
    blocked: {
      candidate,
      index,
      reason:
        candidate.focus === null
          ? 'it names no focus area'
          : `the focus area ${candidate.focus} is not usable`,
    },
    kind: 'blocked',
  };
};

const blockedFlag = (session: UsableEntry<'session'>, blocked: BlockedCandidate): CleanFlag => ({
  code: 'candidate-not-promotable',
  field: `candidates[${blocked.index}]`,
  file: session.rel,
  id: findingId(session.rel, `candidates[${blocked.index}]`, 'candidate-not-promotable'),
  message:
    `candidate ${blocked.candidate.key} of a session idle for more than 14 days cannot be ` +
    `promoted: ${blocked.reason}`,
  severity: 'warning',
});

const promoteProposals = (ledger: Ledger, now: Date): PromotionPlan => {
  const context: PromotionContext = {
    ledger,
    observations: new Map(ledger.observations.map(entry => [entry.context.name, entry])),
  };
  const judged = ledger.sessions
    .filter(isUsable)
    .filter(
      entry =>
        entry.document.candidates.length > 0 &&
        now.getTime() - lastActivity(entry.document) > StaleMs,
    )
    .map(entry => ({
      entry,
      verdicts: entry.document.candidates.flatMap((candidate, index): CandidateVerdict[] =>
        candidate.handled ? [] : [judgeCandidate(candidate, index, context)],
      ),
    }));
  return {
    flags: judged.flatMap(({ entry, verdicts }) =>
      verdicts.flatMap(verdict =>
        verdict.kind === 'blocked' ? [blockedFlag(entry, verdict.blocked)] : [],
      ),
    ),
    proposals: judged.flatMap(({ entry, verdicts }): CleanProposal[] => {
      const steps = verdicts.flatMap(verdict => (verdict.kind === 'step' ? [verdict.step] : []));
      return steps.length === verdicts.length
        ? [
            {
              entry,
              file: entry.rel,
              group: 'promote',
              steps,
              summary:
                `promote ${plural(steps.length, 'unhandled candidate')} of session ` +
                `${entry.document.session} to log, then delete ${entry.rel}`,
            },
          ]
        : [];
    }),
  };
};

const deleteSessionProposals = (ledger: Ledger, now: Date): CleanProposal[] =>
  ledger.sessions
    .filter(isUsable)
    .filter(
      entry =>
        entry.document.candidates.length === 0 &&
        now.getTime() - Date.parse(entry.document.started) > StaleMs,
    )
    .map(
      (entry): CleanProposal => ({
        entry,
        file: entry.rel,
        group: 'delete-session',
        summary: `delete ${entry.rel}, which has no candidates`,
      }),
    );

const holdsOnly = (dir: string, names: readonly string[]): boolean =>
  fs.readdirSync(dir).every(name => names.includes(name));

const unreadableState = (area: LedgerFocusArea): 'empty' | 'missing' | 'unreadable' => {
  if (area.entry === null) {
    return 'missing';
  }
  if (area.entry.text === null || area.entry.text.trim() === '') {
    return 'empty';
  }
  return 'unreadable';
};

const removeFocusProposals = (ledger: Ledger): CleanProposal[] =>
  ledger.areas.flatMap((area): CleanProposal[] => {
    if (area.source !== 'ledger' || (area.entry !== null && isPlainObject(area.entry.document))) {
      return [];
    }
    const dir = focusDir(ledger.root, area.id);
    const observations = observationsDir(ledger.root, area.id);
    if (!holdsOnly(dir, ['config.yaml', 'observations'])) {
      return [];
    }
    if (fs.existsSync(observations) && fs.readdirSync(observations).length > 0) {
      return [];
    }
    return [
      {
        area,
        file: relativeTo(ledger.root, dir),
        group: 'remove-focus',
        summary:
          `remove focus-areas/${area.id}: its config.yaml is ${unreadableState(area)} and it ` +
          `holds no observation`,
      },
    ];
  });

const strandProposals = (ledger: Ledger): CleanProposal[] => {
  const areaIds = definedAreaIds(ledger.areas);
  return ledger.observations.flatMap((entry): CleanProposal[] => {
    const source = entry.document;
    if (areaIds.has(entry.context.dir) || !isPlainObject(source)) {
      return [];
    }
    const errors = entry.findings.filter(finding => finding.severity === 'error');
    if (!(errors.length > 0 && errors.every(finding => finding.code === 'dangling-focus'))) {
      return [];
    }
    return [
      {
        entry,
        file: entry.rel,
        group: 'strand',
        needsArea: true,
        source,
        summary:
          `move ${entry.context.name} out of the removed focus area ${entry.context.dir} into a ` +
          `named area`,
      },
    ];
  });
};

const researchFlags = (ledger: Ledger, now: Date): CleanFlag[] =>
  usableObservations(ledger)
    .filter(
      ({ document }) =>
        document.disposition?.kind === 'research' &&
        document.research?.state === 'researching' &&
        now.getTime() - Date.parse(document.research.started) > StaleMs,
    )
    .map(
      (entry): CleanFlag => ({
        code: 'research-stale',
        field: 'research.started',
        file: entry.rel,
        id: findingId(entry.rel, 'research.started', 'research-stale'),
        message:
          `${entry.document.id} has been researching since ${entry.document.research?.started}, ` +
          `more than 14 days`,
        severity: 'warning',
      }),
    );

export const planClean = (ledger: Ledger, git: Git, now: Date): CleanPlan => {
  const promotion = promoteProposals(ledger, now);
  return {
    flags: [
      ...scanLedger(ledger, git, now).map(finding => ({
        code: finding.code,
        doctor: describeFinding(finding),
        field: finding.field,
        file: finding.file,
        id: finding.id,
        message: finding.message,
        severity: finding.severity,
      })),
      ...promotion.flags,
      ...researchFlags(ledger, now),
    ],
    proposals: [
      ...reopenProposals(ledger, now),
      ...promotion.proposals,
      ...collapseProposals(ledger),
      ...deleteSessionProposals(ledger, now),
      ...removeFocusProposals(ledger),
      ...strandProposals(ledger),
    ].map((proposal): PlannedProposal => {
      const id = findingId(proposal.file, '', `clean:${proposal.group}`);
      return {
        ...proposal,
        command: `improve clean apply ${id}${proposal.needsArea ? '=<focus-id>' : ''}`,
        id,
      };
    }),
  };
};
