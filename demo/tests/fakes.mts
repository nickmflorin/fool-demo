import type { Result } from '@tooling/lib/errors';

import type {
  Account,
  CreatedPullRequest,
  NewCommentReviewOptions,
  NewIssueOptions,
  NewLabelOptions,
  NewMilestoneOptions,
  NewPullRequestOptions,
  RepositoryBranch,
  RepositoryComparison,
  RepositoryIssue,
  RepositoryMilestone,
  RepositoryNumberOptions,
  RepositoryPullRequest,
  RepositoryRef,
  RepositoryRefOptions,
  RepositoryRefWriteOptions,
  RepositoryReview,
  RepositoryReviewComment,
  RepositoryWorkflow,
  RepositoryWorkflowRun,
  ReviewReplyOptions,
} from '../clients/repository-content.mts';
import type { CommitPushOptions, PatchCommitOptions } from '../clients/types.mts';
import type { IScenarioGit, IScenarioGitHub } from '../scenario/types.mts';

export const BaseSha = 'base000000000000000000000000000000000000';

export const Presenter: Account = { id: 1, login: 'presenter' };

export const Peer: Account = { id: 2, login: 'nicksfriend-ai' };

interface FakeIssue extends RepositoryIssue {
  readonly author: string;
  readonly body: string;
}

interface FakePullRequest extends RepositoryPullRequest {
  readonly body: string;
}

/**
 * The state of one invented repository, which every client built over it reads and writes.
 */
export class FakeRepository {
  public readonly branches = new Map<string, string>([['main', BaseSha]]);
  public readonly collaborators: string[] = [Presenter.login];
  public readonly commitsAhead: { sha: string; subject: string }[] = [];
  public readonly issues: FakeIssue[] = [];
  public readonly labels: string[] = ['bug'];
  public readonly milestones: RepositoryMilestone[] = [];
  public readonly pullRequests: FakePullRequest[] = [];
  public readonly replies: (ReviewReplyOptions & { readonly author: string })[] = [];
  public readonly reviewComments: RepositoryReviewComment[] = [];
  public readonly reviews: (NewCommentReviewOptions & { readonly author: string })[] = [];
  public readonly submittedReviews: RepositoryReview[] = [];
  public readonly tags = new Map<string, string>();
  public tokenScopes: null | readonly string[] = ['repo'];
  public readonly workflowRuns: RepositoryWorkflowRun[] = [];
  public readonly workflows: RepositoryWorkflow[] = [];

  public get nextNumber(): number {
    return this.issues.length + 1;
  }

  public addIssue(issue: Omit<FakeIssue, 'number'>): number {
    const number = this.nextNumber;
    this.issues.push({ ...issue, number });
    return number;
  }

  public clientFor(account: Account): IScenarioGitHub {
    return new FakeGitHub(this, account);
  }

  public close(number: number): void {
    for (const [index, issue] of this.issues.entries()) {
      this.issues[index] = issue.number === number ? { ...issue, state: 'closed' } : issue;
    }
    for (const [index, pullRequest] of this.pullRequests.entries()) {
      this.pullRequests[index] =
        pullRequest.number === number ? { ...pullRequest, state: 'closed' } : pullRequest;
    }
  }
}

class FakeGitHub implements IScenarioGitHub {
  readonly #account: Account;
  readonly #repository: FakeRepository;

  public constructor(repository: FakeRepository, account: Account) {
    this.#repository = repository;
    this.#account = account;
  }

  public closeIssue({ number }: RepositoryNumberOptions): Result<null, Error> {
    this.#repository.close(number);
    return { data: null };
  }

  public createCommentReview(options: NewCommentReviewOptions): Result<number, Error> {
    this.#repository.reviews.push({ ...options, author: this.#account.login });
    return { data: this.#repository.reviews.length };
  }

  public createIssue({ body, labels, title }: NewIssueOptions): Result<number, Error> {
    return {
      data: this.#repository.addIssue({
        author: this.#account.login,
        body,
        isPullRequest: false,
        labels: [...labels],
        state: 'open',
        title,
      }),
    };
  }

  public createLabel({ name }: NewLabelOptions): Result<null, Error> {
    this.#repository.labels.push(name);
    return { data: null };
  }

  public createMilestone({ title }: NewMilestoneOptions): Result<RepositoryMilestone, Error> {
    const milestone = { number: this.#repository.milestones.length + 1, title };
    this.#repository.milestones.push(milestone);
    return { data: milestone };
  }

  public createPullRequest({
    base,
    body,
    head,
    title,
  }: NewPullRequestOptions): Result<CreatedPullRequest, Error> {
    const headSha = this.#repository.branches.get(head);
    if (headSha === undefined) {
      return { error: new Error(`no branch ${head}`) };
    }
    const number = this.#repository.addIssue({
      author: this.#account.login,
      body,
      isPullRequest: true,
      labels: [],
      state: 'open',
      title,
    });
    this.#repository.pullRequests.push({
      author: this.#account.login,
      baseBranch: base,
      body,
      headBranch: head,
      headSha,
      isMerged: false,
      labels: [],
      number,
      state: 'open',
      title,
    });
    return { data: { headSha, number } };
  }

  public createRef({ ref, sha }: RepositoryRefWriteOptions): Result<null, Error> {
    return this.forceRef({ owner: '', ref, repo: '', sha });
  }

  public createReviewReply(options: ReviewReplyOptions): Result<null, Error> {
    this.#repository.replies.push({ ...options, author: this.#account.login });
    return { data: null };
  }

  public deleteRef({ ref }: RepositoryRefOptions): Result<null, Error> {
    this.#repository.branches.delete(ref.replace('heads/', ''));
    return { data: null };
  }

  public forceRef({ ref, sha }: RepositoryRefWriteOptions): Result<null, Error> {
    if (ref.startsWith('tags/')) {
      this.#repository.tags.set(ref.replace('tags/', ''), sha);
    } else {
      this.#repository.branches.set(ref.replace('heads/', ''), sha);
    }
    return { data: null };
  }

  public readAccount(login: string): Result<Account, Error> {
    return { data: login === Peer.login ? Peer : Presenter };
  }

  public readBranches(): Result<readonly RepositoryBranch[], Error> {
    return { data: [...this.#repository.branches].map(([name, sha]) => ({ name, sha })) };
  }

  public readCollaborators(): Result<readonly string[], Error> {
    return { data: this.#repository.collaborators };
  }

  public readComparison(): Result<RepositoryComparison, Error> {
    return {
      data: {
        aheadBy: this.#repository.commitsAhead.length,
        behindBy: 0,
        commits: this.#repository.commitsAhead,
      },
    };
  }

  public readIssuesAndPullRequests(): Result<readonly RepositoryIssue[], Error> {
    return { data: this.#repository.issues };
  }

  public readLabels(): Result<readonly string[], Error> {
    return { data: this.#repository.labels };
  }

  public readMatchingRefs({ ref }: RepositoryRefOptions): Result<readonly RepositoryRef[], Error> {
    const sha = this.#repository.tags.get(ref.replace('tags/', ''));
    return { data: sha === undefined ? [] : [{ ref: `refs/${ref}`, sha }] };
  }

  public readMilestones(): Result<readonly RepositoryMilestone[], Error> {
    return { data: this.#repository.milestones };
  }

  public readPullRequests(): Result<readonly RepositoryPullRequest[], Error> {
    return { data: this.#repository.pullRequests };
  }

  public readReviewComments(): Result<readonly RepositoryReviewComment[], Error> {
    return { data: this.#repository.reviewComments };
  }

  public readReviews(): Result<readonly RepositoryReview[], Error> {
    return { data: this.#repository.submittedReviews };
  }

  public readTokenScopes(): Result<null | readonly string[], Error> {
    return { data: this.#repository.tokenScopes };
  }

  public readViewer(): Result<Account, Error> {
    return { data: this.#account };
  }

  public readWorkflowRuns(): Result<readonly RepositoryWorkflowRun[], Error> {
    return { data: this.#repository.workflowRuns };
  }

  public readWorkflows(): Result<readonly RepositoryWorkflow[], Error> {
    return { data: this.#repository.workflows };
  }
}

/**
 * A git that records the commits and pushes asked of it and moves the invented repository's
 * branches, with no process run.
 */
export class FakeGit implements IScenarioGit {
  public readonly commits: PatchCommitOptions[] = [];
  public readonly pushes: CommitPushOptions[] = [];
  public readonly removedWorktrees: string[] = [];
  public readonly worktrees = new Map<string, string>();
  readonly #repository: FakeRepository;

  public constructor(repository: FakeRepository) {
    this.#repository = repository;
  }

  public commitPatch(options: PatchCommitOptions): Result<string, Error> {
    this.commits.push(options);
    return { data: `commit${this.commits.length}`.padEnd(40, '0') };
  }

  public fetchOriginRefs(): Result<null, Error> {
    return { data: null };
  }

  public getFileTextAt({ path }: { readonly path: string }): string {
    return path.endsWith('index.mts')
      ? [
          'export { stockLevelOf } from "./x.mts";',
          'export type { StockLevel } from "./x.mts";',
        ].join('\n')
      : "const statusOf = () => {\n  if (zero) {\n    return 'out';\n  }\n};\n";
  }

  public getWorktreesByBranch(): Map<string, string> {
    return this.worktrees;
  }

  public pushCommitTo(options: CommitPushOptions): Result<true, Error> {
    this.pushes.push(options);
    this.#repository.branches.set(options.branch, options.commit);
    return { data: true };
  }

  public removeWorktreeForcibly(path: string): Result<true, Error> {
    this.removedWorktrees.push(path);
    return { data: true };
  }
}
