/**
 * Defines how long a GitHub CLI call that writes to GitHub may run before it is stopped.
 */
export const GitHubWriteTimeoutMs = 30_000;

/**
 * Defines how long a GitHub CLI call that only reads from GitHub may run before it is stopped.
 */
export const GitHubReadTimeoutMs = 30_000;

/**
 * Defines the seconds the first wait lasts after a rate-limited refusal that carried neither a
 * `retry-after` header nor a reset time later than the present.
 *
 * GitHub's documentation asks for a wait of at least a minute where it states none, and for an
 * exponentially longer wait after each further refusal.
 */
export const RateLimitDefaultRetrySeconds = 60;

/**
 * Defines how many times a run of rate-limited refusals may double both the wait between a paced
 * review's threads and the default wait after a refusal.
 */
export const RateLimitMaxPaceDoublings = 3;

/**
 * Defines how long a rate-limited refusal still counts toward doubling the waits.
 *
 * GitHub's documentation asks for a longer wait after each further refusal in a run of them. A
 * refusal older than this is taken as the end of its run, so it does not slow a later review, and
 * the length is a chosen value rather than a figure GitHub states.
 */
export const RateLimitRefusalMemoryMs = 60 * 60 * 1000;

/**
 * Defines the most inline comments a review is sent with in one request, past which the review is
 * built one thread at a time.
 *
 * GitHub's secondary rate limit refuses a single review request carrying several dozen inline
 * comments, and accepts a pending review built one thread at a time about a second apart. It also
 * limits content-generating requests to 80 a minute across every session posting through one
 * account, so the threshold leaves room for several sessions in the same minute.
 */
export const PacedReviewCommentThreshold = 20;

/**
 * Defines the milliseconds a paced review waits before each thread after the first, at the base
 * pace.
 *
 * The GitHub limits the pace answers to are stated on {@link PacedReviewCommentThreshold}.
 */
export const ReviewCommentPaceMs = 1000;
