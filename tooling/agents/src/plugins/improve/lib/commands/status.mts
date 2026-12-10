import type { HelpRow } from '../cli/types.mts';

import { defineCommand, noExtraPositionals, open, withSkipped } from '../cli/command.mts';
import { Statuses } from '../ledger/constants.mts';
import {
  areaDefinition,
  deriveStatus,
  isUsable,
  isUsableArea,
  usableObservations,
} from '../ledger/ledger.mts';

export const help: HelpRow[] = [
  {
    prints:
      'Counts per focus area: open, handled, logged, resolved, suppressed (recording or not), ' +
      'researching, findings; unhandled candidates per session file; files with `error` findings',
    section: 'Ledger',
    usage: 'status',
    writes: 'Nothing',
  },
];

export const run = defineCommand({
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const { ledger } = open(io);
    const now = io.now();
    const areas = ledger.areas.map(area => {
      const derived = usableObservations(ledger)
        .filter(entry => entry.context.dir === area.id)
        .map(entry => deriveStatus(entry.document, now));
      const counts = Object.fromEntries(
        Statuses.map(status => [status, derived.filter(item => item === status).length]),
      );
      return {
        counts,
        id: area.id,
        status: isUsableArea(area) ? areaDefinition(area).status : null,
      };
    });
    const sessions = ledger.sessions.filter(isUsable).map(entry => ({
      session: entry.document.session,
      unhandled: entry.document.candidates.filter(candidate => !candidate.handled).length,
    }));
    const lines = [
      ...areas.map(
        area =>
          `${area.id}${area.status === 'retired' ? ' (retired)' : ''}: ` +
          `${Statuses.map(status => `${area.counts[status]} ${status}`).join(', ')}`,
      ),
      ...(areas.length === 0 ? ['no focus areas'] : []),
      ...sessions.map(
        session =>
          `session ${session.session}: ${session.unhandled} unhandled ` +
          `candidate${session.unhandled === 1 ? '' : 's'}`,
      ),
    ];
    return withSkipped(ledger, lines.join('\n'), { areas, sessions });
  },
});
