import { z } from 'zod';
import { StoppedReviewCause } from '@tooling/monorepo/model';

/**
 * Defines the causes the stop command's `--cause` argument accepts, as the one declaration the
 * argument parser reads.
 */
export const StopReviewCauseSchema = z.nativeEnum(StoppedReviewCause);
