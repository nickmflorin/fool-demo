import type { Result } from '@tooling/lib/errors';

import type {
  Account,
  NewIssueOptions,
  NewLabelOptions,
  NewMilestoneOptions,
  RepositoryBranch,
  RepositoryComparison,
  RepositoryIssue,
  RepositoryMilestone,
  RepositoryNumberOptions,
  RepositoryPullRequest,
  RepositoryRef,
  RepositoryRefOptions,
  RepositoryRefWriteOptions,
  RepositoryWorkflow,
  RepositoryWorkflowRun,
} from '../clients/repository-content.mts';
import type { IScenarioGit, IScenarioGitHub } from '../scenario/types.mts';

export const BaseSha = 'base000000000000000000000000000000000000';

export const Presenter: Account = { id: 1, login: 'presenter' };

export const Peer: Account = { id: 2, login: 'nicksfriend-ai' };

interface FakeIssue extends RepositoryIssue {
  readonly assignees: readonly string[];
  readonly author: string;
  readonly body: string;
}

/**
 * The state of one invented repository, which every client built over it reads and writes.
 */
export class FakeRepository {
  public readonly branches = new Map<string, string>([['main', BaseSha]]);
  public readonly collaborators: string[] = [Presenter.login];
  public readonly commitsAhead: { parents?: string[]; sha: string; subject: string }[] = [];
  public readonly issues: FakeIssue[] = [];
  public readonly labels: string[] = ['bug'];
  public readonly milestones: RepositoryMilestone[] = [];
  public readonly pullRequests: RepositoryPullRequest[] = [];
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

  /**
   * Adds a branch and the pull request opened from it, as an agent leaves them during a run.
   */
  public addPullRequest({
    base = 'main',
    body = '',
    branch,
    isCrossRepository = false,
  }: {
    base?: string;
    body?: string;
    branch: string;
    isCrossRepository?: boolean;
  }): number {
    const headSha = `head-of-${branch}`;
    this.branches.set(branch, headSha);
    const shared = { body, labels: [], state: 'open', title: branch } as const;
    const number = this.addIssue({
      ...shared,
      assignees: [],
      author: Presenter.login,
      isPullRequest: true,
      labels: [],
    });
    this.pullRequests.push({
      ...shared,
      author: Presenter.login,
      baseBranch: base,
      headBranch: branch,
      headSha,
      isCrossRepository,
      isMerged: false,
      labels: [],
      number,
    });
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

  public createIssue({ assignees, body, labels, title }: NewIssueOptions): Result<number, Error> {
    return {
      data: this.#repository.addIssue({
        assignees,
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

  public createRef({ ref, sha }: RepositoryRefWriteOptions): Result<null, Error> {
    return this.forceRef({ owner: '', ref, repo: '', sha });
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
        commits: this.#repository.commitsAhead.map(commit => ({ parents: [], ...commit })),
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
 * A git that records the worktrees asked to be removed, with no process run.
 */
export class FakeGit implements IScenarioGit {
  public readonly removedWorktrees: string[] = [];
  public readonly worktrees = new Map<string, string>();

  public getWorktreesByBranch(): Map<string, string> {
    return this.worktrees;
  }

  public removeWorktreeForcibly(path: string): Result<true, Error> {
    this.removedWorktrees.push(path);
    return { data: true };
  }
}
