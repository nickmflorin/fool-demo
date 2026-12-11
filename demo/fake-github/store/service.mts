import type { BareRemote, RemoteCommit } from './remote.mts';
import type {
  FakeComment,
  FakeIssue,
  FakeReview,
  FakeReviewComment,
  FakeState,
  FakeStatus,
  FakeThread,
  FakeUser,
  ReviewState,
  StatusState,
} from './types.mts';

import { nextIdOf, recordEvent } from './store.mts';
import type { FakeStore } from './store.mts';

/**
 * An error the fake reports the way GitHub would: an HTTP status and a message.
 */
export class FakeGitHubError extends Error {
  public override readonly name = 'FakeGitHubError';
  public readonly status: number;

  public constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type MergeableState = 'CONFLICTING' | 'MERGEABLE' | 'UNKNOWN';

export type MergeStateStatus = 'BEHIND' | 'BLOCKED' | 'CLEAN' | 'DIRTY' | 'DRAFT' | 'UNKNOWN' | 'UNSTABLE';

export type ReviewDecision = 'APPROVED' | 'CHANGES_REQUESTED' | 'REVIEW_REQUIRED' | null;

export type RollupState = 'ERROR' | 'EXPECTED' | 'FAILURE' | 'PENDING' | 'SUCCESS';

/**
 * Describes a pull request with every field GitHub derives for it, computed against the remote at
 * the moment of the read.
 */
export interface PullView {
  readonly baseSha: null | string;
  readonly closingIssues: readonly FakeIssue[];
  readonly commits: readonly RemoteCommit[];
  readonly headSha: string;
  readonly issue: FakeIssue;
  readonly mergeable: MergeableState;
  readonly mergeStateStatus: MergeStateStatus;
  readonly reviewDecision: ReviewDecision;
  readonly rollup: { readonly contexts: readonly FakeStatus[]; readonly state: null | RollupState };
  readonly state: 'CLOSED' | 'MERGED' | 'OPEN';
}

const now = (): string => new Date().toISOString();

const ClosingPattern = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s*:?\s+#(\d+)/gi;

const StatusRank: Readonly<Record<StatusState, number>> = { error: 3, failure: 2, pending: 1, success: 0 };

/**
 * Returns the latest status of each context on a commit, as GitHub's combined status does.
 */
export const latestStatusesOf = (state: FakeState, sha: string): readonly FakeStatus[] => {
  const latest = new Map<string, FakeStatus>();
  for (const status of state.statuses) {
    if (status.sha === sha) {
      latest.set(status.context, status);
    }
  }
  return [...latest.values()];
};

export const combinedStateOf = (statuses: readonly FakeStatus[]): StatusState => {
  if (statuses.length === 0) {
    return 'pending';
  }
  const worst = statuses.reduce((left, right) => (StatusRank[right.state] > StatusRank[left.state] ? right : left));
  return worst.state === 'error' ? 'failure' : worst.state;
};

/**
 * The fake GitHub's behavior over its store and its remote: every read the `gh` stand-in serves and
 * every change it makes go through here, so REST, GraphQL and the `gh` subcommands agree.
 */
export class FakeGitHub {
  readonly #remote: BareRemote;
  readonly #store: FakeStore;

  private constructor(store: FakeStore, remote: BareRemote) {
    this.#store = store;
    this.#remote = remote;
  }

  public static of(store: FakeStore, remote: BareRemote): FakeGitHub {
    return new FakeGitHub(store, remote);
  }

  public get remote(): BareRemote {
    return this.#remote;
  }

  public get store(): FakeStore {
    return this.#store;
  }

  // ---- reads -------------------------------------------------------------------------------

  /**
   * Reads the state with each open pull request's head brought up to the remote's branch.
   */
  public read(): FakeState {
    const state = this.#store.read();
    const refs = new Map(this.#remote.refs('').map(({ ref, sha }) => [ref, sha]));
    let moved = false;
    for (const issue of state.issues) {
      if (issue.pull === undefined) continue;
      if (issue.state === 'open') {
        const sha = refs.get(`refs/heads/${issue.pull.head}`);
        if (sha !== undefined && sha !== issue.pull.headSha) {
          issue.pull.headSha = sha;
          moved = true;
        }
      }
      if (refs.get(`refs/pull/${issue.number}/head`) !== issue.pull.headSha) {
        this.#remote.updateRef(`pull/${issue.number}/head`, issue.pull.headSha);
      }
    }
    if (moved) {
      this.#store.mutate(current => {
        for (const issue of current.issues) {
          const fresh = state.issues.find(({ number }) => number === issue.number);
          if (issue.pull !== undefined && fresh?.pull !== undefined) {
            issue.pull.headSha = fresh.pull.headSha;
          }
        }
      });
    }
    return state;
  }

  public user(state: FakeState, login: string): FakeUser {
    return (
      state.users.find(user => user.login.toLowerCase() === login.toLowerCase()) ?? {
        id: 0,
        login,
        name: login,
        type: 'User',
      }
    );
  }

  public issue(state: FakeState, number: number): FakeIssue {
    const issue = state.issues.find(item => item.number === number);
    if (issue === undefined) {
      throw new FakeGitHubError(404, `Could not resolve to an issue or pull request with the number of ${number}.`);
    }
    return issue;
  }

  public pull(state: FakeState, number: number): FakeIssue & { readonly pull: NonNullable<FakeIssue['pull']> } {
    const issue = this.issue(state, number);
    if (issue.pull === undefined) {
      throw new FakeGitHubError(404, `Could not resolve to a PullRequest with the number of ${number}.`);
    }
    return issue as FakeIssue & { readonly pull: NonNullable<FakeIssue['pull']> };
  }

  public pullByBranch(state: FakeState, branch: string): FakeIssue | undefined {
    const matching = state.issues.filter(issue => issue.pull?.head === branch);
    return matching.find(issue => issue.state === 'open') ?? matching.at(-1);
  }

  public threadOf(state: FakeState, comment: FakeReviewComment): FakeThread {
    const thread = state.threads.find(({ id }) => id === comment.threadId);
    if (thread === undefined) {
      throw new FakeGitHubError(500, `review comment ${comment.id} has no thread`);
    }
    return thread;
  }

  /**
   * Returns the latest review of each reviewer that counts toward a decision, as GitHub's
   * `latestReviews` and `reviewDecision` read them: a comment-only review never replaces an
   * approval or a request for changes.
   */
  public latestReviewsOf(state: FakeState, number: number): readonly FakeReview[] {
    const latest = new Map<string, FakeReview>();
    for (const review of state.reviews) {
      if (review.pullNumber !== number || review.state === 'PENDING') {
        continue;
      }
      const previous = latest.get(review.author);
      if (previous === undefined || review.state !== 'COMMENTED' || previous.state === 'COMMENTED') {
        latest.set(review.author, review);
      }
    }
    return [...latest.values()];
  }

  public view(state: FakeState, issue: FakeIssue): PullView {
    const pull = issue.pull;
    if (pull === undefined) {
      throw new FakeGitHubError(404, `#${issue.number} is not a pull request`);
    }
    const open = issue.state === 'open';
    const baseSha = this.#remote.branchSha(pull.base);
    const headSha = (open ? this.#remote.branchSha(pull.head) : null) ?? pull.headSha;
    const merged = pull.merged;
    const mergeableRaw = !open || baseSha === null ? null : this.#remote.mergeable(baseSha, headSha);
    const mergeable: MergeableState = merged ? 'UNKNOWN' : mergeableRaw === null ? 'UNKNOWN' : mergeableRaw ? 'MERGEABLE' : 'CONFLICTING';
    const contexts = latestStatusesOf(state, headSha);
    const rollupState: null | RollupState =
      contexts.length === 0 ? null : (combinedStateOf(contexts).toUpperCase() as RollupState);
    const decision = this.#reviewDecisionOf(state, issue.number);
    const required = state.settings.requiredChecks;
    const requiredMet = required.every(context => contexts.find(status => status.context === context)?.state === 'success');
    const anyFailing = contexts.some(({ state: status }) => status === 'failure' || status === 'error');
    const behind = baseSha !== null && !this.#remote.isAncestor(baseSha, headSha);
    const reviewBlocks =
      decision === 'CHANGES_REQUESTED' || (state.settings.requiredApprovals > 0 && decision !== 'APPROVED');
    const mergeStateStatus: MergeStateStatus = !open
      ? 'UNKNOWN'
      : pull.draft
        ? 'DRAFT'
        : mergeable === 'CONFLICTING'
          ? 'DIRTY'
          : mergeable === 'UNKNOWN'
            ? 'UNKNOWN'
            : pull.base === state.repository.defaultBranch && (!requiredMet || reviewBlocks)
              ? 'BLOCKED'
              : anyFailing
                ? 'UNSTABLE'
                : behind && pull.base === state.repository.defaultBranch && required.length > 0 && false
                  ? 'BEHIND'
                  : 'CLEAN';
    return {
      baseSha,
      closingIssues: this.closingIssuesOf(state, issue),
      commits: baseSha === null ? [] : this.#remote.commitsBetween(merged ? `${pull.mergeCommitSha ?? headSha}^1` : baseSha, headSha),
      headSha,
      issue,
      mergeable,
      mergeStateStatus,
      reviewDecision: decision,
      rollup: { contexts, state: rollupState },
      state: merged ? 'MERGED' : open ? 'OPEN' : 'CLOSED',
    };
  }

  public closingIssuesOf(state: FakeState, issue: FakeIssue): readonly FakeIssue[] {
    const numbers = new Set([...issue.body.matchAll(ClosingPattern)].map(match => Number(match[1])));
    return state.issues.filter(item => numbers.has(item.number) && item.pull === undefined);
  }

  // ---- issues, labels, milestones, comments -----------------------------------------------------

  public createIssue(
    actor: string,
    input: { readonly assignees?: readonly string[]; readonly body?: string; readonly labels?: readonly string[]; readonly milestone?: null | number; readonly title: string },
  ): FakeIssue {
    return this.#store.mutate(state => {
      if (input.title.trim() === '') {
        throw new FakeGitHubError(422, 'Validation Failed: title is missing');
      }
      const created = now();
      const issue: FakeIssue = {
        assignees: [...(input.assignees ?? [])],
        author: actor,
        body: input.body ?? '',
        closedAt: null,
        createdAt: created,
        id: nextIdOf(state),
        labels: this.#ensureLabels(state, input.labels ?? []),
        milestone: input.milestone ?? null,
        number: state.nextNumber++,
        state: 'open',
        stateReason: null,
        title: input.title,
        updatedAt: created,
      };
      state.issues.push(issue);
      recordEvent(state, actor, 'issue.opened', { number: issue.number, title: issue.title });
      return issue;
    });
  }

  public updateIssue(
    actor: string,
    number: number,
    patch: {
      readonly assignees?: readonly string[];
      readonly base?: string;
      readonly body?: string;
      readonly labels?: readonly string[];
      readonly milestone?: null | number;
      readonly state?: 'closed' | 'open';
      readonly stateReason?: null | string;
      readonly title?: string;
    },
  ): FakeIssue {
    return this.#store.mutate(state => {
      const issue = this.issue(state, number);
      if (patch.title !== undefined) issue.title = patch.title;
      if (patch.body !== undefined) issue.body = patch.body;
      if (patch.labels !== undefined) issue.labels = this.#ensureLabels(state, patch.labels);
      if (patch.assignees !== undefined) issue.assignees = [...patch.assignees];
      if (patch.milestone !== undefined) issue.milestone = patch.milestone;
      if (patch.base !== undefined && issue.pull !== undefined) {
        if (this.#remote.branchSha(patch.base) === null) {
          throw new FakeGitHubError(422, `Validation Failed: base ${patch.base} does not exist`);
        }
        issue.pull.base = patch.base;
        recordEvent(state, actor, 'pull_request.base_changed', { base: patch.base, number });
      }
      if (patch.state !== undefined && patch.state !== issue.state) {
        if (issue.pull?.merged === true) {
          throw new FakeGitHubError(422, 'Validation Failed: a merged pull request cannot be reopened or closed');
        }
        if (patch.state === 'open' && issue.pull !== undefined && this.#remote.branchSha(issue.pull.head) === null) {
          throw new FakeGitHubError(422, 'Validation Failed: the head branch no longer exists');
        }
        issue.state = patch.state;
        issue.closedAt = patch.state === 'closed' ? now() : null;
        issue.stateReason = patch.state === 'closed' ? (patch.stateReason ?? 'completed') : 'reopened';
        recordEvent(state, actor, `${issue.pull === undefined ? 'issue' : 'pull_request'}.${patch.state === 'closed' ? 'closed' : 'reopened'}`, { number });
      } else {
        recordEvent(state, actor, `${issue.pull === undefined ? 'issue' : 'pull_request'}.edited`, { number });
      }
      issue.updatedAt = now();
      return issue;
    });
  }

  public addLabels(actor: string, number: number, labels: readonly string[]): FakeIssue {
    return this.#store.mutate(state => {
      const issue = this.issue(state, number);
      issue.labels = [...new Set([...issue.labels, ...this.#ensureLabels(state, labels)])];
      issue.updatedAt = now();
      recordEvent(state, actor, 'issue.labeled', { labels, number });
      return issue;
    });
  }

  public removeLabel(actor: string, number: number, label: string): FakeIssue {
    return this.#store.mutate(state => {
      const issue = this.issue(state, number);
      issue.labels = issue.labels.filter(name => name.toLowerCase() !== label.toLowerCase());
      issue.updatedAt = now();
      recordEvent(state, actor, 'issue.unlabeled', { label, number });
      return issue;
    });
  }

  public createLabel(actor: string, input: { readonly color?: string; readonly description?: string; readonly name: string }) {
    return this.#store.mutate(state => {
      if (state.labels.some(({ name }) => name.toLowerCase() === input.name.toLowerCase())) {
        throw new FakeGitHubError(422, 'Validation Failed: already_exists');
      }
      const label = { color: input.color ?? 'ededed', description: input.description ?? '', id: nextIdOf(state), name: input.name };
      state.labels.push(label);
      recordEvent(state, actor, 'label.created', { name: input.name });
      return label;
    });
  }

  public createMilestone(actor: string, input: { readonly description?: string; readonly title: string }) {
    return this.#store.mutate(state => {
      if (state.milestones.some(({ title }) => title === input.title)) {
        throw new FakeGitHubError(422, 'Validation Failed: already_exists');
      }
      const milestone = {
        description: input.description ?? '',
        id: nextIdOf(state),
        number: (state.milestones.at(-1)?.number ?? 0) + 1,
        state: 'open' as const,
        title: input.title,
      };
      state.milestones.push(milestone);
      recordEvent(state, actor, 'milestone.created', { title: input.title });
      return milestone;
    });
  }

  public createComment(actor: string, number: number, body: string): FakeComment {
    return this.#store.mutate(state => {
      this.issue(state, number);
      const created = now();
      const comment: FakeComment = { author: actor, body, createdAt: created, id: nextIdOf(state), issueNumber: number, minimized: false, updatedAt: created };
      state.comments.push(comment);
      recordEvent(state, actor, 'issue_comment.created', { id: comment.id, number });
      return comment;
    });
  }

  public updateComment(actor: string, id: number, body: string): FakeComment {
    return this.#store.mutate(state => {
      const comment = state.comments.find(item => item.id === id);
      if (comment === undefined) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      comment.body = body;
      comment.updatedAt = now();
      recordEvent(state, actor, 'issue_comment.edited', { id });
      return comment;
    });
  }

  public deleteComment(actor: string, id: number): void {
    this.#store.mutate(state => {
      const before = state.comments.length;
      state.comments = state.comments.filter(item => item.id !== id);
      if (state.comments.length === before) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      recordEvent(state, actor, 'issue_comment.deleted', { id });
    });
  }

  public minimizeComment(actor: string, id: number): void {
    this.#store.mutate(state => {
      const comment = state.comments.find(item => item.id === id);
      if (comment !== undefined) {
        comment.minimized = true;
      }
      recordEvent(state, actor, 'comment.minimized', { id });
    });
  }

  // ---- pull requests ------------------------------------------------------------------------------

  public createPullRequest(
    actor: string,
    input: { readonly base?: string; readonly body?: string; readonly draft?: boolean; readonly head: string; readonly title: string },
  ): FakeIssue {
    return this.#store.mutate(state => {
      const base = input.base ?? state.repository.defaultBranch;
      const head = input.head.includes(':') ? (input.head.split(':').at(1) ?? input.head) : input.head;
      const headSha = this.#remote.branchSha(head);
      const baseSha = this.#remote.branchSha(base);
      if (headSha === null) {
        throw new FakeGitHubError(422, `Validation Failed: head ${head} does not exist (Field "head" is invalid)`);
      }
      if (baseSha === null) {
        throw new FakeGitHubError(422, `Validation Failed: base ${base} does not exist (Field "base" is invalid)`);
      }
      if (this.#remote.count(`${baseSha}..${headSha}`) === 0) {
        throw new FakeGitHubError(422, `Validation Failed: No commits between ${base} and ${head}`);
      }
      if (state.issues.some(issue => issue.state === 'open' && issue.pull?.head === head && issue.pull.base === base)) {
        throw new FakeGitHubError(422, `Validation Failed: A pull request already exists for ${state.repository.owner}:${head}.`);
      }
      const created = now();
      const issue: FakeIssue = {
        assignees: [],
        author: actor,
        body: input.body ?? '',
        closedAt: null,
        createdAt: created,
        id: nextIdOf(state),
        labels: [],
        milestone: null,
        number: state.nextNumber++,
        pull: {
          base,
          draft: input.draft === true,
          head,
          headSha,
          mergeCommitSha: null,
          merged: false,
          mergedAt: null,
          mergedBy: null,
          requestedReviewers: [],
        },
        state: 'open',
        stateReason: null,
        title: input.title,
        updatedAt: created,
      };
      state.issues.push(issue);
      this.#remote.updateRef(`pull/${issue.number}/head`, headSha);
      recordEvent(state, actor, 'pull_request.opened', { base, draft: input.draft === true, head, number: issue.number, title: input.title });
      return issue;
    });
  }

  public setDraft(actor: string, number: number, draft: boolean): FakeIssue {
    return this.#store.mutate(state => {
      const issue = this.pull(state, number);
      if (issue.state !== 'open') {
        throw new FakeGitHubError(422, `Pull request #${number} is closed`);
      }
      issue.pull.draft = draft;
      issue.updatedAt = now();
      recordEvent(state, actor, draft ? 'pull_request.converted_to_draft' : 'pull_request.ready_for_review', { number });
      return issue;
    });
  }

  public requestReviewers(actor: string, number: number, reviewers: readonly string[], remove = false): FakeIssue {
    return this.#store.mutate(state => {
      const issue = this.pull(state, number);
      for (const login of reviewers) {
        if (login === issue.author && !remove) {
          throw new FakeGitHubError(422, 'Review cannot be requested from pull request author.');
        }
        if (!remove && !state.collaborators.includes(login)) {
          throw new FakeGitHubError(422, `Reviews may only be requested from collaborators. ${login} is not a collaborator.`);
        }
      }
      issue.pull.requestedReviewers = remove
        ? issue.pull.requestedReviewers.filter(login => !reviewers.includes(login))
        : [...new Set([...issue.pull.requestedReviewers, ...reviewers])];
      recordEvent(state, actor, remove ? 'pull_request.review_request_removed' : 'pull_request.review_requested', { number, reviewers });
      return issue;
    });
  }

  public merge(
    actor: string,
    number: number,
    options: { readonly body?: string; readonly deleteBranch?: boolean; readonly method?: 'merge' | 'rebase' | 'squash'; readonly sha?: string; readonly title?: string },
  ): { readonly sha: string } {
    const state = this.read();
    const issue = this.pull(state, number);
    if (issue.pull.merged) {
      throw new FakeGitHubError(405, 'Pull Request is not mergeable: already merged');
    }
    if (issue.state !== 'open') {
      throw new FakeGitHubError(405, 'Pull Request is not mergeable: closed');
    }
    if (issue.pull.draft) {
      throw new FakeGitHubError(405, 'Pull Request is still a draft');
    }
    const view = this.view(state, issue);
    if (options.sha !== undefined && options.sha !== view.headSha) {
      throw new FakeGitHubError(409, 'Head branch was modified. Review and try the merge again.');
    }
    if (view.mergeable === 'CONFLICTING') {
      throw new FakeGitHubError(405, 'Pull Request is not mergeable');
    }
    const method = options.method ?? 'merge';
    const user = this.user(state, actor);
    const title = options.title ?? (method === 'squash' ? `${issue.title} (#${number})` : `Merge pull request #${number} from ${state.repository.owner}/${issue.pull.head}`);
    const body = options.body ?? (method === 'squash' ? view.commits.map(({ message }) => `* ${message.split('\n')[0] ?? ''}`).join('\n') : issue.title);
    const merged = this.#remote.merge({
      author: { email: `${user.id}+${user.login}@users.noreply.github.com`, name: user.login },
      base: issue.pull.base,
      head: view.headSha,
      message: body === '' ? title : `${title}\n\n${body}`,
      method,
    });
    if ('error' in merged) {
      throw new FakeGitHubError(405, merged.error);
    }
    this.#store.mutate(current => {
      const target = this.pull(current, number);
      const at = now();
      target.pull.merged = true;
      target.pull.mergedAt = at;
      target.pull.mergedBy = actor;
      target.pull.mergeCommitSha = merged.sha;
      target.pull.headSha = view.headSha;
      target.state = 'closed';
      target.closedAt = at;
      target.updatedAt = at;
      recordEvent(current, actor, 'pull_request.merged', { method, number, sha: merged.sha });
      if (target.pull.base === current.repository.defaultBranch) {
        for (const closing of this.closingIssuesOf(current, target)) {
          if (closing.state === 'open') {
            closing.state = 'closed';
            closing.stateReason = 'completed';
            closing.closedAt = at;
            recordEvent(current, actor, 'issue.closed', { by: number, number: closing.number });
          }
        }
      }
    });
    if (options.deleteBranch === true) {
      this.deleteBranch(actor, issue.pull.head);
    }
    return merged;
  }

  /**
   * Deletes a branch as GitHub does: every open pull request based on it is retargeted to its own
   * base's base where GitHub would, and every open pull request whose head it was is closed.
   */
  public deleteBranch(actor: string, branch: string): void {
    const state = this.#store.read();
    const mergedHere = state.issues.find(issue => issue.pull?.head === branch && issue.pull.merged);
    this.#remote.deleteRef(`heads/${branch}`);
    this.#store.mutate(current => {
      recordEvent(current, actor, 'branch.deleted', { branch });
      for (const issue of current.issues) {
        if (issue.pull === undefined || issue.state !== 'open') continue;
        if (issue.pull.base === branch && mergedHere?.pull !== undefined) {
          issue.pull.base = mergedHere.pull.base;
          recordEvent(current, 'github', 'pull_request.base_changed', { base: issue.pull.base, number: issue.number });
        } else if (issue.pull.head === branch || issue.pull.base === branch) {
          issue.state = 'closed';
          issue.closedAt = now();
          recordEvent(current, 'github', 'pull_request.closed', { number: issue.number, reason: `branch ${branch} deleted` });
        }
      }
    });
  }

  // ---- reviews and review comments ---------------------------------------------------------------------

  public createReview(
    actor: string,
    number: number,
    input: {
      readonly body?: string;
      readonly comments?: readonly { readonly body: string; readonly line?: number; readonly path: string; readonly side?: string; readonly start_line?: number }[];
      readonly commitId?: string;
      readonly event?: string;
    },
  ): FakeReview {
    return this.#store.mutate(state => {
      const issue = this.pull(state, number);
      const event = (input.event ?? '').toUpperCase();
      const reviewState: ReviewState =
        event === '' || event === 'PENDING' ? 'PENDING' : event === 'APPROVE' ? 'APPROVED' : event === 'REQUEST_CHANGES' ? 'CHANGES_REQUESTED' : 'COMMENTED';
      if (reviewState !== 'PENDING' && reviewState !== 'COMMENTED' && actor === issue.author) {
        throw new FakeGitHubError(
          422,
          `Unprocessable Entity: Can not ${reviewState === 'APPROVED' ? 'approve' : 'request changes on'} your own pull request`,
        );
      }
      if ((reviewState === 'CHANGES_REQUESTED' || (reviewState === 'COMMENTED' && (input.comments ?? []).length === 0)) && (input.body ?? '') === '') {
        throw new FakeGitHubError(422, 'Unprocessable Entity: body is required for this review event');
      }
      if (reviewState === 'PENDING' && state.reviews.some(review => review.pullNumber === number && review.author === actor && review.state === 'PENDING')) {
        throw new FakeGitHubError(422, 'Unprocessable Entity: User can only have one pending review per pull request');
      }
      const commitId = input.commitId ?? this.#remote.branchSha(issue.pull.head) ?? issue.pull.headSha;
      const review: FakeReview = {
        author: actor,
        body: input.body ?? '',
        commitId,
        id: nextIdOf(state),
        pullNumber: number,
        state: reviewState,
        submittedAt: reviewState === 'PENDING' ? null : now(),
      };
      state.reviews.push(review);
      for (const comment of input.comments ?? []) {
        this.#addReviewComment(state, actor, {
          body: comment.body,
          commitId,
          inReplyTo: null,
          line: comment.line ?? null,
          path: comment.path,
          pullNumber: number,
          reviewId: review.id,
          side: comment.side === 'LEFT' ? 'LEFT' : 'RIGHT',
        });
      }
      issue.pull.requestedReviewers = issue.pull.requestedReviewers.filter(login => login !== actor || reviewState === 'PENDING');
      recordEvent(state, actor, reviewState === 'PENDING' ? 'pull_request_review.pending' : 'pull_request_review.submitted', {
        comments: (input.comments ?? []).length,
        id: review.id,
        number,
        state: reviewState,
      });
      return review;
    });
  }

  public submitReview(actor: string, number: number, reviewId: number, event: string, body?: string): FakeReview {
    return this.#store.mutate(state => {
      const review = state.reviews.find(item => item.id === reviewId && item.pullNumber === number);
      if (review === undefined) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      if (review.state !== 'PENDING') {
        throw new FakeGitHubError(422, 'Unprocessable Entity: the review is not pending');
      }
      const issue = this.pull(state, number);
      const upper = event.toUpperCase();
      review.state = upper === 'APPROVE' ? 'APPROVED' : upper === 'REQUEST_CHANGES' ? 'CHANGES_REQUESTED' : 'COMMENTED';
      if (review.state !== 'COMMENTED' && actor === issue.author) {
        throw new FakeGitHubError(422, 'Unprocessable Entity: Can not approve or request changes on your own pull request');
      }
      if (body !== undefined) review.body = body;
      review.submittedAt = now();
      recordEvent(state, actor, 'pull_request_review.submitted', { id: reviewId, number, state: review.state });
      return review;
    });
  }

  public deletePendingReview(actor: string, number: number, reviewId: number): FakeReview {
    return this.#store.mutate(state => {
      const review = state.reviews.find(item => item.id === reviewId && item.pullNumber === number);
      if (review?.state !== 'PENDING') {
        throw new FakeGitHubError(422, 'Unprocessable Entity: only a pending review can be deleted');
      }
      state.reviews = state.reviews.filter(item => item.id !== reviewId);
      const dropped = new Set(state.reviewComments.filter(comment => comment.reviewId === reviewId).map(({ id }) => id));
      state.reviewComments = state.reviewComments.filter(comment => !dropped.has(comment.id));
      state.threads = state.threads.filter(thread => !dropped.has(thread.rootCommentId));
      recordEvent(state, actor, 'pull_request_review.deleted', { id: reviewId, number });
      return review;
    });
  }

  public dismissReview(actor: string, number: number, reviewId: number, message: string): FakeReview {
    return this.#store.mutate(state => {
      const review = state.reviews.find(item => item.id === reviewId && item.pullNumber === number);
      if (review === undefined) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      review.state = 'DISMISSED';
      recordEvent(state, actor, 'pull_request_review.dismissed', { id: reviewId, message, number });
      return review;
    });
  }

  public updateReview(actor: string, number: number, reviewId: number, body: string): FakeReview {
    return this.#store.mutate(state => {
      const review = state.reviews.find(item => item.id === reviewId && item.pullNumber === number);
      if (review === undefined) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      review.body = body;
      recordEvent(state, actor, 'pull_request_review.edited', { id: reviewId, number });
      return review;
    });
  }

  /**
   * Adds a review comment outside a review: a reply in a thread, or a single comment, which GitHub
   * wraps in a review of its own.
   */
  public createReviewComment(
    actor: string,
    number: number,
    input: { readonly body: string; readonly commitId?: string; readonly inReplyTo?: number; readonly line?: number; readonly path?: string; readonly side?: string },
  ): FakeReviewComment {
    return this.#store.mutate(state => {
      const issue = this.pull(state, number);
      if (input.inReplyTo !== undefined) {
        const parent = state.reviewComments.find(comment => comment.id === input.inReplyTo && comment.pullNumber === number);
        if (parent === undefined) {
          throw new FakeGitHubError(404, 'Not Found');
        }
        const root = state.reviewComments.find(comment => comment.id === this.threadOf(state, parent).rootCommentId) ?? parent;
        const pending = state.reviews.find(review => review.pullNumber === number && review.author === actor && review.state === 'PENDING');
        const review = pending ?? this.#wrapperReview(state, actor, number, root.commitId);
        const comment = this.#addReviewComment(state, actor, {
          body: input.body,
          commitId: root.commitId,
          inReplyTo: root.id,
          line: root.line,
          path: root.path,
          pullNumber: number,
          reviewId: review.id,
          side: root.side,
          threadId: root.threadId,
        });
        recordEvent(state, actor, 'pull_request_review_comment.replied', { id: comment.id, inReplyTo: root.id, number });
        return comment;
      }
      if (input.path === undefined) {
        throw new FakeGitHubError(422, 'Validation Failed: path is missing');
      }
      const commitId = input.commitId ?? this.#remote.branchSha(issue.pull.head) ?? issue.pull.headSha;
      const review = this.#wrapperReview(state, actor, number, commitId);
      const comment = this.#addReviewComment(state, actor, {
        body: input.body,
        commitId,
        inReplyTo: null,
        line: input.line ?? null,
        path: input.path,
        pullNumber: number,
        reviewId: review.id,
        side: input.side === 'LEFT' ? 'LEFT' : 'RIGHT',
      });
      recordEvent(state, actor, 'pull_request_review_comment.created', { id: comment.id, number });
      return comment;
    });
  }

  /**
   * Adds a comment to the actor's pending review, starting one where none is pending, as GraphQL's
   * `addPullRequestReviewThread` does.
   */
  public addPendingComment(
    actor: string,
    number: number,
    input: { readonly body: string; readonly line?: number; readonly path: string; readonly side?: string },
  ): FakeReviewComment {
    return this.#store.mutate(state => {
      const issue = this.pull(state, number);
      const commitId = this.#remote.branchSha(issue.pull.head) ?? issue.pull.headSha;
      let review = state.reviews.find(item => item.pullNumber === number && item.author === actor && item.state === 'PENDING');
      if (review === undefined) {
        review = { author: actor, body: '', commitId, id: nextIdOf(state), pullNumber: number, state: 'PENDING', submittedAt: null };
        state.reviews.push(review);
      }
      return this.#addReviewComment(state, actor, {
        body: input.body,
        commitId,
        inReplyTo: null,
        line: input.line ?? null,
        path: input.path,
        pullNumber: number,
        reviewId: review.id,
        side: input.side === 'LEFT' ? 'LEFT' : 'RIGHT',
      });
    });
  }

  public updateReviewComment(actor: string, id: number, body: string): FakeReviewComment {
    return this.#store.mutate(state => {
      const comment = state.reviewComments.find(item => item.id === id);
      if (comment === undefined) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      comment.body = body;
      comment.updatedAt = now();
      recordEvent(state, actor, 'pull_request_review_comment.edited', { id });
      return comment;
    });
  }

  public deleteReviewComment(actor: string, id: number): void {
    this.#store.mutate(state => {
      const comment = state.reviewComments.find(item => item.id === id);
      if (comment === undefined) {
        throw new FakeGitHubError(404, 'Not Found');
      }
      state.reviewComments = state.reviewComments.filter(item => item.id !== id);
      if (comment.inReplyTo === null) {
        const replies = state.reviewComments.filter(item => item.threadId === comment.threadId);
        if (replies.length === 0) {
          state.threads = state.threads.filter(thread => thread.id !== comment.threadId);
        }
      }
      recordEvent(state, actor, 'pull_request_review_comment.deleted', { id });
    });
  }

  public setThreadResolved(actor: string, threadId: number, resolved: boolean): FakeThread {
    return this.#store.mutate(state => {
      const thread = state.threads.find(({ id }) => id === threadId);
      if (thread === undefined) {
        throw new FakeGitHubError(404, `Could not resolve to a PullRequestReviewThread with the id ${threadId}.`);
      }
      thread.resolved = resolved;
      thread.resolvedBy = resolved ? actor : null;
      recordEvent(state, actor, resolved ? 'review_thread.resolved' : 'review_thread.unresolved', { number: thread.pullNumber, thread: threadId });
      return thread;
    });
  }

  // ---- statuses ----------------------------------------------------------------------------------------

  public createStatus(
    actor: string,
    sha: string,
    input: { readonly context?: string; readonly description?: string; readonly state: string; readonly targetUrl?: null | string },
  ): FakeStatus {
    const resolved = this.#remote.resolve(sha);
    if (resolved === null) {
      throw new FakeGitHubError(422, `No commit found for SHA: ${sha}`);
    }
    if (!['error', 'failure', 'pending', 'success'].includes(input.state)) {
      throw new FakeGitHubError(422, `Validation Failed: state ${input.state} is invalid`);
    }
    return this.#store.mutate(state => {
      const status: FakeStatus = {
        context: input.context ?? 'default',
        createdAt: now(),
        creator: actor,
        description: input.description ?? '',
        id: nextIdOf(state),
        sha: resolved,
        state: input.state as StatusState,
        targetUrl: input.targetUrl ?? null,
      };
      state.statuses.push(status);
      recordEvent(state, actor, 'status', { context: status.context, sha: resolved, state: status.state });
      return status;
    });
  }

  // ---- private ----------------------------------------------------------------------------------------

  #addReviewComment(
    state: FakeState,
    actor: string,
    input: Omit<FakeReviewComment, 'author' | 'createdAt' | 'id' | 'threadId' | 'updatedAt'> & { readonly threadId?: number },
  ): FakeReviewComment {
    const created = now();
    const id = nextIdOf(state);
    let threadId = input.threadId;
    if (threadId === undefined) {
      threadId = nextIdOf(state);
      state.threads.push({ id: threadId, pullNumber: input.pullNumber, resolved: false, resolvedBy: null, rootCommentId: id });
    }
    const comment: FakeReviewComment = { ...input, author: actor, createdAt: created, id, threadId, updatedAt: created };
    state.reviewComments.push(comment);
    return comment;
  }

  #ensureLabels(state: FakeState, names: readonly string[]): string[] {
    for (const name of names) {
      if (!state.labels.some(label => label.name.toLowerCase() === name.toLowerCase())) {
        state.labels.push({ color: 'ededed', description: '', id: nextIdOf(state), name });
      }
    }
    return [...new Set(names)];
  }

  #reviewDecisionOf(state: FakeState, number: number): ReviewDecision {
    const latest = this.latestReviewsOf(state, number);
    if (latest.some(review => review.state === 'CHANGES_REQUESTED')) {
      return 'CHANGES_REQUESTED';
    }
    const approvals = latest.filter(review => review.state === 'APPROVED').length;
    if (state.settings.requiredApprovals > 0) {
      return approvals >= state.settings.requiredApprovals ? 'APPROVED' : 'REVIEW_REQUIRED';
    }
    return approvals > 0 ? 'APPROVED' : null;
  }

  #wrapperReview(state: FakeState, actor: string, number: number, commitId: string): FakeReview {
    const review: FakeReview = { author: actor, body: '', commitId, id: nextIdOf(state), pullNumber: number, state: 'COMMENTED', submittedAt: now() };
    state.reviews.push(review);
    return review;
  }
}
