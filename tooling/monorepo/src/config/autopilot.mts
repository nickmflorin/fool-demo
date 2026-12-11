// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
/**
 * Defines the directory under the store's data directory that holds each session's autopilot state.
 */
export const AutopilotDirectoryName = 'autopilot';

/**
 * Defines the extension of a session's autopilot state file.
 */
export const AutopilotFileExtension = '.json';

/**
 * Defines the tool whose call autopilot answers.
 */
export const AutopilotAnsweredTool = 'AskUserQuestion';

/**
 * Defines the text that marks the option of a question the asking session recommends.
 */
export const RecommendedMarker = '(Recommended)';

/**
 * Defines the reasons autopilot leaves a question unanswered, each as the words a denial gives.
 */
export const AutopilotRefusal = Object.freeze({
  DeletesData: 'the recommended answer deletes data',
  ForeignBranch:
    'the recommended answer writes to a branch of another author that no takeover names',
  Merges: 'the recommended answer merges a pull request',
  NoRecommendation: `no option is marked ${RecommendedMarker}`,
} as const);

export type AutopilotRefusal = (typeof AutopilotRefusal)[keyof typeof AutopilotRefusal];

const DeletionVerbs = [
  'delete',
  'discard',
  'remove',
  'drop',
  'purge',
  'wipe',
  'prune',
  'erase',
  'close',
];
const Deletion = String.raw`(?:${DeletionVerbs.map(verb => verb.replace(/e$/, '')).join('|')})\w*`;
const Deleted =
  'branch|worktree|comment|thread|record|ledger|data|database|table|row|uncommitted|' +
  String.raw`working tree|stash|issue|pull request|PR|file|history`;

/**
 * Defines the wording of a recommended answer that autopilot never gives, first match first.
 */
export const RefusedAnswerPatterns: readonly {
  readonly pattern: RegExp;
  readonly refusal: AutopilotRefusal;
}[] = Object.freeze([
  {
    pattern: new RegExp(
      String.raw`\b${Deletion}\b[^.]{0,60}\b(?:${Deleted})\b|\bforce[- ]push|\breset --hard\b|` +
        String.raw`\brm -rf?\b|\brewrit\w* (?:the )?(?:pushed )?history\b`,
      'i',
    ),
    refusal: AutopilotRefusal.DeletesData,
  },
  {
    pattern: new RegExp(
      String.raw`\b(?:merge|merges|merged|merging)\b[^.]{0,40}` +
        String.raw`(?:\bpull requests?\b|\bPRs?\b|#\d+|\bit\b|\bnow\b|\bmain\b)|` +
        String.raw`\bsquash and merge\b|\bland (?:it|this|the|#)`,
      'i',
    ),
    refusal: AutopilotRefusal.Merges,
  },
]);

/**
 * Defines the wording that says an answer writes to a branch another author owns.
 */
export const ForeignBranchPattern = new RegExp(
  [
    String.raw`\btake ?overs?\b`,
    String.raw`\banother author\b`,
    String.raw`\bteammate'?s\b`,
    String.raw`\bsomeone else'?s\b`,
    String.raw`\btheir (?:branch|pull request|PR)\b`,
    String.raw`\bnot your own\b`,
  ].join('|'),
  'i',
);

/**
 * Defines the wording that names a pull request in a question.
 */
export const NamedPullRequestPattern = /(?:#|\b(?:pull request|PR)\s+#?)(\d+)\b/gi;
