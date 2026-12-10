import { z } from 'zod';

import { CheckedFeedbackDraftSchema, FeedbackItemSchema } from '../schemas.mts';

/**
 * Defines a review part's file of feedback drafts, as the file stores it, refusing any draft that
 * {@link CheckedFeedbackDraftSchema} refuses.
 */
export const PartDraftsSchema = z.array(CheckedFeedbackDraftSchema);

/**
 * Defines a review part's file of feedback items, as the file stores it.
 */
export const PartItemsSchema = z.array(FeedbackItemSchema);
