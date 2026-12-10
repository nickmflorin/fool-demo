import { StreamCandidateEvidence } from '../model/claude/sessions/constants.mts';

/**
 * Defines the words that say how a live session holds a branch, one per kind of evidence.
 */
export const BranchHoldGrounds = {
  [StreamCandidateEvidence.RecentChange]: 'changed the branch within the write lease',
  [StreamCandidateEvidence.WorktreePresence]: "works in the branch's worktree",
} as const satisfies Record<StreamCandidateEvidence, string>;

/**
 * Defines the minutes a session's last change to a branch keeps it the writer of that branch.
 *
 * Real writing issues an edit or a commit every minute or two, and the longest quiet stretch inside
 * real work is a 10-minute check or install.
 */
export const SessionWriteLeaseMinutes = 5;

/**
 * Defines the seconds a rewrite beside a writing session waits for that session's push before it
 * proceeds.
 */
export const RewriteGraceSeconds = 120;

/**
 * Defines the minutes a running writer may stay silent before it is stopped and its work rescued.
 */
export const WriterStallMinutes = 20;

/**
 * Defines the days back within which an ended session that changed a stream is still named as the
 * session to message.
 */
export const EndedSessionLookbackDays = 14;
