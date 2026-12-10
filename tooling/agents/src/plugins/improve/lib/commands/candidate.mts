import { DateTime } from 'luxon';

import type { Args, CommandResult, Io, OpenedLedger, SuccessResult } from '../cli/types.mts';
import type { IssueSearchResult } from '../issues/search.mts';
import type { SightingWindow } from '../ledger/ledger.mts';
import type { Ledger, UsableEntry } from '../ledger/types.mts';
import type {
  Candidate,
  CandidateIssue,
  CandidateRelation,
  Details,
  Observation,
  Option,
  SessionFile,
  Tracking,
} from '../schema/types.mts';

import {
  defineCommand,
  jsonOption,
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
  usableArea,
  usableObservation,
} from '../cli/command.mts';
import { isList, isOneOf, isPlainObject } from '../guards.mts';
import { issueQueryFromTitle } from '../issues/search.mts';
import {
  areaDefinition,
  discardsSightings,
  findObservation,
  foldDetails,
  formatTimestamp,
  isSuppressActive,
  resemblingObservations,
  sightingInWindow,
  sightingWindowOf,
} from '../ledger/ledger.mts';
import { CandidateRelations, DefaultSettings } from '../schema/constants.mts';
import { isSlug } from '../schema/predicates.mts';
import {
  newSession,
  nextCandidateKey,
  promoteCandidate,
  readSession,
  slugFromTitle,
  unrecordedSightingMessage,
} from '../session/session.mts';

type StagedCandidate = Omit<Candidate, 'options'> & { readonly options: unknown[] };

type StagedSession = Omit<SessionFile, 'candidates'> & {
  readonly candidates: StagedCandidate[];
};

type CandidateSubcommand = (args: Args, opened: OpenedLedger, io: Io) => CommandResult;

export const booleans = ['all', 'no-issue-match'];

export const help = [
  {
    prints:
      'The key, `<key> (covered by #<ref>, recorded on <id>)` for a covered candidate, or ' +
      '`not recorded: <id> is suppressed without recording` for a discarded match, or ' +
      '`not recorded: <id> was seen in this session ...` for a repeat inside the sighting window',
    section: 'Candidates',
    usage:
      'candidate add --session <id> --title <text> [--focus <id>] [--match <observation-id> | ' +
      '--id <slug>] [--description <text>] [--details <json>] [--options <json>] [--issue ' +
      '<ref>[,<url>]] [--relation covered|narrower|broader] [--no-issue-match]',
    writes:
      'A candidate in the session file; creates the file with default settings when no hook ' +
      'wrote one. Under `focus: strict`, refuses a missing `--focus` and a `--focus` that is not ' +
      'active; a `--focus` or `--match` must name a readable focus area or observation, and ' +
      '`--description` is required without `--match`. `--id` records the slug a new observation ' +
      'takes and is ignored beside `--match`; an `--id`, or the slug the title derives when ' +
      'there is none, that names an existing observation makes the candidate a match for it. ' +
      'Under `log: auto`, promotes at once and records `observation`; a match is then a repeat ' +
      'sighting, recorded as `handled: true`, and also `raised: true` when the observation is ' +
      'under an active suppress. A match for an observation under an active suppress with ' +
      '`record: false` stages nothing and writes no sighting, under either `log` setting. ' +
      '`--issue` (a leading `#` stripped) and `--relation` are stored on the candidate and ' +
      'required together, except that `--relation covered` without `--issue` takes the ' +
      'most recent issue its `--match` observation tracks. A `covered` candidate needs ' +
      '`--match` or `--focus`, promotes at once under either `log` setting, gives a new ' +
      'observation an `address` disposition, adds the issue to its `tracking` unless an ' +
      'entry of that kind and ref exists, and is recorded `handled: true` and `raised: true`; ' +
      '`narrower` and `broader` stage and promote as any other candidate and add no tracking. ' +
      'Without `--issue`, `--relation` or `--no-issue-match`, it first searches GitHub issues ' +
      '(`gh issue list`, open and closed) for the title: on a match it stages nothing and prints ' +
      '`not staged: ...` with `staged: false` and `issueMatches` in the data; when the search ' +
      'fails or `IMPROVE_ISSUE_SEARCH=off` disables it, it stages as usual, prints a notice and ' +
      'adds `issueSearch` to the data. A match for an observation the same session already saw ' +
      'inside `sightingWindowMinutes` (in its history, or as a staged candidate) stages and ' +
      'records nothing and folds `--details` into that earlier sighting, except a `covered` ' +
      'candidate, which is still recorded as covered; a candidate with no ' +
      'match whose title resembles an existing observation is still staged, with a `resembles ' +
      '<id>` notice and `resembles` in the data',
  },
  {
    prints: 'Every candidate with its flags',
    section: 'Candidates',
    usage: 'candidate list --session <id>',
    writes: 'Nothing',
  },
  {
    prints: 'The keys',
    section: 'Candidates',
    usage: 'candidate raised --session <id> [--key <k>]... | --all',
    writes: '`raised: true`',
  },
  {
    prints: 'The observation id',
    section: 'Candidates',
    usage: 'candidate promote --session <id> --key <k>',
    writes:
      "`add` (no `match`, with the candidate's `slug`, or an id derived from the title when it " +
      "has none, suffixed `-2`, `-3` on a clash) or `occur` (a `match`) from the candidate's " +
      'fields; sets `observation`. Refuses a candidate already promoted, and one with no focus ' +
      'area and no match',
  },
  {
    prints: 'The key',
    section: 'Candidates',
    usage: 'candidate drop --session <id> --key <k>',
    writes: 'Removes the candidate',
  },
  {
    prints: 'The key',
    section: 'Candidates',
    usage: 'candidate handled --session <id> --key <k>',
    writes: '`handled: true`; refuses when `observation` is null',
  },
];

const isOption = (value: unknown): value is Option =>
  isPlainObject(value) &&
  typeof value.id === 'string' &&
  typeof value.recommended === 'boolean' &&
  typeof value.summary === 'string' &&
  isList(value.touches) &&
  value.touches.every(touch => typeof touch === 'string');

const existingId = (ledger: Ledger, id: string): null | string =>
  findObservation(ledger, id) === null ? null : id;

const isSilentlySuppressed = (observation: Observation, now: Date): boolean =>
  observation.disposition?.kind === 'suppress' && isSuppressActive(observation.disposition, now);

const usableSession = (
  root: string,
  sessionId: string,
): { readonly document: null | SessionFile; readonly file: string } => {
  const { entry, file } = readSession(root, sessionId);
  if (entry !== null && !entry.usable) {
    refuse(`${entry.rel} is corrupted; run improve doctor`);
  }
  return { document: entry?.document ?? null, file };
};

const existingSession = (
  root: string,
  sessionId: string,
): { readonly document: SessionFile; readonly file: string } => {
  const session = usableSession(root, sessionId);
  if (session.document === null) {
    refuse(`no session file for ${sessionId}`);
  }
  return { document: session.document, file: session.file };
};

const candidateAt = (
  document: SessionFile,
  key: string,
): { readonly candidate: Candidate; readonly index: number } => {
  const candidate = document.candidates.find(item => item.key === key);
  if (candidate === undefined) {
    refuse(`no candidate ${key} in session ${document.session}`);
  }
  return { candidate, index: document.candidates.indexOf(candidate) };
};

const withCandidate = (
  document: StagedSession,
  index: number,
  candidate: StagedCandidate,
): StagedSession => ({
  ...document,
  candidates: document.candidates.with(index, candidate),
});

const promote = (
  { git, ledger, root }: OpenedLedger,
  io: Io,
  sessionId: string,
  candidate: Candidate,
): string =>
  promoteCandidate({
    branch: git.currentBranchIn(io.cwd),
    candidate,
    ledger,
    mainCommit: git.mainCommit(),
    now: io.now(),
    root,
    sessionId,
  });

const IssuePattern = /^#?([^#,][^,]*)(?:,(.+))?$/;

const issueOption = (args: Args): CandidateIssue | undefined => {
  const text = stringOption(args, 'issue');
  if (text === undefined) {
    return undefined;
  }
  const match = IssuePattern.exec(text);
  const ref = match?.at(1);
  if (ref === undefined) {
    refuse(`--issue takes <ref>[,<url>], not "${text}"`);
  }
  const url = match?.at(2);
  return { ref, ...(url === undefined ? {} : { url }) };
};

const relationOption = (args: Args): CandidateRelation | undefined => {
  const relation = stringOption(args, 'relation');
  if (relation !== undefined && !isOneOf(CandidateRelations, relation)) {
    refuse(`--relation must be one of ${CandidateRelations.join(', ')}`);
  }
  return relation;
};

const trackedMillis = (entry: Tracking): number =>
  DateTime.fromISO(entry.at, { setZone: true }).toMillis();

const isNewerIssue = (entry: Tracking, newest: Tracking | undefined): boolean =>
  entry.kind === 'issue' && (newest === undefined || trackedMillis(entry) >= trackedMillis(newest));

const latestIssueOf = (observation: Observation | undefined): CandidateIssue => {
  const latest = observation?.tracking.reduce<Tracking | undefined>(
    (newest, entry) => (isNewerIssue(entry, newest) ? entry : newest),
    undefined,
  );
  if (latest === undefined) {
    refuse('--relation covered without --issue needs a --match whose observation tracks an issue');
  }
  const url = latest.url ?? undefined;
  return { ref: latest.ref, ...(url === undefined ? {} : { url }) };
};

interface NoticeInputs {
  readonly check: IssueSearchResult | null;
  readonly resembling: readonly UsableEntry<'observation'>[];
}

const resemblanceNotice = (resembling: NoticeInputs['resembling']): null | string => {
  const first = resembling.at(0);
  const others = resembling.slice(1);
  return first === undefined
    ? null
    : `resembles ${first.document.id}: ${first.document.title}` +
        others.map(other => `, also ${other.document.id}`).join('') +
        `; if it is the same problem, run candidate drop --session <id> --key <key>, or ` +
        `merge <promoted id> --into ${first.document.id} where it was promoted, then rerun with ` +
        `--match ${first.document.id}`;
};

const withNotices = (result: SuccessResult, { check, resembling }: NoticeInputs): CommandResult => {
  const failedCheck = check !== null && !check.ok ? check : null;
  const notices = [
    failedCheck === null
      ? null
      : `could not check GitHub issues (${failedCheck.reason}); staged without the check`,
    resemblanceNotice(resembling),
  ].filter(notice => notice !== null);
  return notices.length === 0
    ? result
    : {
        ...result,
        data: {
          ...result.data,
          issueSearch: failedCheck === null ? undefined : { ok: false, reason: failedCheck.reason },
          resembles:
            resembling.length === 0 ? undefined : resembling.map(entry => entry.document.id),
        },
        notice: notices.join('; '),
      };
};

interface FoldContext {
  readonly details: Details | undefined;
  readonly session: ReturnType<typeof usableSession>;
  readonly window: SightingWindow;
}

interface FoldedSighting {
  readonly folded: boolean;
  readonly stamp: string;
}

const isWithinWindow = (stamp: string, { minutes, now }: SightingWindow): boolean =>
  DateTime.fromJSDate(now).diff(DateTime.fromISO(stamp, { setZone: true }), 'minutes').minutes <
  minutes;

const stagedMillis = (candidate: Candidate): number =>
  DateTime.fromISO(candidate.staged, { setZone: true }).toMillis();

const foldIntoHistory = (
  { root }: OpenedLedger,
  matched: UsableEntry<'observation'>,
  { details, window }: FoldContext,
): FoldedSighting | null => {
  const document = structuredClone(matched.document);
  const recent = sightingInWindow(document, window);
  if (recent === null) {
    return null;
  }
  const folded = details !== undefined && foldDetails(recent, details);
  if (folded) {
    document.updated = formatTimestamp(window.now);
    save(root, { document, file: matched.file, kind: 'observation' });
  }
  return { folded, stamp: recent.lastSeen };
};

const foldIntoStaged = (
  { root }: OpenedLedger,
  matched: UsableEntry<'observation'>,
  { details, session, window }: FoldContext,
): FoldedSighting | null => {
  const recent = session.document?.candidates
    .filter(
      candidate =>
        candidate.observation === null &&
        candidate.match === matched.document.id &&
        isWithinWindow(candidate.staged, window),
    )
    .toSorted((left, right) => stagedMillis(right) - stagedMillis(left))
    .at(0);
  if (session.document === null || recent === undefined) {
    return null;
  }
  const merged = { details: recent.details ?? {} };
  const folded = details !== undefined && foldDetails(merged, details);
  if (folded) {
    save(root, {
      document: withCandidate(session.document, session.document.candidates.indexOf(recent), {
        ...recent,
        details: merged.details,
      }),
      file: session.file,
      kind: 'session',
    });
  }
  return { folded, stamp: recent.staged };
};

const foldRepeatSighting = (
  opened: OpenedLedger,
  matched: UsableEntry<'observation'>,
  context: FoldContext,
): null | SuccessResult => {
  const earlier =
    foldIntoHistory(opened, matched, context) ??
    (context.window.minutes > 0 ? foldIntoStaged(opened, matched, context) : null);
  return earlier === null
    ? null
    : succeed(
        unrecordedSightingMessage({
          folded: earlier.folded,
          id: matched.document.id,
          minutes: context.window.minutes,
          now: context.window.now,
          stamp: earlier.stamp,
        }),
        {
          folded: earlier.folded,
          key: null,
          observation: matched.document.id,
          recorded: false,
          window: context.window.minutes,
        },
      );
};

const add: CandidateSubcommand = (args, opened, io) => {
  const sessionId = sessionOption(args);
  const title = requiredOption(args, 'title');
  const givenIssue = issueOption(args);
  const relation = relationOption(args);
  if (givenIssue !== undefined && relation === undefined) {
    refuse('--issue needs --relation covered, narrower or broader');
  }
  if (givenIssue === undefined && (relation === 'narrower' || relation === 'broader')) {
    refuse(`--relation ${relation} needs --issue <ref>[,<url>]`);
  }
  const session = usableSession(opened.root, sessionId);
  const settings = session.document?.settings ?? DefaultSettings;
  const focus = stringOption(args, 'focus') ?? null;
  if (focus === null && settings.focus === 'strict') {
    refuse('--focus is required under focus: strict');
  }
  if (focus !== null) {
    const area = usableArea(opened.ledger, focus);
    if (settings.focus === 'strict' && areaDefinition(area).status !== 'active') {
      refuse(`the focus area ${focus} is not active`);
    }
  }
  const givenMatch = stringOption(args, 'match') ?? null;
  const slug = givenMatch === null ? stringOption(args, 'id') : undefined;
  if (slug !== undefined && !isSlug(slug)) {
    refuse(`${slug} is not a slug: ^[a-z0-9]+(-[a-z0-9]+)*$, 3 to 60 characters`);
  }
  const match =
    givenMatch ?? existingId(opened.ledger, slug ?? slugFromTitle(title, new Set<string>()));
  const matched = match === null ? null : usableObservation(opened.ledger, match);
  const description = stringOption(args, 'description');
  if (match === null && description === undefined) {
    refuse('--description is required for a candidate without --match');
  }
  if (relation === 'covered' && matched === null && focus === null) {
    refuse('--relation covered needs --match, or --focus for a new observation');
  }
  const details = jsonOption(args, 'details', 'object');
  if (matched !== null && discardsSightings(matched.document, io.now())) {
    return succeed(`not recorded: ${matched.document.id} is suppressed without recording`, {
      key: null,
      observation: matched.document.id,
      recorded: false,
    });
  }
  if (matched !== null && relation !== 'covered') {
    const now = io.now();
    const repeat = foldRepeatSighting(opened, matched, {
      details,
      session,
      window: { minutes: sightingWindowOf(opened.ledger), now, session: sessionId },
    });
    if (repeat !== null) {
      return repeat;
    }
  }
  const check =
    givenIssue === undefined && relation === undefined && !args.has('no-issue-match')
      ? io.issueSearch(issueQueryFromTitle(title))
      : null;
  if (check?.ok && check.matches.length > 0) {
    const listed = check.matches
      .map(found => `#${found.number} ${found.title} (${found.state})`)
      .join(', ');
    return succeed(
      `not staged: ${check.matches.length} open or closed issue(s) may already track this: ` +
        `${listed}; rerun with --issue <ref> --relation covered|narrower|broader if one applies, ` +
        'or with --no-issue-match to stage it as new',
      { issueMatches: check.matches, key: null, observation: null, staged: false },
    );
  }
  const notices: NoticeInputs = {
    check,
    resembling: match === null ? resemblingObservations(opened.ledger, title, focus) : [],
  };
  const coveringIssue =
    relation === 'covered' ? (givenIssue ?? latestIssueOf(matched?.document)) : null;
  const document =
    session.document ??
    newSession({ cwd: io.cwd, now: io.now(), sessionId, settings: { ...DefaultSettings } });
  const issue = coveringIssue ?? givenIssue;
  const candidate: StagedCandidate = {
    focus,
    key: nextCandidateKey(document.candidates),
    match,
    ...(slug === undefined || match !== null ? {} : { slug }),
    title,
    ...(description === undefined ? {} : { description }),
    ...(details === undefined ? {} : { details }),
    handled: false,
    ...(issue === undefined ? {} : { issue }),
    observation: null,
    options: jsonOption(args, 'options', 'array') ?? [],
    raised: false,
    ...(relation === undefined ? {} : { relation }),
    staged: formatTimestamp(io.now()),
  };
  const staged = { ...document, candidates: [...document.candidates, candidate] };
  save(opened.root, { document: staged, file: session.file, kind: 'session' });
  if (coveringIssue !== null) {
    const observation = promote(opened, io, sessionId, {
      ...candidate,
      options: candidate.options.filter(isOption),
    });
    save(opened.root, {
      document: withCandidate(staged, staged.candidates.length - 1, {
        ...candidate,
        handled: true,
        observation,
        raised: true,
      }),
      file: session.file,
      kind: 'session',
    });
    return withNotices(
      succeed(`${candidate.key} (covered by #${coveringIssue.ref}, recorded on ${observation})`, {
        key: candidate.key,
        observation,
      }),
      notices,
    );
  }
  if (settings.log !== 'auto') {
    return withNotices(succeed(candidate.key, { key: candidate.key, observation: null }), notices);
  }
  if (focus === null && match === null) {
    return withNotices(
      succeed(`${candidate.key} (not promoted: it has no focus area)`, {
        key: candidate.key,
        observation: null,
      }),
      notices,
    );
  }
  const observation = promote(opened, io, sessionId, {
    ...candidate,
    options: candidate.options.filter(isOption),
  });
  save(opened.root, {
    document: withCandidate(staged, staged.candidates.length - 1, {
      ...candidate,
      observation,
      ...(matched === null
        ? {}
        : { handled: true, raised: isSilentlySuppressed(matched.document, io.now()) }),
    }),
    file: session.file,
    kind: 'session',
  });
  return withNotices(
    succeed(`${candidate.key} (promoted to ${observation})`, {
      key: candidate.key,
      observation,
    }),
    notices,
  );
};

const list: CandidateSubcommand = (args, { root }) => {
  const { document } = usableSession(root, sessionOption(args));
  const candidates = document?.candidates ?? [];
  const lines = candidates.map(
    candidate =>
      `${candidate.key}  ${candidate.title}  focus=${candidate.focus ?? '-'} ` +
      `match=${candidate.match ?? '-'} raised=${candidate.raised} ` +
      `observation=${candidate.observation ?? '-'} handled=${candidate.handled}` +
      (candidate.issue === undefined ? '' : ` issue=#${candidate.issue.ref}`) +
      (candidate.relation === undefined ? '' : ` relation=${candidate.relation}`),
  );
  return succeed(lines.length > 0 ? lines.join('\n') : 'no candidates', { candidates });
};

const raised: CandidateSubcommand = (args, { root }) => {
  const sessionId = sessionOption(args);
  const keys = repeatedOption(args, 'key');
  if (keys.length === 0 && !args.has('all')) {
    refuse('pass --key <k> or --all');
  }
  if (keys.length > 0 && args.has('all')) {
    refuse('pass --key or --all, not both');
  }
  const { document, file } = existingSession(root, sessionId);
  for (const key of keys) {
    candidateAt(document, key);
  }
  const chosen = args.has('all')
    ? new Set(document.candidates.map(candidate => candidate.key))
    : new Set(keys);
  save(root, {
    document: {
      ...document,
      candidates: document.candidates.map(candidate =>
        chosen.has(candidate.key) ? { ...candidate, raised: true } : candidate,
      ),
    },
    file,
    kind: 'session',
  });
  return succeed([...chosen].join(', ') || 'no candidates', { keys: [...chosen] });
};

const promoteOne: CandidateSubcommand = (args, opened, io) => {
  const sessionId = sessionOption(args);
  const { document, file } = existingSession(opened.root, sessionId);
  const { candidate, index } = candidateAt(document, requiredOption(args, 'key'));
  const observation = promote(opened, io, sessionId, candidate);
  save(opened.root, {
    document: withCandidate(document, index, { ...candidate, observation }),
    file,
    kind: 'session',
  });
  return succeed(observation, { key: candidate.key, observation });
};

const drop: CandidateSubcommand = (args, { root }) => {
  const { document, file } = existingSession(root, sessionOption(args));
  const { candidate, index } = candidateAt(document, requiredOption(args, 'key'));
  save(root, {
    document: { ...document, candidates: document.candidates.toSpliced(index, 1) },
    file,
    kind: 'session',
  });
  return succeed(candidate.key, { key: candidate.key });
};

const handled: CandidateSubcommand = (args, { root }) => {
  const { document, file } = existingSession(root, sessionOption(args));
  const { candidate, index } = candidateAt(document, requiredOption(args, 'key'));
  if (candidate.observation === null) {
    refuse(`${candidate.key} has no observation yet; promote it before marking it handled`);
  }
  save(root, {
    document: withCandidate(document, index, { ...candidate, handled: true }),
    file,
    kind: 'session',
  });
  return succeed(candidate.key, { key: candidate.key });
};

const Subcommands = { add, drop, handled, list, promote: promoteOne, raised };

const isSubcommand = (name: string): name is keyof typeof Subcommands =>
  Object.hasOwn(Subcommands, name);

export const run = defineCommand({
  options: [
    'session',
    'title',
    'focus',
    'match',
    'id',
    'description',
    'details',
    'options',
    'issue',
    'relation',
    'key',
    'all',
    'no-issue-match',
  ],
  run: (args, io) => {
    const action = positional(args, 0, 'a subcommand (add, list, raised, promote, drop, handled)');
    if (!isSubcommand(action)) {
      refuse(`unknown candidate subcommand ${action}`);
    }
    noExtraPositionals(args, 1);
    return Subcommands[action](args, open(io), io);
  },
});
