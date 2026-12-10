import type { Args } from '../cli/types.mts';
import type { Disposition, ObservationKind, Tracking } from '../schema/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  refuse,
  repeatedOption,
  requiredOption,
  save,
  sessionOption,
  stringOption,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { isOneOf } from '../guards.mts';
import { addTracking, deriveStatus, formatTimestamp, plainDisposition } from '../ledger/ledger.mts';
import { ObservationKinds, TrackingKinds } from '../schema/constants.mts';
import { isDate } from '../schema/predicates.mts';

/**
 * Defines the flags of the `handle` command that take no value.
 */
export const booleans = ['no-record'];

export const help = [
  {
    prints: 'The derived status',
    section: 'Observations',
    usage:
      'handle <id> --kind address|suppress|log|research --session <id> [--until <date>|never] ' +
      '[--no-record] [--track <kind>=<ref>[,<url>]]...',
    writes:
      '`disposition` (replacing any earlier one) and appended `tracking`, skipping an entry ' +
      'whose kind and ref one already holds; `--until` is required for `suppress` and refused ' +
      'otherwise. A `suppress` writes `record: true`, which keeps recording sightings without ' +
      'raising them, or `record: false` with `--no-record`, which discards new sightings; ' +
      '`--no-record` is refused for any other kind. `research` also writes the `research` block ' +
      'in state `researching`; recording any other kind on an observation with a `research` ' +
      'block removes the block',
  },
];

const TrackPattern = /^([a-z]+)=([^,]+)(?:,(.+))?$/;

const parseTrack = (text: string, stamp: string): Tracking => {
  const match = TrackPattern.exec(text);
  const kind = match?.at(1);
  const ref = match?.at(2);
  if (kind === undefined || ref === undefined) {
    refuse(`--track takes <kind>=<ref>[,<url>], not "${text}"`);
  }
  if (!isOneOf(TrackingKinds, kind)) {
    refuse(`--track kind must be one of ${TrackingKinds.join(', ')}`);
  }
  const url = match?.at(3);
  return { kind, ref, ...(url === undefined ? {} : { url }), at: stamp };
};

interface DispositionInput {
  readonly args: Args;
  readonly at: string;
  readonly session: string;
}

const dispositionOf = (
  kind: ObservationKind,
  { args, at, session }: DispositionInput,
): Disposition => {
  const until = stringOption(args, 'until');
  if (kind !== 'suppress') {
    if (until !== undefined) {
      refuse('--until applies only to suppress');
    }
    if (args.has('no-record')) {
      refuse('--no-record applies only to suppress');
    }
    return plainDisposition({ at, kind, session });
  }
  if (until === undefined) {
    refuse('--until is required for suppress: a date (YYYY-MM-DD) or "never"');
  }
  if (until !== 'never' && !isDate(until)) {
    refuse(`--until ${until} is not a date (YYYY-MM-DD) or "never"`);
  }
  return { at, kind, record: !args.has('no-record'), session, until };
};

export const run = defineCommand({
  options: ['kind', 'session', 'until', 'no-record', 'track'],
  run: (args, io) => {
    noExtraPositionals(args, 1);
    const { ledger, root } = open(io);
    const entry = usableObservation(ledger, positional(args, 0, 'an observation id'));
    const kind = requiredOption(args, 'kind');
    if (!isOneOf(ObservationKinds, kind)) {
      refuse(`--kind must be one of ${ObservationKinds.join(', ')}`);
    }
    const session = sessionOption(args);
    const now = io.now();
    const stamp = formatTimestamp(now);
    const disposition = dispositionOf(kind, { args, at: stamp, session });
    const tracking = repeatedOption(args, 'track').map(text => parseTrack(text, stamp));

    const document = structuredClone(entry.document);
    document.disposition = disposition;
    for (const item of tracking) {
      addTracking(document, item);
    }
    if (kind === 'research') {
      document.research = {
        agent: null,
        completed: null,
        raised: false,
        started: stamp,
        state: 'researching',
      };
    } else {
      delete document.research;
    }
    document.updated = stamp;
    save(root, { document, file: entry.file, kind: 'observation' });
    const status = deriveStatus(document, now);
    return succeed(status, { disposition: document.disposition, id: document.id, status });
  },
});
