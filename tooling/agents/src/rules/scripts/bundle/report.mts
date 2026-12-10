import type { ReviewConfigWarning, ReviewCorpusPlan } from '@tooling/monorepo/model';

/**
 * Defines what one invocation of the command prints: the stream it was asked for, or commander's
 * help text, with the configuration warnings found beside it, or the refusal.
 */
export type BundleCommandOutcome =
  | {
      readonly error: string;
      /**
       * Whether the refusal is the usage text, which prints without an icon.
       */
      readonly isUsage: boolean;
      readonly output?: never;
      readonly warnings?: never;
    }
  | {
      readonly error?: never;
      readonly isUsage?: never;
      readonly output: string;
      /**
       * The problems the review config reported while the selection resolved.
       */
      readonly warnings: readonly ReviewConfigWarning[];
    };

/**
 * Defines the mode a planned corpus is printed or written in, the readers to split first and the
 * configuration warnings printed beside it.
 */
export interface PlanOutcomeOptions {
  readonly chunkIndex: number | undefined;
  readonly isListOnly: boolean;
  readonly isManifest: boolean;
  readonly split: readonly string[];
  readonly warnings: readonly ReviewConfigWarning[];
  readonly write: string | undefined;
}

export const outcomeOf = (
  planned: ReviewCorpusPlan,
  { chunkIndex, isListOnly, isManifest, split, warnings, write }: PlanOutcomeOptions,
): BundleCommandOutcome => {
  const refuse = (error: string): BundleCommandOutcome => ({ error, isUsage: false });

  const splitPlan = planned.split(split);
  if (splitPlan.error !== undefined) {
    return refuse(`rule-bundle: ${splitPlan.error.message}`);
  }
  const plan = splitPlan.data;

  if (isListOnly) {
    return { output: plan.listing, warnings };
  }
  if (isManifest || write !== undefined) {
    const writable = plan.writable;
    if (writable.error !== undefined) {
      return refuse(`rule-bundle: ${writable.error.message}`);
    }
    if (write === undefined) {
      return { output: writable.data.manifest, warnings };
    }
    const written = writable.data.writeTo(write);
    if (written.error !== undefined) {
      return refuse(`rule-bundle: ${written.error.message}`);
    }
    return { output: writable.data.writeReportFor(write), warnings };
  }
  if (chunkIndex === undefined) {
    return { output: plan.text, warnings };
  }
  try {
    return { output: plan.chunk(chunkIndex), warnings };
  } catch (chunkFailure) {
    /* istanbul ignore else -- plan.chunk throws a RangeError and nothing else; a defect of any
       other kind is rethrown with its visibility intact rather than reported as a refusal. */
    if (chunkFailure instanceof RangeError) {
      return refuse(chunkFailure.message);
    }
    /* istanbul ignore next -- the rethrow the branch above leaves, unreachable for the same
       reason. */
    throw chunkFailure;
  }
};
