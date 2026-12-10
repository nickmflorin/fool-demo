/**
 * Defines the phrases that mark a reply as remarking on the session's own inefficiency.
 *
 * A bare "wasted" also appears in descriptive prose, so each entry built on it carries the words
 * that make it a claim about spent effort.
 */
export const HindsightPhrases = Object.freeze([
  'next time',
  'would have saved',
  'could have saved',
  'in hindsight',
  'should have started',
  'a faster route would',
  'would have been faster',
  'would have been cheaper',
  'over budget',
  'over its budget',
  'over the budget',
  'was wasted',
  'were wasted',
  'wasted on',
  'i wasted',
  'we wasted',
  'that wasted',
  'which wasted',
] as const);

/**
 * Defines the phrases that hold a hindsight phrase and describe rather than remark on spent effort.
 *
 * "The next time" is descriptive prose, as in "takes effect the next time you start it", and never
 * a remark on the session's own inefficiency.
 */
export const DescriptivePhrases = Object.freeze(['the next time'] as const);

/**
 * Defines the tool a session calls to ask the developer whether to make a fix it proposes.
 */
export const FixProposalQuestionTool = 'AskUserQuestion';

/**
 * Defines the pattern that finds, in a shell command, a call staging an `improve` ledger candidate.
 */
export const ImproveCandidateAddPattern = /(?<=^|[\s/"'])improve["']?\s+candidate\s+add(?![\w-])/;

/**
 * Defines the pattern that finds the `--options` flag naming the fix a staged candidate proposes.
 */
export const ImproveCandidateOptionsPattern = /--options[\s=]/;
