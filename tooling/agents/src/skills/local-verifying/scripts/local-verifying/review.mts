import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';
import { stdout } from '@larder/node-lib/output/stdout';
import { readJsonFile } from '@tooling/lib/json-file';
import { LocalVerifyingCache } from '@tooling/monorepo/config/local-verifying';

import type { CheckRecord, Session } from './types.mts';

import { ReviewId } from './catalog.mts';
import { gitLines } from './checkout.mts';
import { readRecord, writeRecord } from './records.mts';

export interface ReviewVerdict {
  readonly root: string;
  readonly status: string;
}

/**
 * Defines what `review-scope` left behind for `record` to stamp a verdict onto.
 */
const PendingReviewSchema = z.object({ fingerprint: z.string(), tree: z.string() });

const isRecordStatus = (value: string): value is CheckRecord['status'] =>
  value === 'fail' || value === 'pass';

/**
 * Snapshots the state a corpus review is about to read and prints the files it covers.
 */
export const reviewScope = ({ options, planned, root }: Session): number => {
  const { plan } = planned.current();
  const previous = readRecord({ id: ReviewId, root });
  const previousTree = options['since-last'] === true ? previous?.tree : undefined;
  const sinceLast = previousTree !== undefined;

  const delta =
    previousTree === undefined
      ? null
      : new Set(
          gitLines(root, [
            'diff-tree',
            '-r',
            '--no-renames',
            '--name-only',
            previousTree,
            plan.tree,
          ]),
        );

  const files = plan.present.filter(path => delta === null || delta.has(path));
  mkdirSync(join(root, LocalVerifyingCache.root), { recursive: true });
  writeFileSync(
    join(root, LocalVerifyingCache.reviewPending),
    `${JSON.stringify({ fingerprint: plan.diffDigest, tree: plan.tree }, null, 2)}\n`,
  );
  stdout.write(
    [
      `review scope · ${sinceLast ? 'changed since the last review' : 'the whole branch diff'}`,
      `diff: git diff ${previousTree ?? plan.base} ${plan.tree} -- <file>`,
      `files (${files.length}):`,
      ...files.map(file => `  ${file}`),
    ].join('\n'),
  );
  return 0;
};

export const recordReview = ({ root, status }: ReviewVerdict): number => {
  const pending = readJsonFile(join(root, LocalVerifyingCache.reviewPending), {
    schema: PendingReviewSchema,
  });

  if (pending.error !== undefined) {
    throw pending.error;
  }
  if (!isRecordStatus(status) || pending.data === null) {
    stdout.error('usage: record review:changed pass|fail, after review-scope');
    return 2;
  }
  writeRecord({
    id: ReviewId,
    record: {
      at: new Date().toISOString(),
      fingerprint: pending.data.fingerprint,
      status,
      tree: pending.data.tree,
    },
    root,
  });
  stdout.success(`recorded ${ReviewId} ${status}`);
  return 0;
};
