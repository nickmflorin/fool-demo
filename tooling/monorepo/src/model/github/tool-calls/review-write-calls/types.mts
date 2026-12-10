import type { ReviewWriteGap } from '../../../../config/pull-requests/review-write-classes.mts';
import type { WriteTarget } from '../../reviews/types.mts';
import type { GraphQlArgument } from '../graphql.mts';
import type { AnchorFields } from './shared.mts';

/**
 * Defines the GraphQL arguments of a review write call that carry a comment's line range and
 * subject type.
 */
export interface AnchorRangeArguments {
  readonly startLine: GraphQlArgument | null;
  readonly startSide: GraphQlArgument | null;
  readonly subjectType: GraphQlArgument | null;
}

/**
 * Defines a shell command a Bash tool call runs, with the directory it runs in.
 */
export interface BashCall {
  readonly command: string;
  readonly cwd: string;
}

/**
 * Defines the line range and subject type read from a review write call, with the gaps the read
 * leaves in its target.
 */
export interface AnchorRangeRead {
  readonly fields: Pick<AnchorFields, 'startLine' | 'startSide' | 'subjectType'>;
  readonly gaps: readonly ReviewWriteGap[];
}

/**
 * Defines the reading of an optional argument of a review write call.
 */
export interface OptionalRead<Value> {
  readonly gaps: readonly ReviewWriteGap[];
  /**
   * The argument's value, or undefined where the call leaves it out or names a value that cannot be
   * read.
   */
  readonly value: undefined | Value;
}

/**
 * Defines the target a review write call is read as aiming at.
 */
export interface TargetRead {
  readonly gaps: readonly ReviewWriteGap[];
  /**
   * The verdict that the call has to name its pull request for its target to be known.
   */
  readonly isPullRequestRequired: boolean;
  readonly target: WriteTarget;
}
