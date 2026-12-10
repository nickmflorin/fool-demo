/**
 * Defines the pattern an observation id, a focus-area id and a candidate's match must follow.
 */
export const SlugPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/**
 * Defines the pattern an ISO 8601 timestamp with a UTC offset must match.
 */
export const TimestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
/**
 * Defines the pattern an ISO calendar date (`YYYY-MM-DD`) must match.
 */
export const DatePattern = /^\d{4}-\d{2}-\d{2}$/;
export const SessionIdPattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
export const CandidateKeyPattern = /^c[1-9][0-9]*$/;
/**
 * Defines the pattern a skill name bound to an action in the config must match.
 */
export const SkillNamePattern = /^[A-Za-z0-9][A-Za-z0-9:._-]*$/;
/**
 * Defines the pattern an abbreviated or full commit hash must match.
 */
export const CommitPattern = /^[0-9a-f]{7,64}$/;

/**
 * Defines the kinds of document the ledger stores.
 *
 * The set is a frozen object rather than an enum because Node strips types and runs the plugin's
 * `.mts` files unflagged, which rejects an enum. A frozen object is enough because nothing reads
 * the order of its members.
 */
export const DocumentKind = Object.freeze({
  Config: 'config',
  Focus: 'focus',
  Observation: 'observation',
  Session: 'session',
} as const);

export type DocumentKind = (typeof DocumentKind)[keyof typeof DocumentKind];

/**
 * Defines the kinds of finding a ledger check can report.
 *
 * The set is a frozen object rather than an enum because Node strips types and runs the plugin's
 * `.mts` files unflagged, which rejects an enum. A frozen object is enough because nothing reads
 * the order of its members.
 */
export const FindingKind = Object.freeze({
  Dangling: 'dangling',
  Inconsistent: 'inconsistent',
  Schema: 'schema',
  Unparseable: 'unparseable',
} as const);

export type FindingKind = (typeof FindingKind)[keyof typeof FindingKind];

/**
 * Defines the severities a finding carries.
 *
 * The set is a frozen object rather than an enum because Node strips types and runs the plugin's
 * `.mts` files unflagged, which rejects an enum. A frozen object is enough because nothing reads
 * the order of its members.
 */
export const Severity = Object.freeze({ Error: 'error', Warning: 'warning' } as const);

export type Severity = (typeof Severity)[keyof typeof Severity];

/**
 * Defines the kinds of disposition an observation can carry.
 *
 * The set is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const ObservationKinds = ['address', 'log', 'research', 'suppress'] as const;

/**
 * Defines the retired disposition kind an existing ledger may still store, which the schema reports
 * as an `ignore-disposition` finding that `doctor` repairs.
 *
 * A developer's ledger outlives the code that wrote it, so a stored `kind: ignore` is reported for
 * repair rather than failing as an enum error that no repair follows.
 */
export const RetiredIgnoreKind = 'ignore';
/**
 * Defines the kinds of reference an observation's tracking entry can hold.
 *
 * The set is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const TrackingKinds = ['pr', 'issue', 'branch', 'handoff', 'plan', 'session'] as const;
/**
 * Defines the relations a staged candidate can carry.
 *
 * The set is an array because its order is read: the `--relation must be one of …` refusal lists
 * the members in order.
 */
export const CandidateRelations = ['covered', 'narrower', 'broader'] as const;
/**
 * Defines the kinds of resolution an observation can carry.
 *
 * The set is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const ResolutionKinds = ['fixed', 'in-pr', 'in-flight', 'noop'] as const;
/**
 * Defines the commands that can set an observation's resolution.
 *
 * The set is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const ResolutionSources = ['sync', 'handle', 'clean'] as const;
/**
 * Defines the states an observation's research can be in.
 *
 * The set is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const ResearchStates = ['researching', 'findings-ready'] as const;
/**
 * Defines the statuses a focus area can have.
 *
 * The set is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const FocusStatuses = ['active', 'retired'] as const;
/**
 * Defines the actions the config can bind to a skill.
 *
 * The set is an array because its order is the order of the `actions` keys the writer emits, and it
 * appears in error messages.
 */
export const ActionNames = ['plan', 'handoff', 'issue', 'background'] as const;
/**
 * Defines the values each session setting accepts.
 *
 * Each list is an array because its order is read: the list appears in the "must be one of" error
 * messages.
 */
export const SettingValues = {
  focus: ['strict', 'open'],
  log: ['manual', 'auto'],
  raise: ['mention', 'prompt', 'silent'],
} as const;
/**
 * Defines the value each session setting takes when a session file does not name one.
 */
export const DefaultSettings = { focus: 'strict', log: 'auto', raise: 'mention' } as const;
/**
 * Defines the sighting window, in minutes, a ledger takes when its config names none: a repeat
 * sighting a session makes this soon after its last sighting of the same observation is not
 * recorded.
 */
export const DefaultSightingWindowMinutes = 30;
