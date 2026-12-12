/**
 * The one thing a live run simulates: a failing check. The simulated CI commits a defect to a pull
 * request's branch before it runs, so the failure is a real one in real code, which an agent reads
 * from the check and fixes on the branch.
 */
import type { OpenPullRequest, PlantedFailure } from './types.mts';
import type { PlantOptions, PlantResult } from '../trouble/plant.mts';

/**
 * Defines the defects that only CI catches, in the order they are tried: a spec the pull request
 * changed, then its source, where a place for a defect always exists.
 */
export const CiFailureDefects = ['failing-assertion', 'type-error'] as const;

const CommitSubjects: Readonly<Record<(typeof CiFailureDefects)[number], string>> = {
  'failing-assertion': 'test: update an expected value',
  'type-error': 'chore: follow-up changes',
};

/**
 * Defines the trailer that says, in the commit's body, that a failure was planted. It is not in the
 * subject because an agent that lists the branch's commits would then announce the failure before
 * CI reports it.
 */
export const PlantedTrailer = 'Simulated-CI: planted failure';

/**
 * Checks whether CI may plant a failure on a pull request: one the signed-in account opened from
 * this repository, since no agent of the presenter's fixes anyone else's.
 */
export const isPlantable = (
  { author, isCrossRepository }: OpenPullRequest,
  viewer: string,
): boolean => !isCrossRepository && author === viewer;

/**
 * Plants one failing check on a pull request's branch and pushes it, changing only a product file
 * the pull request itself changed. Returns null where no such file has a place for a defect.
 */
export const plantFailure = (
  { headRef }: OpenPullRequest,
  { cwd, plant }: { readonly cwd: string; readonly plant: (options: PlantOptions) => PlantResult },
): null | PlantedFailure => {
  for (const defect of CiFailureDefects) {
    const { commit, planted } = plant({
      branch: headRef,
      changedOnly: true,
      cwd,
      defects: [defect],
      message: `${CommitSubjects[defect]}\n\n${PlantedTrailer}`,
      push: true,
      remote: 'origin',
    });
    const first = planted.at(0);
    if (first !== undefined) {
      return { commit, defect, file: first.file, line: first.line };
    }
  }
  return null;
};
