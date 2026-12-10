import { join } from 'node:path';

import { positiveIntegerOf } from '@tooling/lib/integers';
import {
  BotLogin,
  FeedbackItem,
  GateFindings,
  GateReview,
  Outcome,
  ReviewMarker,
  SecretScan,
  UnifiedDiff,
} from '@tooling/monorepo/model';

import type { GhEnv, ReviewEvent } from '../../review-gate/github.mts';
import type { z } from 'zod';

import { gh } from '../../../git/index.mts';
import { GateGithub } from '../../review-gate/github.mts';
import { PlanSchema } from '../../review-gate/plan.mts';
import { ReviewFindingsSchema } from '../../review-gate/schemas.mts';

/**
 * Defines the file and log operations the finish step runs through.
 */
export interface FinishIo {
  readonly appendFile: (path: string, content: string) => void;
  readonly error: (line: string) => void;
  readonly log: (line: string) => void;
  readonly readFile: (path: string) => null | string;
}

/**
 * Defines the environment variables the finish step reads.
 */
export type FinishEnv = Readonly<Partial<Record<string, string>>>;

interface Review {
  readonly findings: readonly FeedbackItem[];
  readonly head: string;
  readonly outcome: Outcome;
  readonly refusals: readonly string[];
  readonly summary: string;
}

/**
 * Defines the environment variable names whose values are treated as credentials.
 *
 * The names are a heuristic, since CI can inject credentials under any name: a credential held
 * under a name that matches none of them is not recognized by name.
 */
const SecretEnvNamePattern = /ANTHROPIC|TOKEN|KEY/;

/**
 * Parses a file's text against a schema, returning null where the file is absent, is not JSON or
 * does not match.
 *
 * A model can emit empty or non-JSON output.
 */
const parseJson = <T,>(text: null | string, schema: z.ZodType<T>, io: FinishIo): null | T => {
  if (text === null) {
    return null;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (error) {
    io.error(error instanceof Error ? error.message : 'the file is not JSON');
    return null;
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    io.error(parsed.error.message);
    return null;
  }
  return parsed.data;
};

const loadReview = (env: FinishEnv, io: FinishIo): Review | string => {
  const directory = env.PR_GATE_DIR ?? '.';
  const plan = parseJson(io.readFile(join(directory, 'plan.json')), PlanSchema, io);
  if (plan === null) {
    return 'the plan is missing or invalid';
  }
  switch (plan.kind) {
    case 'final':
      return {
        ...plan,
        findings: plan.findings.map(finding => FeedbackItem.of(finding)),
        refusals: [],
      };
    case 'review': {
      const output = parseJson(
        io.readFile(join(directory, 'model-output.json')),
        ReviewFindingsSchema,
        io,
      );
      if (output === null) {
        return 'the model output is missing or invalid';
      }
      const findings = GateFindings.of(output.drafts);
      return {
        findings: findings.items,
        head: plan.head,
        outcome: findings.outcome,
        refusals: findings.refusals,
        summary: output.summary,
      };
    }
    case 'skip':
      return `the plan skips the review: ${plan.reason}`;
  }
};

const leaksSecret = ({ findings, refusals, summary }: Review, env: FinishEnv): boolean => {
  const exact = Object.entries(env).flatMap(([name, value]) =>
    SecretEnvNamePattern.test(name) && value !== undefined && value !== '' ? [value] : [],
  );
  const scan = SecretScan.of(exact);
  return [summary, ...refusals, ...findings.flatMap(({ body, path }) => [body, path])].some(text =>
    scan.detects(text),
  );
};

/**
 * Chooses the review event a pull request receives for an outcome.
 *
 * GitHub rejects REQUEST_CHANGES on a pull request you authored, so a pull request authored by
 * the bot gets COMMENT instead.
 */
const reviewEventFor = (outcome: Outcome, author: string): ReviewEvent =>
  outcome === Outcome.Changes && author !== BotLogin ? 'REQUEST_CHANGES' : 'COMMENT';

const post = (review: Review, env: FinishEnv, io: FinishIo): string => {
  const repo = env.GITHUB_REPOSITORY ?? '';
  const number = positiveIntegerOf(env.PR_NUMBER);
  const token = env.GH_TOKEN ?? env.GITHUB_TOKEN;
  const ghEnv: GhEnv = token === undefined ? {} : { GH_TOKEN: token };
  if (repo === '' || number === null) {
    return 'GITHUB_REPOSITORY or PR_NUMBER is not set';
  }
  const github = GateGithub.of({ env: ghEnv, number, repo, runner: gh });
  const snapshot = github.readSnapshot();
  if (snapshot.error !== undefined) {
    io.error(snapshot.error.message);
    return snapshot.error.message;
  }
  if (snapshot.data.draft) {
    return 'the pull request is a draft';
  }
  if (snapshot.data.headSha !== review.head) {
    return 'the head moved since the plan was made';
  }
  const reviews = github.readBotReviews();
  if (reviews.error !== undefined) {
    io.error(reviews.error.message);
    return reviews.error.message;
  }
  const newest = reviews.data.reduce<(typeof reviews.data)[number] | null>(
    (latest, candidate) =>
      candidate.state !== 'DISMISSED' && (latest === null || candidate.id > latest.id)
        ? candidate
        : latest,
    null,
  );
  if (newest !== null && ReviewMarker.lastIn(newest.body)?.head === review.head) {
    return 'the head was already reviewed';
  }
  const event = reviewEventFor(review.outcome, snapshot.data.author);
  const diff = github.readDiff();
  if (diff.error !== undefined) {
    io.error(diff.error.message);
  }
  const { body, comments } = GateReview.of({
    diffLines: diff.error === undefined ? UnifiedDiff.of(diff.data).lines : new Map(),
    findings: review.findings,
    marker: ReviewMarker.of(review.head, review.outcome),
    summary: review.summary,
  });
  const counts = [
    `outcome ${review.outcome}`,
    `${String(review.findings.length)} findings`,
    `${String(comments.length)} inline`,
  ].join(', ');
  if (env.PR_GATE_DRY_RUN !== 'false') {
    return `dry run, ${counts}\n\n${body}`;
  }
  if (review.outcome !== Outcome.Changes) {
    for (const earlier of reviews.data.filter(({ state }) => state === 'CHANGES_REQUESTED')) {
      const dismissed = github.dismissReview({
        message: `Superseded by the review of ${review.head}, outcome ${review.outcome}.`,
        reviewId: earlier.id,
      });
      if (dismissed.error !== undefined) {
        io.error(dismissed.error.message);
      }
    }
    return `no review posted, ${counts}\n\n${body}`;
  }
  const posted = github.submitReview({
    body,
    comments,
    event,
    headSha: review.head,
  });
  if (posted.error !== undefined) {
    io.error(posted.error.message);
    return posted.error.message;
  }
  return `posted ${event}, ${counts}`;
};

const finish = (env: FinishEnv, io: FinishIo): string => {
  const review = loadReview(env, io);
  if (typeof review === 'string') {
    return review;
  }
  if (leaksSecret(review, env)) {
    return 'the review held a credential and was not posted';
  }
  const detail = post(review, env, io);
  return review.refusals.length === 0
    ? detail
    : [
        detail,
        '',
        `refused ${String(review.refusals.length)} drafts:`,
        ...review.refusals.map(refusal => `- ${refusal}`),
      ].join('\n');
};

/**
 * Posts the review a pull request's plan calls for, then logs the outcome and appends it to the
 * step summary.
 */
export const main = (env: FinishEnv, io: FinishIo): number => {
  let detail: string;
  try {
    detail = finish(env, io);
  } catch (error) {
    io.error(error instanceof Error ? error.message : 'unexpected failure');
    detail = 'the finish step failed unexpectedly';
  }
  io.log('review gate finish: done');
  if (env.GITHUB_STEP_SUMMARY !== undefined && env.GITHUB_STEP_SUMMARY !== '') {
    io.appendFile(env.GITHUB_STEP_SUMMARY, `${detail}\n`);
  }
  return 0;
};
