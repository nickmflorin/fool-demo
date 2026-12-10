/* A mark records the tree a local-verifying run found nothing failing over, so the push gate judges
   a push against evidence. It names two hashes because the checks run over the working tree and the
   push sends the commit's, and hashing content lets an amend or a rebase that changes no file keep
   its mark. Marks live in the OS temp directory, one file per checkout, so each worktree is judged
   on its own tree and a reboot clears them. */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import { Checkout } from '@tooling/github/checkouts';
import { gitOrNull, snapshotTree, treeOf } from '@tooling/github/git';
import { hookStateDir } from '@tooling/lib/claude-hooks';
import { InvalidFileError } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';
import { JudgmentCallKind } from '@tooling/monorepo/config/local-verifying';

/**
 * Defines a mark as its file holds it, validated on read because the file outlives the session that
 * wrote it and a truncated write must read as no mark rather than as a mark of unknown content.
 *
 * A re-review round on a long branch may verify only the commits after a point, so `since` carries
 * that point, and a narrowed pass and a whole-branch pass are never mistaken for each other. It is
 * optional, and `judgmentCalls` and `leftToCi` default to none, so that a mark written before any
 * of them existed still reads.
 */
const LocalVerifyingMarkSchema = z.object({
  branch: z.string(),
  gaps: z.array(z.string()).default([]),
  headTree: z.string().regex(/^[0-9a-f]{40}$/),
  judgmentCalls: z
    .array(
      z.object({
        id: z.string(),
        kind: z.nativeEnum(JudgmentCallKind),
        reason: z.string().trim().min(1),
      }),
    )
    .default([]),
  leftToCi: z.array(z.object({ id: z.string(), reason: z.string() })).default([]),
  recordedAt: z.string(),
  since: z
    .string()
    .regex(/^[0-9a-f]{40}$/)
    .optional(),
  workingTree: z.string().regex(/^[0-9a-f]{40}$/),
});

/**
 * Defines the trees a checkout carried the moment its checks last passed, and when that moment was.
 */
export type LocalVerifyingMark = z.infer<typeof LocalVerifyingMarkSchema>;

const stateDir = (): string =>
  hookStateDir('claude-local-verifying-marks', process.env.LOCAL_VERIFYING_MARKS_STATE_DIR);

const markFileFor = (checkoutRoot: string): string =>
  join(stateDir(), createHash('sha256').update(checkoutRoot).digest('hex').slice(0, 16));

const noteFailure = (context: string, error: unknown): void => {
  stdout.warn(`The local-verifying-marks script: ${context} — ${String(error)}`);
};

/**
 * Reads a hash a mark is taken over, or null where git could not answer.
 *
 * The gate's fail-safe direction is to ask for a run it may not need, so a checkout git cannot read
 * yields no mark and covers no push rather than raising out of the hook.
 */
const hashOrNull = (context: string, read: () => string): null | string => {
  try {
    return read();
  } catch (error) {
    noteFailure(context, error);
    return null;
  }
};

const workingTreeHash = (checkoutRoot: string): null | string =>
  hashOrNull(`the working tree of ${checkoutRoot} could not be hashed`, () =>
    snapshotTree(checkoutRoot),
  );

const treeHashOf = (checkoutRoot: string, commit: string): null | string =>
  hashOrNull(`the tree of ${commit} in ${checkoutRoot} could not be read`, () =>
    treeOf(commit, { cwd: checkoutRoot }),
  );

interface SinceReachQuery {
  readonly checkoutRoot: string;
  readonly commit: string;
}

const sinceReaches = (
  mark: LocalVerifyingMark,
  { checkoutRoot, commit }: SinceReachQuery,
): boolean =>
  mark.since === undefined ||
  gitOrNull(['merge-base', '--is-ancestor', mark.since, commit], { cwd: checkoutRoot }) !== null;

/**
 * Answers whether a mark's since point is an ancestor of the checkout's head, which holds for a
 * mark with no since point.
 *
 * A pass over the commits since a point says nothing once that point is no longer in the history
 * being pushed, so a mark whose since point the head does not descend from covers nothing.
 */
export const markSinceReachesHead = (checkoutRoot: string, mark: LocalVerifyingMark): boolean =>
  sinceReaches(mark, { checkoutRoot, commit: 'HEAD' });

/**
 * Reads the mark recorded for a checkout, or null where none exists or what is there does not
 * parse.
 *
 * A mark failing the schema reads as absent rather than raising. The gate's fail-safe direction is
 * to ask for a run it may not need, never to wave a push through on a file it could not read.
 *
 * @param {string} checkoutRoot The absolute root of the checkout whose mark is read.
 */
export const readLocalVerifyingMark = (checkoutRoot: string): LocalVerifyingMark | null => {
  const path = markFileFor(checkoutRoot);
  const mark = readJsonFile(path, { schema: LocalVerifyingMarkSchema });
  if (mark.error !== undefined) {
    noteFailure(
      mark.error instanceof InvalidFileError
        ? `the mark at ${path} does not match the schema`
        : `the mark at ${path} could not be read`,
      mark.error.cause,
    );
  }
  return mark.data ?? null;
};

/**
 * Defines what a mark says about a tree beyond the hashes it was taken over.
 */
export interface RecordLocalVerifyingMarkOptions {
  /**
   * The parts of the tree the run left unverified, one entry per planned check that has not passed
   * and per flag that planned less than a default run, and none where it is omitted.
   */
  readonly gaps?: readonly string[];
  /**
   * The waivers and named-spec runs the pass rested on, each with its reason, and none where it is
   * omitted.
   */
  readonly judgmentCalls?: readonly Readonly<LocalVerifyingMark['judgmentCalls'][number]>[];
  /**
   * The checks the run left to CI, each with its reason, so the push gate names what CI will run
   * rather than reporting it as unverified.
   */
  readonly leftToCi?: readonly Readonly<LocalVerifyingMark['leftToCi'][number]>[];
  /**
   * The full sha of the commit the run verified the commits after, or none where it verified the
   * whole branch.
   */
  readonly since?: string;
}

/**
 * Records that the checks passed over a checkout's current working tree, replacing any earlier mark
 * for that checkout unless a narrower pass would replace a broader one.
 *
 * A pass with a since point over a tree whose mark carries none keeps that mark and writes nothing.
 * The whole-branch mark already vouches for every commit the narrower pass checked, and a since
 * mark in its place would have the push gate report a gap the branch never had.
 *
 * @param {string} checkoutRoot The absolute root of the checkout to record.
 * @param {RecordLocalVerifyingMarkOptions} [options]
 *   The parts of the tree the run left unverified, the judgment calls it rested on, the checks it
 *   left to CI, and the commit it verified the commits after.
 *
 * @throws {Error} If the state directory or the mark file cannot be written.
 *
 * @returns {LocalVerifyingMark | null}
 *   The mark written, the whole-branch mark kept in its place, or null where git could not supply
 *   its hashes.
 */
export const recordLocalVerifyingMark = (
  checkoutRoot: string,
  options?: RecordLocalVerifyingMarkOptions,
): LocalVerifyingMark | null => {
  const headTree = treeHashOf(checkoutRoot, 'HEAD');
  const workingTree = workingTreeHash(checkoutRoot);
  if (headTree === null || workingTree === null) {
    return null;
  }

  if (options?.since !== undefined) {
    const existing = readLocalVerifyingMark(checkoutRoot);
    if (existing !== null && existing.workingTree === workingTree && existing.since === undefined) {
      return existing;
    }
  }

  const mark: LocalVerifyingMark = {
    branch: Checkout.containing(checkoutRoot)?.branch ?? '',
    gaps: [...(options?.gaps ?? [])],
    headTree,
    judgmentCalls: [...(options?.judgmentCalls ?? [])],
    leftToCi: [...(options?.leftToCi ?? [])],
    recordedAt: new Date().toISOString(),
    ...(options?.since === undefined ? {} : { since: options.since }),
    workingTree,
  };

  mkdirSync(stateDir(), { recursive: true });
  writeFileSync(markFileFor(checkoutRoot), JSON.stringify(mark), 'utf8');
  return mark;
};

/**
 * Answers whether the checkout's head commit or its working tree carries exactly the tree a mark
 * was taken over, leaving the mark's since point to {@link markSinceReachesHead}.
 *
 * @param {string} checkoutRoot The absolute root of the checkout about to push.
 * @param {LocalVerifyingMark} mark The mark recorded for it.
 *
 * @returns {boolean} Whether the head or the working tree matches the mark's tree.
 */
export const markTreeCoversPush = (checkoutRoot: string, mark: LocalVerifyingMark): boolean =>
  treeHashOf(checkoutRoot, 'HEAD') === mark.workingTree ||
  workingTreeHash(checkoutRoot) === mark.workingTree;

/**
 * Reports whether a mark still vouches for the content a push from this checkout would send.
 *
 * The mark covers the push in the two cases {@link markTreeCoversPush} answers, each only where its
 * since point is an ancestor of the head, per {@link markSinceReachesHead}:
 *
 * 1. **An untouched tree**: the working tree is the one the checks ran over, byte for byte.
 * 2. **A committed pass**: the commit carries exactly that tree, which is the ordinary case of
 *    committing the passing tree and pushing it.
 *
 * In any other state the content moved after the checks ran, and the mark says nothing about where
 * it moved to.
 *
 * @param {string} checkoutRoot The absolute root of the checkout about to push.
 * @param {LocalVerifyingMark} mark The mark recorded for it.
 */
export const markCoversPush = (checkoutRoot: string, mark: LocalVerifyingMark): boolean =>
  markSinceReachesHead(checkoutRoot, mark) && markTreeCoversPush(checkoutRoot, mark);

/**
 * Answers whether a mark vouches for every commit a push sends, which holds where each one carries
 * exactly the tree the checks ran over and descends from the mark's since point.
 *
 * The working tree is not consulted, unlike {@link markCoversPush}: a push sends commits, and a
 * working tree that still matches the mark while the commit does not is the case where the commit
 * provably carries content the checks never saw.
 *
 * @param {string} checkoutRoot The absolute root of the checkout about to push.
 * @param {LocalVerifyingMark} mark The mark recorded for it.
 * @param {readonly string[]} commits The local sha of each pushed ref.
 *
 * @returns {boolean} Whether the mark covers every pushed commit; false where none is pushed.
 */
export const markCoversCommits = (
  checkoutRoot: string,
  mark: LocalVerifyingMark,
  commits: readonly string[],
): boolean =>
  commits.length > 0 &&
  commits.every(
    commit =>
      treeHashOf(checkoutRoot, commit) === mark.workingTree &&
      sinceReaches(mark, { checkoutRoot, commit }),
  );
