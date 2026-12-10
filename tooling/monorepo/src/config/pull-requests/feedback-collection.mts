/**
 * Defines the logins of the bot accounts whose comments on a pull request are never feedback.
 *
 * Each login is written without the `[bot]` suffix, because GitHub's GraphQL API returns a bot's
 * login without the suffix its REST API adds.
 */
export const FeedbackNoiseLogins = ['github-actions'] as const;

/**
 * Defines a login in {@link FeedbackNoiseLogins}.
 */
export type FeedbackNoiseLogin = (typeof FeedbackNoiseLogins)[number];

/**
 * Defines the openings of the review bodies by which a bot reports that it could not review, beside
 * the bot's login, written without the `[bot]` suffix.
 *
 * Each opening is the whole start of a failure message rather than a shorter phrase such as
 * `unable to`, because Copilot opens a review that ran in part, and reports findings, with a note
 * that it was unable to run its full suite.
 */
export const FeedbackFailedReviewNotices = [
  {
    login: 'copilot-pull-request-reviewer',
    openings: [
      'Copilot encountered an error and was unable to review this pull request',
      'Copilot was unable to review this pull request',
      "Copilot wasn't able to review any files in this pull request",
      'The job was not started because recent GitHub Actions payments have failed',
    ],
  },
] as const;

/**
 * Defines the messages of thanks or assent that need no reply when they make up a comment's whole
 * body.
 */
export const FeedbackAcknowledgments = [
  '+1',
  ':+1:',
  ':thumbsup:',
  '👍',
  '👍🏻',
  '👍🏼',
  '👍🏽',
  '👍🏾',
  '👍🏿',
  'agreed',
  'lgtm',
  'makes sense',
  'many thanks',
  'ok',
  'ok thanks',
  'ok, thanks',
  'okay',
  'okay thanks',
  'okay, thanks',
  'sounds good',
  'sounds good, thanks',
  'thank you',
  'thank you so much',
  'thanks',
  'thanks a lot',
  'thx',
  'ty',
] as const;

/**
 * Defines a message in {@link FeedbackAcknowledgments}.
 */
export type FeedbackAcknowledgment = (typeof FeedbackAcknowledgments)[number];
