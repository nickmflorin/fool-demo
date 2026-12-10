import { Repository } from '../../../model/index.mts';
import { nodeFloorRefusal, readNodeFloor } from '../../floor.mts';

/* istanbul ignore next -- the process shell: it reads the real repository or process and
   reports a verdict the process exits with, and the verdict itself is what the exports above
   decide, covered directly. Remove this when the shell grows logic of its own. */
/**
 * Refuses a running Node below the root manifest's floor.
 *
 * @returns {number} The exit status: 1 after writing the refusal, otherwise 0.
 */
export const main = (): number => {
  const refusal = nodeFloorRefusal(process.version, readNodeFloor(Repository.current().root));
  if (refusal !== null) {
    process.stderr.write(refusal);
    return 1;
  }
  return 0;
};
