import type { Args, HelpRow, Io, OptionValue } from '../cli/types.mts';
import type { Git } from '../git/types.mts';
import type { Observation, Resolution, Tracking, TrackingKind } from '../schema/types.mts';

import { createArgs } from '../cli/cli.mts';
import {
  defineCommand,
  noExtraPositionals,
  open,
  refuse,
  stringOption,
  withSkipped,
} from '../cli/command.mts';
import { deriveStatus, usableObservations } from '../ledger/ledger.mts';

import { resolveObservation } from './resolve.mts';

type Outcome =
  | { readonly commit: string; readonly kind: 'fixed' }
  | { readonly commit?: never; readonly kind: 'in-flight' };

type Via = { readonly kind: 'branch' | 'session'; readonly ref: string };

type ViaOutcome = Outcome & { readonly via: Via };

type TrackingVerdict =
  | {
      readonly kind: 'not-judged';
      readonly notJudged: NotJudged;
      readonly outcome?: never;
      readonly unresolved?: never;
    }
  | {
      readonly kind: 'outcome';
      readonly notJudged?: never;
      readonly outcome: ViaOutcome;
      readonly unresolved?: never;
    }
  | {
      readonly kind: 'unresolved';
      readonly notJudged?: never;
      readonly outcome?: never;
      readonly unresolved: Unresolved;
    };

interface SyncResolution {
  readonly commit: null | string;
  readonly id: string;
  readonly kind: Outcome['kind'];
  readonly previous: null | Resolution['kind'];
  readonly status: unknown;
  readonly via: Via;
}

interface Unresolved {
  readonly id: string;
  readonly kind: Extract<TrackingKind, 'issue' | 'pr'>;
  readonly ref: string;
  readonly url: null | string;
}

interface NotJudged {
  readonly id: string;
  readonly ref: string;
}

interface FetchReport {
  readonly attempted: boolean;
  readonly message: null | string;
  readonly ok: boolean | null;
}

interface SyncContext {
  readonly git: Git;
  readonly hasMain: boolean;
  readonly horizon: null | number;
  readonly sessionIds: ReadonlySet<string>;
}

interface ResolveOptions {
  readonly dryRun: boolean;
  readonly io: Io;
}

/**
 * Defines the options `sync` takes as flags, which carry no value.
 */
export const booleans = ['dry-run'];

export const help: HelpRow[] = [
  {
    prints:
      'Every resolution it set (with `--dry-run`, every one it would set), and every `issue` and ' +
      '`pr` reference in the window it cannot resolve, for the skill to resolve through ' +
      '`config.tracker`',
    section: 'Sessions and Sync',
    usage: 'sync [--since <duration>] [--all] [--no-fetch] [--dry-run]',
    writes:
      'The only command that reads git to resolve observations. Runs `git fetch --prune origin` ' +
      'unless `--no-fetch`, so a branch deleted on origin stops counting as in-flight, and ' +
      'carries on against the last fetched `origin/main` when the fetch fails. For every `open` ' +
      'or `handled` observation, a `branch` tracking entry sets `fixed` when the branch tip is ' +
      'an ancestor of `origin/main` (commit: the merge commit that brought it in, found by `git ' +
      'log origin/main --merges --ancestry-path`, else the tip) and `in-flight` when the branch ' +
      'exists unmerged, and changes nothing when the branch is gone; a `session` tracking entry ' +
      'sets `in-flight` while its session file exists. `fixed` outranks `in-flight` across ' +
      'entries. Never changes a `fixed` resolution, never replaces `in-pr` with `in-flight`, and ' +
      'skips a write that would change nothing. Writes through `resolve --source sync`. ' +
      'Considers only tracking entries newer than `--since` (default 14d; `<n>h`, `<n>d` or ' +
      '`<n>w`) unless `--all`. With `--dry-run`, writes nothing to the ledger (the fetch still ' +
      'runs unless `--no-fetch`)',
  },
];

const DefaultSince = '14d';
const UnitMs = { d: 86400000, h: 3600000, w: 604800000 };
const SincePattern = /^([1-9][0-9]*)([hdw])$/;

const isSinceUnit = (value: string): value is keyof typeof UnitMs => Object.hasOwn(UnitMs, value);

const parseSince = (text: string): number => {
  const match = SincePattern.exec(text);
  const unit = match?.[2];
  if (match === null || unit === undefined || !isSinceUnit(unit)) {
    refuse(`--since takes a duration such as 14d, 2w or 36h, not "${text}"`);
  }
  return Number(match[1]) * UnitMs[unit];
};

const argsOf = (positionals: string[], values: Record<string, null | string | undefined>): Args => {
  const options = Object.fromEntries(
    Object.entries(values).flatMap(([key, value]): [string, OptionValue[]][] =>
      value === undefined || value === null ? [] : [[key, [value]]],
    ),
  );
  return createArgs(positionals, options);
};

const fetchOrigin = (git: Git, skip: boolean): FetchReport => {
  if (skip) {
    return { attempted: false, message: null, ok: null };
  }
  const fetched = git.fetch();
  return {
    attempted: true,
    message: fetched.ok
      ? 'fetched origin'
      : `git fetch origin failed (${fetched.stderr}); continuing against the last fetched ` +
        `origin/main`,
    ok: fetched.ok,
  };
};

const branchOutcome = (git: Git, ref: string): null | Outcome => {
  const tip = git.branchTip(ref);
  if (tip === null) {
    return null;
  }
  if (!git.isAncestor(tip, 'origin/main')) {
    return { kind: 'in-flight' };
  }
  const merge = git.mergeCommitFor(tip, 'origin/main');
  const firstParent = merge === null ? null : git.resolve(`${merge}^1`);
  const broughtIn = merge !== null && firstParent !== null && !git.isAncestor(tip, firstParent);
  return { commit: broughtIn ? merge : tip, kind: 'fixed' };
};

const judgeTrackingItem = (
  item: Tracking,
  id: string,
  { git, hasMain, sessionIds }: SyncContext,
): TrackingVerdict[] => {
  switch (item.kind) {
    case 'branch': {
      if (!hasMain) {
        return [{ kind: 'not-judged', notJudged: { id, ref: item.ref } }];
      }
      const outcome = branchOutcome(git, item.ref);
      return outcome === null
        ? []
        : [{ kind: 'outcome', outcome: { ...outcome, via: { kind: 'branch', ref: item.ref } } }];
    }
    case 'handoff':
    case 'plan':
      return [];
    case 'issue':
    case 'pr':
      return [
        {
          kind: 'unresolved',
          unresolved: { id, kind: item.kind, ref: item.ref, url: item.url ?? null },
        },
      ];
    case 'session':
      return sessionIds.has(item.ref)
        ? [
            {
              kind: 'outcome',
              outcome: { kind: 'in-flight', via: { kind: 'session', ref: item.ref } },
            },
          ]
        : [];
  }
};

const unchanged = (current: Resolution | undefined, chosen: Outcome): boolean =>
  current !== undefined &&
  (current.kind === 'fixed' ||
    (current.kind === 'in-pr' && chosen.kind === 'in-flight') ||
    current.kind === chosen.kind);

const resolutionsFor = (
  document: Observation,
  outcomes: readonly ViaOutcome[],
  { dryRun, io }: ResolveOptions,
): SyncResolution[] => {
  const chosen =
    outcomes.find(outcome => outcome.kind === 'fixed') ??
    outcomes.find(outcome => outcome.kind === 'in-flight');
  if (chosen === undefined || unchanged(document.resolution, chosen)) {
    return [];
  }
  const status = dryRun
    ? null
    : resolveObservation(
        argsOf([document.id], {
          commit: chosen.commit,
          kind: chosen.kind,
          pr: document.resolution?.pr,
          source: 'sync',
        }),
        io,
      ).data.status;
  return [
    {
      commit: chosen.commit ?? null,
      id: document.id,
      kind: chosen.kind,
      previous: document.resolution?.kind ?? null,
      status,
      via: chosen.via,
    },
  ];
};

/**
 * Defines the `sync` command, which sets observation resolutions from what git holds and reports
 * the tracker references it cannot resolve.
 */
export const run = defineCommand({
  options: ['since', 'all', 'no-fetch', 'dry-run'],
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const dryRun = args.has('dry-run');
    const sinceText = stringOption(args, 'since');
    const all = args.has('all');
    if (all && sinceText !== undefined) {
      refuse('--since and --all cannot be combined');
    }
    const windowMs = all ? null : parseSince(sinceText ?? DefaultSince);
    const { git, ledger } = open(io);
    const fetch = fetchOrigin(git, args.has('no-fetch'));
    const now = io.now();
    const context: SyncContext = {
      git,
      hasMain: git.hasOriginMain(),
      horizon: windowMs === null ? null : now.getTime() - windowMs,
      sessionIds: new Set(ledger.sessions.map(entry => entry.context.name)),
    };
    const judged = usableObservations(ledger)
      .filter(({ document }) => {
        const status = deriveStatus(document, now);
        return status === 'open' || status === 'handled';
      })
      .map(({ document }) => ({
        document,
        verdicts: document.tracking.flatMap(item =>
          context.horizon !== null && Date.parse(item.at) <= context.horizon
            ? []
            : judgeTrackingItem(item, document.id, context),
        ),
      }));
    const notJudged = judged.flatMap(({ verdicts }) =>
      verdicts.flatMap(verdict => (verdict.kind === 'not-judged' ? [verdict.notJudged] : [])),
    );
    const unresolved = judged.flatMap(({ verdicts }) =>
      verdicts.flatMap(verdict => (verdict.kind === 'unresolved' ? [verdict.unresolved] : [])),
    );
    const resolutions = judged.flatMap(({ document, verdicts }) =>
      resolutionsFor(
        document,
        verdicts.flatMap(verdict => (verdict.kind === 'outcome' ? [verdict.outcome] : [])),
        { dryRun, io },
      ),
    );
    const lines = [
      ...(fetch.message !== null && !fetch.ok ? [fetch.message] : []),
      ...(!context.hasMain && notJudged.length > 0
        ? [
            `no origin/main, so ${notJudged.length} branch ` +
              `reference${notJudged.length === 1 ? ' was' : 's were'} not judged`,
          ]
        : []),
      ...resolutions.map(
        item =>
          `${dryRun ? 'would set' : 'set'} ${item.id} ` +
          `${item.kind}${item.commit ? ` ${item.commit}` : ''} (${item.via.kind} ${item.via.ref})`,
      ),
      ...unresolved.map(
        item => `unresolved ${item.id} ${item.kind} ${item.ref}${item.url ? ` ${item.url}` : ''}`,
      ),
    ];
    return withSkipped(ledger, lines.length === 0 ? 'nothing to resolve' : lines.join('\n'), {
      dryRun,
      fetch,
      notJudged,
      resolutions,
      since: all ? null : (sinceText ?? DefaultSince),
      unresolved,
    });
  },
});
