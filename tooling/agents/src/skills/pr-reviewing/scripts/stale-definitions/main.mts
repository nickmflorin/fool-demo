import { stdout } from '@larder/node-lib/output/stdout';
import { checkoutRootOf, workTreeRootOf } from '@tooling/github/checkouts';
import { SessionTranscript, StaleReviewAgents } from '@tooling/monorepo/model';

import type { StaleDefinitionsEnvironment } from './types.mts';

const loadedRootOf = ({
  projectsDirectory,
  sessionId,
}: Pick<StaleDefinitionsEnvironment, 'projectsDirectory' | 'sessionId'>): null | string => {
  if (sessionId === undefined) {
    return null;
  }
  const launchDirectory = SessionTranscript.launchDirectoryOf({ projectsDirectory, sessionId });
  if (launchDirectory === null) {
    return null;
  }
  return checkoutRootOf(launchDirectory) ?? launchDirectory;
};

/**
 * Writes one line per stale review agent, or one error line where the check fails, and returns the
 * exit status.
 *
 * A session whose loaded checkout is known but no longer exists reads every agent as absent, where
 * an unknown checkout reads every agent as differing in its instructions.
 */
export const main = (environment: StaleDefinitionsEnvironment): 0 | 1 => {
  try {
    const { lines } = StaleReviewAgents.of({
      checkoutRoot: workTreeRootOf(environment.invocationDirectory),
      loadedRoot: loadedRootOf(environment),
    });
    for (const line of lines) {
      stdout.write(line);
    }
    return 0;
  } catch (error) {
    stdout.error(`stale-definitions: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
      icon: false,
    });
    return 1;
  }
};
