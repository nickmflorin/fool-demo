import type { Args, HelpRow, Io, SuccessResult } from '../cli/types.mts';

import {
  defineCommand,
  noExtraPositionals,
  open,
  positional,
  refuse,
  requiredOption,
  save,
  stringOption,
  succeed,
  usableObservation,
} from '../cli/command.mts';
import { isOneOf } from '../guards.mts';
import { deriveStatus, formatTimestamp } from '../ledger/ledger.mts';
import { CommitPattern, ResolutionKinds, ResolutionSources } from '../schema/constants.mts';

export const help: HelpRow[] = [
  {
    prints: 'The derived status',
    section: 'Observations',
    usage:
      'resolve <id> --kind fixed|in-pr|in-flight|noop --source sync|handle|clean [--pr <n>] ' +
      '[--commit <sha>]',
    writes:
      '`resolution`, replacing any earlier one; `fixed` requires `--commit`, and `--commit` is ' +
      'refused for any other kind',
  },
];

export const resolveObservation = (args: Args, io: Io): SuccessResult => {
  noExtraPositionals(args, 1);
  const { ledger, root } = open(io);
  const entry = usableObservation(ledger, positional(args, 0, 'an observation id'));
  const kind = requiredOption(args, 'kind');
  if (!isOneOf(ResolutionKinds, kind)) {
    refuse(`--kind must be one of ${ResolutionKinds.join(', ')}`);
  }
  const source = requiredOption(args, 'source');
  if (!isOneOf(ResolutionSources, source)) {
    refuse(`--source must be one of ${ResolutionSources.join(', ')}`);
  }
  const commit = stringOption(args, 'commit');
  if (kind === 'fixed' && commit === undefined) {
    refuse('a fixed resolution requires --commit, the commit on main');
  }
  if (kind !== 'fixed' && commit !== undefined) {
    refuse('--commit applies only to fixed');
  }
  if (commit !== undefined && !CommitPattern.test(commit)) {
    refuse(`--commit ${commit} is not a commit sha`);
  }
  const pr = stringOption(args, 'pr');
  const now = io.now();
  const stamp = formatTimestamp(now);
  const document = structuredClone(entry.document);
  document.resolution = {
    kind,
    ...(pr === undefined ? {} : { pr }),
    ...(commit === undefined ? {} : { commit }),
    at: stamp,
    source,
  };
  document.updated = stamp;
  save(root, { document, file: entry.file, kind: 'observation' });
  const status = deriveStatus(document, now);
  return succeed(status, { id: document.id, resolution: document.resolution, status });
};

export const run = defineCommand({
  options: ['kind', 'source', 'pr', 'commit'],
  run: resolveObservation,
});
