import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';
import type { Hook } from '@tooling/lib/claude-hooks';
import { hookStateDir, NoSession } from '@tooling/lib/claude-hooks';

const PayloadSchema = z.object({ prompt: z.string() });

const PullRequestPattern = /\b(?:prs?|pull requests?)\b|\/pull\/\d+/i;

const AnsweringVerbs = [
  'address(?:ing)?',
  'respond(?:ing)? to',
  'reply(?:ing)? to',
  'answer(?:ing)?',
  'handle|handling',
  'deal(?:ing)? with',
].join('|');

const ReviewComments = String.raw`(?:review|pr|pull request)\s+(?:comments?|threads?)`;

const ReviewNouns = String.raw`reviews?|reviewers?|${ReviewComments}`;

const FeedbackPattern = new RegExp(
  [
    String.raw`\bfeedback?`,
    String.raw`\b(?:${AnsweringVerbs})\b[^.?!\n]{0,40}\b(?:${ReviewNouns})\b`,
    String.raw`\breviewers?\b[^.?!\n]{0,30}\b(?:left|asked|requested|raised|wrote)\b`,
    String.raw`\breview\s+(?:from|by)\b`,
  ].join('|'),
  'i',
);

const ReviewRequestPattern = /^\s*(?:please\s+)?(?:review|look over)\b/i;

const AutomatedPromptPattern =
  /^\s*(?:<task-notification>|<system-reminder>|<agent-message\b|<cross-session-message\b|\[SYSTEM NOTIFICATION|Another Claude session sent a message)/;

const Reminder =
  'pr-feedback-reminder: this prompt reads as acting on feedback a review left on a pull ' +
  'request. Invoke the pr-addressing skill before anything else, for every round of feedback, a ' +
  "self-review's or a second reviewer's included, and even where the request is only to weigh " +
  'the feedback or reply to it: it inventories every thread, summary and comment first.';

/**
 * Answers a prompt that acts on a pull request's review feedback with a reminder to invoke the
 * pr-addressing skill, and any other prompt with nothing.
 *
 * The pull request may be named in an earlier prompt of the same session, so a follow-up such as
 * "address his feedback too" still reminds once the pull request is the session's subject.
 */
export const hook: Hook = (payload, { session }) => {
  const parsed = PayloadSchema.safeParse(payload);
  if (!parsed.success) {
    return null;
  }
  const { prompt } = parsed.data;
  if (AutomatedPromptPattern.test(prompt)) {
    return null;
  }
  const stateDir = hookStateDir(
    'claude-pr-feedback-reminder',
    process.env.PR_FEEDBACK_REMINDER_STATE_DIR,
  );
  const marker = join(stateDir, session);
  const namesPullRequest = PullRequestPattern.test(prompt);
  if (namesPullRequest && session !== NoSession) {
    mkdirSync(stateDir, { recursive: true });
    writeFileSync(marker, '');
  }
  if (
    ReviewRequestPattern.test(prompt) ||
    !(namesPullRequest || (session !== NoSession && existsSync(marker))) ||
    !FeedbackPattern.test(prompt)
  ) {
    return null;
  }
  return { additionalContext: Reminder, hookEventName: 'UserPromptSubmit' };
};
