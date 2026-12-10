import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import { checkoutRootOf } from '@tooling/github/checkouts';
import { GitClient, GitHubClient } from '@tooling/github/client';
import { pullRequestFilesFor } from '@tooling/github/pull-requests';
import type { PullRequestLookupOptions } from '@tooling/github/pull-requests/references';
import { resolvePullRequest } from '@tooling/github/pull-requests/references';
import type { Hook, HookContext } from '@tooling/lib/claude-hooks';
import { advice, field, stringField } from '@tooling/lib/claude-hooks';
import type { Result } from '@tooling/lib/errors';
import type { IReviewFileClassifications, PullRequestFile } from '@tooling/monorepo/model';
import {
  libraryEntries,
  ReviewFileClassifications,
  ReviewPathSelection,
} from '@tooling/monorepo/model';

import { loadCheckoutReviewPresets } from '../../../../rules/index.mts';
import { changeScopeStateDir, claimOnce, releaseClaim } from '../../../../sessions/index.mts';
import { isReviewInProgress, reviewProcedureLogOf } from '../../review-procedure-log.mts';

import { reminderFor, unclassifiedReminderFor, unreviewedReminderFor } from './reminder.mts';
import { referenceReaderFor } from './tool-reads.mts';

interface ListPathOptions {
  readonly fileName: string;
  /**
   * The session's file name segment, which keys the directory under the temp directory.
   */
  readonly session: string;
}

/**
 * Resolves the file the changed list is written to: the session's scratchpad where the payload
 * names one, else a directory per session under the temp directory, so two sessions reviewing at
 * once never read each other's list.
 */
const listPathFor = (payload: unknown, { fileName, session }: ListPathOptions): string => {
  const scratch =
    stringField(payload, 'scratchpad_dir') ?? join(tmpdir(), 'claude-review-scope', session);
  return join(scratch, fileName);
};

/**
 * Names the changed-file list a diff read of one pull request writes.
 *
 * A session reviewing several pull requests at once would otherwise overwrite one list with the
 * next, so the list name a diff read gives is unique to each pull request.
 *
 * @returns {string} The file name, unique to the pull request within a session's scratchpad.
 */
export const pullRequestListNameOf = (pull: number): string =>
  `code-review-changed-files-pr-${pull}.txt`;

interface HandOff {
  readonly classificationPath: string;
  readonly classified: IReviewFileClassifications;
  readonly listPath: string;
  readonly root: string;
  readonly testsDirectory: string;
}

const writtenReminderFor = ({ root, ...subject }: HandOff): string => {
  mkdirSync(dirname(subject.listPath), { recursive: true });
  writeFileSync(subject.listPath, `${subject.classified.reviewablePaths.join('\n')}\n`);
  writeFileSync(
    subject.classificationPath,
    `${JSON.stringify(subject.classified.toJSON(), null, 2)}\n`,
  );
  return reminderFor({
    ...subject,
    selection: ReviewPathSelection.of({
      classified: subject.classified,
      entries: libraryEntries(root),
    }),
  });
};

const classificationsFor = async (
  files: readonly PullRequestFile[],
  { repo, root }: PullRequestLookupOptions,
): Promise<Result<IReviewFileClassifications, Error>> => {
  const loaded = await loadCheckoutReviewPresets({ env: process.env, root });
  if (loaded.error !== undefined) {
    return loaded;
  }
  return ReviewFileClassifications.ofPullRequestFiles({
    checks: loaded.data.checks.fallback,
    config: loaded.data.config,
    files,
    git: GitClient.at({ cwd: root }),
    github: GitHubClient.at({ cwd: root }),
    repo,
  });
};

const checkoutOf = (cwd: string): null | string => checkoutRootOf(resolve(cwd));

const isCaptureOpenFor = (pull: number, sessionId: string | undefined): boolean =>
  sessionId !== undefined && reviewProcedureLogOf(sessionId).isCaptureOpenFor(pull);

/**
 * Names the claim that hands one agent the selection for one pull request.
 *
 * The harness adds a `PreToolUse` hook's context only to the agent whose call ran the hook, and a
 * subagent's calls carry its parent's session id beside an `agent_id` of their own, so a claim
 * keyed on the session alone hands the selection to whichever agent reads the diff first.
 */
const claimKeyOf = (pull: number, payload: unknown): string =>
  `review-scope-pr-${pull}-${stringField(payload, 'agent_id') ?? 'main'}`;

interface PullRequestHandOffOptions {
  readonly pull: number;
  readonly repo: null | string;
  readonly root: string;
  readonly session: string;
}

const pullRequestReminderFor = async (
  payload: unknown,
  { pull, repo, root, session }: PullRequestHandOffOptions,
): Promise<Result<null | string, Error>> => {
  const files = pullRequestFilesFor(pull, { repo, root });
  if (files.error !== undefined) {
    return files;
  }
  if (files.data.length === 0) {
    return { data: null };
  }
  const classified = await classificationsFor(files.data, { repo, root });
  if (classified.error !== undefined) {
    return classified;
  }
  if (!classified.data.hasReviewable) {
    return { data: unreviewedReminderFor(classified.data.summaryLines) };
  }
  return {
    data: writtenReminderFor({
      classificationPath: listPathFor(payload, {
        fileName: `code-review-classification-pr-${pull}.json`,
        session,
      }),
      classified: classified.data,
      listPath: listPathFor(payload, { fileName: pullRequestListNameOf(pull), session }),
      root,
      testsDirectory: listPathFor(payload, { fileName: `code-review-tests-pr-${pull}`, session }),
    }),
  };
};

const diffReadReminder = async (
  payload: unknown,
  { cwd, session }: HookContext,
): Promise<null | string> => {
  const reader = referenceReaderFor(stringField(payload, 'tool_name') ?? '');
  const reference = reader?.(field(payload, 'tool_input')) ?? null;
  if (reference === null || isReviewInProgress(stringField(payload, 'session_id'))) {
    return null;
  }
  const root = checkoutOf(cwd);
  if (root === null) {
    return null;
  }
  const resolved = resolvePullRequest(reference, root);
  if (resolved === null || isCaptureOpenFor(resolved.pull, stringField(payload, 'session_id'))) {
    return null;
  }
  const claimKey = claimKeyOf(resolved.pull, payload);
  const claimOptions = {
    sessionId: stringField(payload, 'session_id'),
    stateDir: changeScopeStateDir(),
  };
  if (!claimOnce(claimKey, claimOptions)) {
    return null;
  }
  let isHandedOver = false;
  try {
    const { data, error } = await pullRequestReminderFor(payload, { ...resolved, root, session });
    if (error !== undefined) {
      return unclassifiedReminderFor(error);
    }
    isHandedOver = data !== null;
    return data;
  } finally {
    if (!isHandedOver) {
      releaseClaim(claimKey, claimOptions);
    }
  }
};

/**
 * Answers a pull request's diff read with the rule selection for that pull request's classified
 * files, once per pull request for each agent in a session, after writing the reviewed paths and
 * the classification to the files its bundler commands name. A pull request with no reviewed file
 * is answered with its classification summary and a note that no rules load for it, and one whose
 * files GitHub, the review config or git cannot give is answered with that failure.
 *
 * The hook answers nothing for any other call, a pull request that cannot be resolved or changes
 * no file, a pull request whose selection the agent already holds, or a session reviewing through
 * `pr-reviewing`, whose checks decide what it loads.
 *
 * A review run by a plugin or a user's own skill attaches rules only as it reads files, but every
 * review fetches the diff it reviews.
 */
export const hook: Hook = async (payload, context) => {
  if (stringField(payload, 'hook_event_name') !== 'PreToolUse') {
    return null;
  }
  const reminder = await diffReadReminder(payload, context);
  return reminder === null ? null : advice(reminder);
};
