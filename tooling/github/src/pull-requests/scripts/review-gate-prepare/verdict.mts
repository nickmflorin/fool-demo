import { FeedbackAffect } from '@tooling/monorepo/config/pull-requests/feedback';
import type { IReviewFileClassifications } from '@tooling/monorepo/model';
import {
  FeedbackAuthority,
  FeedbackKind,
  FeedbackVerdict,
  GateSource,
  Outcome,
} from '@tooling/monorepo/model';

import type { Snapshot } from '../../review-gate/github.mts';
import type { Plan } from '../../review-gate/plan.mts';

import { MaxDiffChars } from '../../review-gate/constants.mts';

interface FinalPlanInput {
  readonly classifications: IReviewFileClassifications;
  readonly diffLength: number;
  readonly snapshot: Snapshot;
}

/**
 * Decides the result of a pull request that gets no model review (a merge conflict, a diff of the
 * reviewed files too large to review or no reviewable file), or null where a review is needed.
 *
 * A merge conflict is recognized by GitHub's `dirty` merge state and reported as a blocking
 * feedback item at path `.` and line 1, which is outside the diff.
 *
 * A pull request with no reviewable file is unreviewed where a skipped test or a formatting-only
 * file is among its files, since either is a change a person sees that no model read. One whose
 * files are all left out for any other reason is clean.
 */
export const finalPlanFor = ({
  classifications,
  diffLength,
  snapshot,
}: FinalPlanInput): null | Plan => {
  if (snapshot.mergeableState === 'dirty') {
    return {
      findings: [
        {
          affects: [FeedbackAffect.User],
          authority: FeedbackAuthority.Repo,
          body:
            `Merge conflict with the base branch. The branch conflicts with ` +
            `\`${snapshot.baseRef}\`. Resolve it and push again.`,
          failingInput: false,
          floors: [],
          kind: FeedbackKind.Finding,
          line: 1,
          path: '.',
          rating: { impact: 'critical', likelihood: 'certain' },
          severity: 'blocking',
          sources: [GateSource],
          summary: `The branch has a merge conflict with \`${snapshot.baseRef}\`.`,
          verdict: FeedbackVerdict.Unrefuted,
        },
      ],
      head: snapshot.headSha,
      kind: 'final',
      outcome: Outcome.Changes,
      summary: 'The pull request has a merge conflict with its base branch.',
    };
  }
  if (diffLength > MaxDiffChars) {
    return {
      findings: [],
      head: snapshot.headSha,
      kind: 'final',
      outcome: Outcome.Unreviewed,
      summary: 'The diff is too large to review.',
    };
  }
  if (classifications.hasReviewable) {
    return null;
  }
  if (classifications.hasSkippedReview) {
    return {
      findings: [],
      head: snapshot.headSha,
      kind: 'final',
      outcome: Outcome.Unreviewed,
      summary:
        'Every changed file was left out of review, and at least one is a skipped test or a ' +
        'formatting-only file, so no model review ran.',
    };
  }
  return {
    findings: [],
    head: snapshot.headSha,
    kind: 'final',
    outcome: Outcome.Clean,
    summary: 'No changed file is reviewable, so the pull request needs no review.',
  };
};
