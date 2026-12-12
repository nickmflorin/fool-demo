import { resolve } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type { Author, IssueSpec } from './content.mts';
import type { LockData, LockItem } from './lock.mts';
import type { IScenarioGitHub, PlanLine, ScenarioOptions, StatusLine } from './types.mts';
import type {
  RepositoryBranch,
  RepositoryCoordinates,
  RepositoryPullRequest,
} from '../clients/repository-content.mts';

import { CiStateFile, ciStatePathOf } from '../ci/state.mts';

import {
  BaseTag,
  Issues,
  KeepLabel,
  Labels,
  MainBranch,
  Milestone,
  PeerLogin,
  WriteScopes,
} from './content.mts';
import { ScenarioError } from './errors.mts';
import { clearRunState } from './local-state.mts';
import { issueLockKey, ScenarioLock } from './lock.mts';
import { seededIssuesOf } from './seeded-issues.mts';

const CiWorkflowPath = '.github/workflows/ci.yml';

const ShortShaLength = 7;

interface ResetTargets {
  readonly baseSha: string;
  readonly issues: readonly { readonly number: number; readonly title: string }[];
  readonly mainSha: string;
  readonly plan: PlanLine;
  readonly pullRequests: readonly RepositoryPullRequest[];
}

type ResolvedPeer = { readonly github: IScenarioGitHub } | { readonly skipReason: string };

const failure = (detail: string, cause?: unknown): { readonly error: ScenarioError } => ({
  error: new ScenarioError({ cause, detail }),
});

const lowerFirst = (text: string): string => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

const plural = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : noun.endsWith('ch') ? 'es' : 's'}`;

const OwnerArticle = {
  peer: "the teammate's",
  presenter: 'the',
} as const satisfies Record<Author, string>;

const bodyOf = ({ body, dependsOn }: IssueSpec, dependency: LockItem | undefined): string =>
  dependsOn === undefined || dependency === undefined
    ? body
    : [
        body,
        '## Depends on',
        `Depends on #${dependency.number} (${lowerFirst(dependsOn.title)}), which comes first.`,
      ].join('\n\n');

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

const branchNamesOf = (
  branches: readonly RepositoryBranch[],
  kept: ReadonlySet<string>,
): readonly string[] =>
  branches
    .map(({ name }) => name)
    .filter(name => name !== MainBranch && !kept.has(name))
    .toSorted((left, right) => left.localeCompare(right));

/**
 * Owns the demo's GitHub content in one repository: what it holds now, the issues a seed creates,
 * and the reset that removes them with everything a run made from them.
 */
export class Scenario {
  readonly #lock: ScenarioLock;
  readonly #options: ScenarioOptions;
  readonly #repository: RepositoryCoordinates;

  private constructor(options: ScenarioOptions) {
    this.#options = options;
    this.#repository = options.repository;
    this.#lock = ScenarioLock.at(options.mainCheckoutRoot);
  }

  public static of(options: ScenarioOptions): Scenario {
    return new Scenario(options);
  }

  /**
   * Reports each issue's stable key with the number the last seed filed it under, from the lock
   * file alone.
   */
  public issues(): Result<string, Error> {
    const seeded = this.#lock.isComplete;
    this.#options.report({ issues: seededIssuesOf(this.#lock.read()), kind: 'issues', seeded });
    return { data: seeded ? 'The scenario is seeded.' : 'The scenario is not seeded.' };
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
    const existing = this.#options.github.readIssuesAndPullRequests(this.#repository);
    if (existing.error !== undefined) {
      return existing;
    }
    const peer = this.#resolvePeer();
    if (peer.error !== undefined) {
      return peer;
    }
    const presenter = this.#options.github.readViewer();
    if (presenter.error !== undefined) {
      return presenter;
    }
    const loginOf = { peer: PeerLogin, presenter: presenter.data.login } satisfies Record<
      Author,
      string
    >;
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

    const labelled = this.#ensureLabels();
    if (labelled.error !== undefined) {
      return labelled;
    }
    const milestone = this.#ensureMilestone();
    if (milestone.error !== undefined) {
      return milestone;
    }

    const clientOf = (author: Author): IScenarioGitHub | null => {
      switch (author) {
        case 'peer': {
          return 'skipReason' in peer.data ? null : peer.data.github;
        }
        case 'presenter': {
          return this.#options.github;
        }
      }
    };

    const skipReason = 'skipReason' in peer.data ? peer.data.skipReason : '';

    for (const issue of Issues) {
      const id = issueLockKey(issue.key);
      const label = `Filing ${OwnerArticle[issue.author]} issue: ${issue.title}`;
      const client = clientOf(issue.author);
      if (client === null) {
        this.#options.report({ detail: skipReason, id, kind: 'step', label, state: 'skipped' });
        lock.skipped.push(id);
        this.#lock.write(lock);
        continue;
      }
      const dependency =
        issue.dependsOn === undefined ? undefined : lock.items[issueLockKey(issue.dependsOn.key)];
      const filed = this.#step(
        id,
        label,
        () =>
          client.createIssue({
            ...this.#repository,
            assignees: issue.assignee === null ? [] : [loginOf[issue.assignee]],
            body: bodyOf(issue, dependency),
            labels: issue.labels,
            milestone: milestone.data,
            title: issue.title,
          }),
        number => `#${number}`,
      );
      if (filed.error !== undefined) {
        return filed;
      }
      lock.items[id] = { number: filed.data };
      this.#lock.write(lock);
    }

    const { incomplete: _seeding, ...finished } = lock;
    this.#lock.write(finished);
    const made = `Seeded ${plural(Object.keys(lock.items).length, 'issue')}.`;
    return {
      data:
        lock.skipped.length === 0
          ? made
          : [
              made,
              `Skipped ${plural(lock.skipped.length, 'issue')} of the teammate's: ${skipReason}.`,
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
    return { data: { github: this.#options.peer.github } };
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
