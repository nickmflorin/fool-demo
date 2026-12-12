import { join, resolve } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type { Author } from './content.mts';
import type { LockData } from './lock.mts';
import type {
  IScenarioGitHub,
  PeerRespondOptions,
  PlanLine,
  ScenarioOptions,
  StatusLine,
} from './types.mts';
import type {
  Account,
  RepositoryBranch,
  RepositoryCoordinates,
  RepositoryPullRequest,
} from '../clients/repository-content.mts';

import { CiStateFile, ciStatePathOf } from '../ci/state.mts';

import {
  BaseTag,
  FallbackReply,
  FixCommitMessage,
  FixPatch,
  Issues,
  KeepLabel,
  Labels,
  MainBranch,
  Milestone,
  PeerLogin,
  PreparedReplies,
  PullRequests,
  RespondingPullRequest,
  ReviewBody,
  ReviewComments,
  ReviewedPullRequest,
  WriteScopes,
} from './content.mts';
import { ScenarioError } from './errors.mts';
import { clearRunState } from './local-state.mts';
import { issueLockKey, lockItemOf, pullRequestLockKey, ScenarioLock } from './lock.mts';

const CiWorkflowPath = '.github/workflows/ci.yml';

const ChangesRequested = 'CHANGES_REQUESTED';

const MillisecondsPerSecond = 1000;

const MillisecondsPerMinute = 60_000;

const ShortShaLength = 7;

interface ResetTargets {
  readonly baseSha: string;
  readonly issues: readonly { readonly number: number; readonly title: string }[];
  readonly mainSha: string;
  readonly plan: PlanLine;
  readonly pullRequests: readonly RepositoryPullRequest[];
}

interface ActingPeer {
  readonly account: Account;
  readonly github: IScenarioGitHub;
  readonly token: string;
}

type ResolvedPeer = ActingPeer | { readonly skipReason: string };

const failure = (detail: string, cause?: unknown): { readonly error: ScenarioError } => ({
  error: new ScenarioError({ cause, detail }),
});

const emailOf = ({ id, login }: Account): string => `${id}+${login}@users.noreply.github.com`;

const lowerFirst = (text: string): string => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

const plural = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : noun.endsWith('ch') ? 'es' : 's'}`;

const OwnerArticle = {
  peer: "the teammate's",
  presenter: 'the',
} as const satisfies Record<Author, string>;

const ownerLabel = (author: Author, thing: string): string => `${OwnerArticle[author]} ${thing}`;

const byState = <Item extends { readonly state: 'closed' | 'open' }>(
  items: readonly Item[],
): Record<'closed' | 'open', readonly Item[]> => ({
  closed: [],
  open: [],
  ...Object.groupBy(items, ({ state }) => state),
});

const openOf = <Item extends { readonly state: 'closed' | 'open' }>(
  items: readonly Item[],
): readonly Item[] => Object.groupBy(items, ({ state }) => state).open ?? [];

const lineOf = (text: string, anchor: string): null | number => {
  const index = text.split('\n').findIndex(line => line.includes(anchor));
  return index === -1 ? null : index + 1;
};

const branchNamesOf = (
  branches: readonly RepositoryBranch[],
  kept: ReadonlySet<string>,
): readonly string[] =>
  branches
    .map(({ name }) => name)
    .filter(name => name !== MainBranch && !kept.has(name))
    .toSorted((left, right) => left.localeCompare(right));

const replyTo = (comment: string): string =>
  PreparedReplies.find(({ pattern }) => pattern.test(comment))?.body ?? FallbackReply;

/**
 * Owns the demo's GitHub content in one repository: what it holds now, the seed that creates it,
 * the reset that removes it, and the teammate's prepared response.
 */
export class Scenario {
  readonly #lock: ScenarioLock;
  readonly #options: ScenarioOptions;
  readonly #peerRemote: string;
  readonly #repository: RepositoryCoordinates;

  private constructor(options: ScenarioOptions) {
    this.#options = options;
    this.#repository = options.repository;
    this.#peerRemote = `https://github.com/${options.repository.owner}/${options.repository.repo}.git`;
    this.#lock = ScenarioLock.at(options.mainCheckoutRoot);
  }

  public static of(options: ScenarioOptions): Scenario {
    return new Scenario(options);
  }

  public markBase(): Result<string, Error> {
    return this.#step(
      'mark-base',
      'Marking the current main as the base a reset returns to',
      () => {
        const main = this.#mainSha();
        if (main.error !== undefined) {
          return main;
        }
        const base = this.#baseSha();
        if (base.error !== undefined) {
          return base;
        }
        const ref = { ...this.#repository, ref: `tags/${BaseTag}`, sha: main.data };
        const written =
          base.data === null
            ? this.#options.github.createRef(ref)
            : base.data === main.data
              ? { data: null }
              : this.#options.github.forceRef(ref);
        if (written.error !== undefined) {
          return written;
        }
        return { data: `${BaseTag} marks ${main.data.slice(0, ShortShaLength)}` };
      },
    );
  }

  public async peerRespond({
    intervalSeconds,
    timeoutMinutes,
  }: PeerRespondOptions): Promise<Result<string, Error>> {
    const peer = this.#resolvePeer();
    if (peer.error !== undefined) {
      return peer;
    }
    if ('skipReason' in peer.data) {
      this.#options.report({
        detail: peer.data.skipReason,
        id: 'peer-respond',
        kind: 'step',
        label: `Responding as the teammate on: ${RespondingPullRequest.name}`,
        state: 'skipped',
      });
      return { data: `Skipped: ${peer.data.skipReason}.` };
    }
    const acting = peer.data;
    const lock = this.#lock.read();
    const item =
      lock === null ? undefined : lockItemOf(lock, pullRequestLockKey(RespondingPullRequest.key));
    if (item === undefined) {
      return failure(
        `The scenario holds no "${RespondingPullRequest.name}" pull request. Run seed first.`,
      );
    }
    const coordinates = { ...this.#repository, number: item.number };

    const waitLabel = [
      'Waiting for a review that requests changes on:',
      RespondingPullRequest.name,
    ].join(' ');
    this.#options.report({ id: 'wait-review', kind: 'step', label: waitLabel, state: 'started' });
    const deadline = this.#options.now().getTime() + timeoutMinutes * MillisecondsPerMinute;
    for (;;) {
      const reviews = this.#options.github.readReviews(coordinates);
      if (reviews.error !== undefined) {
        return this.#failed('wait-review', waitLabel, reviews.error);
      }
      const requested = reviews.data.find(
        review => review.state === ChangesRequested && review.author !== PeerLogin,
      );
      if (requested !== undefined) {
        this.#options.report({
          detail: `requested by ${requested.author}`,
          id: 'wait-review',
          kind: 'step',
          label: waitLabel,
          state: 'done',
        });
        break;
      }
      if (this.#options.now().getTime() >= deadline) {
        return this.#failed(
          'wait-review',
          waitLabel,
          new ScenarioError({ detail: `no such review within ${timeoutMinutes} minutes` }),
        );
      }
      await this.#options.wait(intervalSeconds * MillisecondsPerSecond);
    }

    const pushed = this.#step(
      'push-fix',
      `Pushing the teammate's fix to: ${RespondingPullRequest.name}`,
      () => {
        const pullRequests = this.#options.github.readPullRequests(this.#repository);
        if (pullRequests.error !== undefined) {
          return pullRequests;
        }
        const pullRequest = pullRequests.data.find(({ number }) => number === item.number);
        if (pullRequest === undefined) {
          return failure(`pull request #${item.number} was not found`);
        }
        const fetched = this.#options.git.fetchOriginRefs([pullRequest.headBranch]);
        if (fetched.error !== undefined) {
          return fetched;
        }
        const commit = this.#options.git.commitPatch({
          author: { email: emailOf(acting.account), name: acting.account.login },
          message: FixCommitMessage,
          parent: pullRequest.headSha,
          patchPath: join(this.#options.patchesDirectory, FixPatch),
        });
        if (commit.error !== undefined) {
          return commit;
        }
        const sent = this.#options.git.pushCommitTo({
          branch: pullRequest.headBranch,
          commit: commit.data,
          remote: this.#peerRemote,
          token: acting.token,
        });
        if (sent.error !== undefined) {
          return sent;
        }
        return { data: commit.data.slice(0, ShortShaLength) };
      },
    );
    if (pushed.error !== undefined) {
      return pushed;
    }

    const comments = this.#options.github.readReviewComments(coordinates);
    if (comments.error !== undefined) {
      return comments;
    }
    const answered = new Set(
      comments.data.flatMap(({ author, inReplyTo }) =>
        author === PeerLogin && inReplyTo !== null ? [inReplyTo] : [],
      ),
    );
    const open = comments.data.filter(
      ({ author, id, inReplyTo }) =>
        inReplyTo === null && author !== PeerLogin && !answered.has(id),
    );
    for (const comment of open) {
      const replied = this.#step(
        `reply:${comment.id}`,
        `Replying as the teammate to the comment on: ${comment.path}`,
        () => {
          const sent = acting.github.createReviewReply({
            ...coordinates,
            body: replyTo(comment.body),
            commentId: comment.id,
          });
          return sent.error === undefined ? { data: undefined } : sent;
        },
      );
      if (replied.error !== undefined) {
        return replied;
      }
    }
    return {
      data: `The teammate pushed the fix and answered ${plural(open.length, 'review comment')}.`,
    };
  }

  public reset(yes: boolean): Result<string, Error> {
    const targets = this.#resetTargets();
    if (targets.error !== undefined) {
      return targets;
    }
    this.#options.report(targets.data.plan);
    if (!yes) {
      return { data: 'Nothing was changed. Run reset --yes to carry out this plan.' };
    }

    for (const { number, title } of targets.data.pullRequests) {
      const closed = this.#step(
        `close-pull-request:${number}`,
        `Closing pull request #${number}: ${title}`,
        () => this.#discarding(this.#options.github.closeIssue({ ...this.#repository, number })),
      );
      if (closed.error !== undefined) {
        return closed;
      }
    }
    for (const { number, title } of targets.data.issues) {
      const closed = this.#step(`close-issue:${number}`, `Closing issue #${number}: ${title}`, () =>
        this.#discarding(this.#options.github.closeIssue({ ...this.#repository, number })),
      );
      if (closed.error !== undefined) {
        return closed;
      }
    }
    for (const branch of targets.data.plan.deletesBranches) {
      const deleted = this.#step(`delete-branch:${branch}`, `Deleting the branch: ${branch}`, () =>
        this.#discarding(
          this.#options.github.deleteRef({ ...this.#repository, ref: `heads/${branch}` }),
        ),
      );
      if (deleted.error !== undefined) {
        return deleted;
      }
    }
    const moved = this.#step('move-main', 'Moving main back to the base', () => {
      if (targets.data.mainSha === targets.data.baseSha) {
        return { data: 'main is already at the base' };
      }
      const forced = this.#options.github.forceRef({
        ...this.#repository,
        ref: `heads/${MainBranch}`,
        sha: targets.data.baseSha,
      });
      return forced.error === undefined
        ? { data: `main is at ${targets.data.baseSha.slice(0, ShortShaLength)}` }
        : forced;
    });
    if (moved.error !== undefined) {
      return moved;
    }
    const cleared = this.#step('local-state', 'Clearing the local run state', () => {
      const deleted = new Set(targets.data.plan.deletesBranches);
      const own = resolve(this.#options.checkoutRoot);
      const removed = [...this.#options.git.getWorktreesByBranch()].filter(
        ([branch, path]) =>
          deleted.has(branch) &&
          resolve(path) !== own &&
          resolve(path) !== resolve(this.#options.mainCheckoutRoot),
      );
      for (const [, path] of removed) {
        const gone = this.#options.git.removeWorktreeForcibly(path);
        if (gone.error !== undefined) {
          return gone;
        }
      }
      clearRunState(this.#options.mainCheckoutRoot);
      this.#lock.remove();
      return { data: `removed ${plural(removed.length, 'worktree')}` };
    });
    if (cleared.error !== undefined) {
      return cleared;
    }
    return {
      data: [
        `Reset: closed ${plural(targets.data.pullRequests.length, 'pull request')}`,
        `and ${plural(targets.data.issues.length, 'issue')},`,
        `deleted ${plural(targets.data.plan.deletesBranches.length, 'branch')},`,
        'and main is at the base.',
      ].join(' '),
    };
  }

  public seed(): Result<string, Error> {
    if (this.#lock.exists) {
      return failure(
        this.#lock.isComplete
          ? 'The scenario is already seeded. Reset it before seeding again.'
          : 'An earlier seed did not finish. Reset the scenario, then seed again.',
      );
    }
    const base = this.#baseSha();
    if (base.error !== undefined) {
      return base;
    }
    if (base.data === null) {
      return failure(`The ${BaseTag} tag does not exist. Run mark-base first.`);
    }
    const branches = this.#options.github.readBranches(this.#repository);
    if (branches.error !== undefined) {
      return branches;
    }
    const mainSha = branches.data.find(({ name }) => name === MainBranch)?.sha;
    if (mainSha === undefined) {
      return failure(`The repository has no ${MainBranch} branch.`);
    }
    const existing = this.#options.github.readIssuesAndPullRequests(this.#repository);
    if (existing.error !== undefined) {
      return existing;
    }
    const presenter = this.#options.github.readViewer();
    if (presenter.error !== undefined) {
      return presenter;
    }
    const peer = this.#resolvePeer();
    if (peer.error !== undefined) {
      return peer;
    }
    const open = existing.data.filter(({ state }) => state === 'open');
    const lock: LockData = {
      base: base.data,
      incomplete: true,
      items: {},
      preserved: {
        branches: branches.data.map(({ name }) => name).filter(name => name !== MainBranch),
        issues: open.filter(issue => !issue.isPullRequest).map(({ number }) => number),
        pullRequests: open.filter(issue => issue.isPullRequest).map(({ number }) => number),
      },
      repository: `${this.#repository.owner}/${this.#repository.repo}`,
      seededAt: this.#options.now().toISOString(),
      skipped: [],
      version: 1,
    };
    this.#lock.write(lock);
    const fetched = this.#options.git.fetchOriginRefs([MainBranch]);
    if (fetched.error !== undefined) {
      return fetched;
    }

    const labelled = this.#ensureLabels();
    if (labelled.error !== undefined) {
      return labelled;
    }
    const milestone = this.#ensureMilestone();
    if (milestone.error !== undefined) {
      return milestone;
    }

    const actorOf = (author: Author) => {
      switch (author) {
        case 'peer': {
          return 'skipReason' in peer.data ? null : { ...peer.data, remote: this.#peerRemote };
        }
        case 'presenter': {
          return {
            account: presenter.data,
            github: this.#options.github,
            remote: 'origin',
            token: undefined,
          };
        }
      }
    };

    const skipReason = 'skipReason' in peer.data ? peer.data.skipReason : '';

    const skip = (id: string, label: string, detail: string): void => {
      this.#options.report({ detail, id, kind: 'step', label, state: 'skipped' });
      lock.skipped.push(id);
      this.#lock.write(lock);
    };

    for (const issue of Issues) {
      const id = issueLockKey(issue.key);
      const label = `Filing ${ownerLabel(issue.author, 'issue')}: ${issue.title}`;
      const actor = actorOf(issue.author);
      if (actor === null) {
        skip(id, label, skipReason);
        continue;
      }
      const filed = this.#step(
        id,
        label,
        () =>
          actor.github.createIssue({
            ...this.#repository,
            body: issue.body,
            labels: issue.labels,
            milestone: milestone.data,
            title: issue.title,
          }),
        number => `#${number}`,
      );
      if (filed.error !== undefined) {
        return filed;
      }
      lock.items[id] = { kind: 'issue', number: filed.data };
      this.#lock.write(lock);
    }

    const commits = new Map<string, string>();
    for (const spec of PullRequests) {
      const branchId = `branch:${spec.key}`;
      const branchLabel = `Pushing ${ownerLabel(spec.author, 'branch')}: ${spec.branch}`;
      const id = pullRequestLockKey(spec.key);
      const label = `Opening ${ownerLabel(spec.author, 'pull request')}: ${spec.name}`;
      const actor = actorOf(spec.author);
      const issue = lockItemOf(lock, issueLockKey(spec.key));
      const parent = spec.base === null ? mainSha : commits.get(spec.base.key);
      if (actor === null || issue === undefined || parent === undefined) {
        const reason = actor === null ? skipReason : 'what it builds on was skipped';
        skip(branchId, branchLabel, reason);
        skip(id, label, reason);
        continue;
      }
      const pushed = this.#step(
        branchId,
        branchLabel,
        () => {
          const commit = this.#options.git.commitPatch({
            author: { email: emailOf(actor.account), name: actor.account.login },
            message: spec.title,
            parent,
            patchPath: join(this.#options.patchesDirectory, spec.patch),
          });
          if (commit.error !== undefined) {
            return commit;
          }
          const sent = this.#options.git.pushCommitTo({
            branch: spec.branch,
            commit: commit.data,
            force: true,
            remote: actor.remote,
            token: actor.token,
          });
          return sent.error === undefined ? { data: commit.data } : sent;
        },
        commit => commit.slice(0, ShortShaLength),
      );
      if (pushed.error !== undefined) {
        return pushed;
      }
      commits.set(spec.key, pushed.data);
      const opened = this.#step(
        id,
        label,
        () =>
          actor.github.createPullRequest({
            ...this.#repository,
            base: spec.base?.branch ?? MainBranch,
            body: [`Closes #${issue.number} (${lowerFirst(spec.issue.title)})`, spec.body].join(
              '\n\n',
            ),
            head: spec.branch,
            title: spec.title,
          }),
        ({ number }) => `#${number}`,
      );
      if (opened.error !== undefined) {
        return opened;
      }
      lock.items[id] = { branch: spec.branch, kind: 'pullRequest', number: opened.data.number };
      this.#lock.write(lock);
    }

    const reviewed = this.#seedReview(lock, commits.get(ReviewedPullRequest.key), peer.data, skip);
    if (reviewed.error !== undefined) {
      return reviewed;
    }

    const { incomplete: _seeding, ...finished } = lock;
    this.#lock.write(finished);
    const created = Object.values(lock.items).map(({ kind }) => kind);
    const made = [
      `Seeded ${plural(created.filter(kind => kind === 'issue').length, 'issue')}`,
      `and ${plural(created.filter(kind => kind === 'pullRequest').length, 'pull request')}`,
    ].join(' ');
    return {
      data:
        lock.skipped.length === 0
          ? `${made}, with the teammate's review comments.`
          : [
              `${made}.`,
              `Skipped ${plural(lock.skipped.length, 'step')} of the teammate's: ${skipReason}.`,
            ].join(' '),
    };
  }

  public status(): Result<string, Error> {
    const base = this.#baseSha();
    if (base.error !== undefined) {
      return base;
    }
    const issues = this.#options.github.readIssuesAndPullRequests(this.#repository);
    if (issues.error !== undefined) {
      return issues;
    }
    const pullRequests = this.#options.github.readPullRequests(this.#repository);
    if (pullRequests.error !== undefined) {
      return pullRequests;
    }
    const branches = this.#options.github.readBranches(this.#repository);
    if (branches.error !== undefined) {
      return branches;
    }
    const collaborators = this.#options.github.readCollaborators(this.#repository);
    if (collaborators.error !== undefined) {
      return collaborators;
    }
    const workflows = this.#options.github.readWorkflows(this.#repository);
    if (workflows.error !== undefined) {
      return workflows;
    }
    const runs = this.#options.github.readWorkflowRuns(this.#repository);
    if (runs.error !== undefined) {
      return runs;
    }
    const ahead = this.#aheadOfBase(base.data);
    if (ahead.error !== undefined) {
      return ahead;
    }
    const plainIssues = byState(issues.data.filter(issue => !issue.isPullRequest));
    const pullRequestsByState = byState(pullRequests.data);
    const merged = pullRequests.data.filter(({ isMerged }) => isMerged).length;

    const status: StatusLine = {
      base: base.data ?? '',
      branches: branches.data.filter(({ name }) => name !== MainBranch).length,
      ci: {
        // GitHub Actions' last run, else the simulated CI's, which posts statuses and no runs.
        lastConclusion:
          runs.data.find(({ conclusion, path }) => path === CiWorkflowPath && conclusion !== null)
            ?.conclusion ??
          CiStateFile.at(ciStatePathOf(this.#options.mainCheckoutRoot)).lastConclusion(),
        workflowRegistered: workflows.data.some(({ path }) => path === CiWorkflowPath),
      },
      issues: {
        closed: plainIssues.closed.length,
        open: plainIssues.open.length,
      },
      kind: 'status',
      mainAheadOfBase: ahead.data.length,
      peer: {
        collaborator: collaborators.data.some(
          login => login.toLowerCase() === PeerLogin.toLowerCase(),
        ),
        login: PeerLogin,
        tokenPresent: this.#options.tokenPresent,
      },
      pullRequests: {
        closed: pullRequestsByState.closed.length - merged,
        merged,
        open: pullRequestsByState.open.length,
      },
      seeded: this.#lock.isComplete,
    };
    this.#options.report(status);
    return { data: status.seeded ? 'The scenario is seeded.' : 'The scenario is not seeded.' };
  }

  #aheadOfBase(
    base: null | string,
  ): Result<readonly { readonly sha: string; readonly subject: string }[], Error> {
    if (base === null) {
      return { data: [] };
    }
    const comparison = this.#options.github.readComparison({
      ...this.#repository,
      base: BaseTag,
      head: MainBranch,
    });
    return comparison.error === undefined ? { data: comparison.data.commits } : comparison;
  }

  #baseSha(): Result<null | string, Error> {
    const refs = this.#options.github.readMatchingRefs({
      ...this.#repository,
      ref: `tags/${BaseTag}`,
    });
    if (refs.error !== undefined) {
      return refs;
    }
    return { data: refs.data.find(({ ref }) => ref === `refs/tags/${BaseTag}`)?.sha ?? null };
  }

  #discarding(result: Result<unknown, Error>): Result<undefined, Error> {
    return result.error === undefined ? { data: undefined } : result;
  }

  #ensureLabels(): Result<null, Error> {
    const existing = this.#options.github.readLabels(this.#repository);
    if (existing.error !== undefined) {
      return existing;
    }
    const names = new Set(existing.data.map(name => name.toLowerCase()));
    for (const label of Labels) {
      const made = this.#step(`label:${label.name}`, `Creating the label: ${label.name}`, () => {
        if (names.has(label.name)) {
          return { data: 'already there' };
        }
        const created = this.#options.github.createLabel({ ...this.#repository, ...label });
        return created.error === undefined ? { data: undefined } : created;
      });
      if (made.error !== undefined) {
        return made;
      }
    }
    return { data: null };
  }

  #ensureMilestone(): Result<number, Error> {
    let found: number | undefined;
    const ensured = this.#step('milestone', `Creating the milestone: ${Milestone.title}`, () => {
      const existing = this.#options.github.readMilestones(this.#repository);
      if (existing.error !== undefined) {
        return existing;
      }
      found = existing.data.find(({ title }) => title === Milestone.title)?.number;
      if (found !== undefined) {
        return { data: 'already there' };
      }
      const created = this.#options.github.createMilestone({ ...this.#repository, ...Milestone });
      if (created.error !== undefined) {
        return created;
      }
      found = created.data.number;
      return { data: undefined };
    });
    if (ensured.error !== undefined) {
      return ensured;
    }
    return found === undefined ? failure('The milestone was not created.') : { data: found };
  }

  #failed(id: string, label: string, error: Error): { readonly error: Error } {
    this.#options.report({ detail: error.message, id, kind: 'step', label, state: 'failed' });
    return { error };
  }

  #mainSha(): Result<string, Error> {
    const branches = this.#options.github.readBranches(this.#repository);
    if (branches.error !== undefined) {
      return branches;
    }
    const main = branches.data.find(({ name }) => name === MainBranch);
    return main === undefined
      ? failure(`The repository has no ${MainBranch} branch.`)
      : { data: main.sha };
  }

  #resetTargets(): Result<ResetTargets, Error> {
    const base = this.#baseSha();
    if (base.error !== undefined) {
      return base;
    }
    if (base.data === null) {
      return failure(`The ${BaseTag} tag does not exist. Run mark-base first.`);
    }
    const issues = this.#options.github.readIssuesAndPullRequests(this.#repository);
    if (issues.error !== undefined) {
      return issues;
    }
    const pullRequests = this.#options.github.readPullRequests(this.#repository);
    if (pullRequests.error !== undefined) {
      return pullRequests;
    }
    const branches = this.#options.github.readBranches(this.#repository);
    if (branches.error !== undefined) {
      return branches;
    }
    const ahead = this.#aheadOfBase(base.data);
    if (ahead.error !== undefined) {
      return ahead;
    }
    const main = branches.data.find(({ name }) => name === MainBranch);
    if (main === undefined) {
      return failure(`The repository has no ${MainBranch} branch.`);
    }
    const preserved = this.#lock.read()?.preserved ?? {
      branches: [],
      issues: [],
      pullRequests: [],
    };
    const isKept = (labels: readonly string[]): boolean => labels.includes(KeepLabel);
    const openPullRequests = openOf(pullRequests.data);
    const closing = openPullRequests
      .filter(({ labels, number }) => !isKept(labels) && !preserved.pullRequests.includes(number))
      .toSorted((left, right) => left.number - right.number);
    const keptBranches = new Set([
      ...preserved.branches,
      ...openPullRequests
        .filter(pullRequest => !closing.includes(pullRequest))
        .map(kept => kept.headBranch),
    ]);
    const closingIssues = openOf(issues.data)
      .filter(
        ({ isPullRequest, labels, number }) =>
          !isPullRequest && !isKept(labels) && !preserved.issues.includes(number),
      )
      .toSorted((left, right) => left.number - right.number);
    return {
      data: {
        baseSha: base.data,
        issues: closingIssues,
        mainSha: main.sha,
        plan: {
          closes: {
            issues: closingIssues.map(({ number }) => number),
            pullRequests: closing.map(({ number }) => number),
          },
          deletesBranches: branchNamesOf(branches.data, keptBranches),
          discardsCommits: ahead.data,
          kind: 'plan',
        },
        pullRequests: closing,
      },
    };
  }

  #resolvePeer(): Result<ResolvedPeer, Error> {
    if ('skipReason' in this.#options.peer) {
      return { data: this.#options.peer };
    }
    const viewer = this.#options.peer.github.readViewer();
    if (viewer.error !== undefined) {
      return { data: { skipReason: "the teammate's token was not accepted by GitHub" } };
    }
    if (viewer.data.login.toLowerCase() !== PeerLogin.toLowerCase()) {
      return { data: { skipReason: `the teammate's token does not belong to ${PeerLogin}` } };
    }
    const scopes = this.#options.peer.github.readTokenScopes();
    if (scopes.error !== undefined) {
      return { data: { skipReason: "the teammate's token was not accepted by GitHub" } };
    }
    if (scopes.data !== null && !scopes.data.some(scope => WriteScopes.includes(scope))) {
      return {
        data: {
          skipReason: [
            "the teammate's token has neither the repo nor the public_repo scope,",
            'so GitHub refuses its writes',
          ].join(' '),
        },
      };
    }
    const collaborators = this.#options.github.readCollaborators(this.#repository);
    if (collaborators.error !== undefined) {
      return collaborators;
    }
    if (!collaborators.data.some(login => login.toLowerCase() === PeerLogin.toLowerCase())) {
      return {
        data: { skipReason: `${PeerLogin} has not accepted the invitation to the repository` },
      };
    }
    return {
      data: {
        account: viewer.data,
        github: this.#options.peer.github,
        token: this.#options.peer.token,
      },
    };
  }

  #seedReview(
    lock: LockData,
    commit: string | undefined,
    peer: ResolvedPeer,
    skip: (id: string, label: string, detail: string) => void,
  ): Result<null, Error> {
    const id = `review:${ReviewedPullRequest.key}`;
    const label = `Posting the teammate's review comments on: ${ReviewedPullRequest.name}`;
    const pullRequest = lockItemOf(lock, pullRequestLockKey(ReviewedPullRequest.key));
    if ('skipReason' in peer) {
      skip(id, label, peer.skipReason);
      return { data: null };
    }
    if (pullRequest === undefined || commit === undefined) {
      skip(id, label, 'the pull request was skipped');
      return { data: null };
    }
    const posted = this.#step(id, label, () => {
      const comments = ReviewComments.map(({ anchor, body, path }) => {
        const text = this.#options.git.getFileTextAt({ path, ref: commit });
        const line = text === null ? null : lineOf(text, anchor);
        return line === null ? null : { body, line, path };
      });
      const placed = comments.filter(comment => comment !== null);
      if (placed.length !== comments.length) {
        return failure('A review comment found no line to sit on.');
      }
      const review = peer.github.createCommentReview({
        ...this.#repository,
        body: ReviewBody,
        comments: placed,
        commitId: commit,
        number: pullRequest.number,
      });
      return review.error === undefined ? { data: plural(placed.length, 'comment') } : review;
    });
    return posted.error === undefined ? { data: null } : posted;
  }

  #step<Data>(
    id: string,
    label: string,
    action: () => Result<Data, Error>,
    detailOf: (data: Data) => string | undefined = data =>
      typeof data === 'string' ? data : undefined,
  ): Result<Data, Error> {
    this.#options.report({ id, kind: 'step', label, state: 'started' });
    const result = action();
    if (result.error !== undefined) {
      return this.#failed(id, label, result.error);
    }
    const detail = detailOf(result.data);
    this.#options.report({
      ...(detail === undefined ? {} : { detail }),
      id,
      kind: 'step',
      label,
      state: 'done',
    });
    return result;
  }
}
