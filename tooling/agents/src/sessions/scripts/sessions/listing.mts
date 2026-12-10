import type { SessionView } from '../../records.mts';

interface ListingQuery {
  /**
   * The arguments the command was given.
   */
  readonly args: readonly string[];
  /**
   * The ledger's entries, newest first.
   */
  readonly sessions: readonly SessionView[];
  /**
   * The number of files a session has touched.
   */
  readonly touchedCount: (sessionId: string) => number;
}

/**
 * Lays out the ledger entries the arguments select, one line per session, with a closing note where
 * any of them is orphaned.
 *
 * @param {ListingQuery} query The arguments, the entries and the touched-file count.
 *
 * @returns {string[]} The lines to print, each without its newline.
 */
export const sessionListing = ({ args, sessions, touchedCount }: ListingQuery): string[] => {
  const liveOnly = args.includes('--live');
  const branchFilter = args.find(argument => !argument.startsWith('--'));
  const selected = sessions
    .filter(session => !liveOnly || session.status === 'live')
    .filter(session => branchFilter === undefined || session.branch === branchFilter);
  if (selected.length === 0) {
    return ['no sessions match'];
  }
  const branchWidth = Math.max(...selected.map(session => (session.branch ?? 'detached').length));
  const issueWidth = Math.max(...selected.map(session => (session.issue ?? '').length)) + 3;
  const lines = selected.map(session => {
    const files = touchedCount(session.sessionId);
    return (
      `${session.status.padEnd(9)}${(session.branch ?? 'detached').padEnd(branchWidth + 2)}` +
      `${(session.issue === null ? '' : `#${session.issue}`).padEnd(issueWidth)}` +
      `${files === 0 ? '' : `${files} file(s)  `}${session.worktreePath}`
    );
  });
  const orphaned = selected.filter(session => session.status === 'orphaned').length;
  return orphaned === 0
    ? lines
    : [
        ...lines,
        '',
        `${orphaned} orphaned: the checkout is gone, so the session is working against a ` +
          'directory that no longer exists.',
      ];
};
