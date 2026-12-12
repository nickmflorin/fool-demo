import { resolve } from 'node:path';

import type { Result } from '@tooling/lib/errors';

import type { Author, IssueSpec } from './content.mts';
import type { LockData, LockItem } from './lock.mts';
import type { RepositoryContent } from './run-content.mts';
import type { IScenarioGitHub, PlanLine, ScenarioOptions, StatusLine } from './types.mts';
import type {
  RepositoryBranch,
  RepositoryComparison,
  RepositoryCoordinates,
  RepositoryIssue,
  RepositoryPullRequest,
} from '../clients/repository-content.mts';

import { CiStateFile, ciStatePathOf } from '../ci/state.mts';
import { ActivityLog } from '../recorder/model/index.mts';

import {
  BaseTag,
  Issues,
  Labels,
  MainBranch,
  Milestone,
  PeerLogin,
  WriteScopes,
} from './content.mts';
import { ScenarioError } from './errors.mts';
import { clearRunState } from './local-state.mts';
import { issueLockKey, ScenarioLock } from './lock.mts';
import { RunContent } from './run-content.mts';
import { seededIssuesOf } from './seeded-issues.mts';

const CiWorkflowPath = '.github/workflows/ci.yml';

const ShortShaLength = 7;

interface ResetTargets {
  readonly baseSha: string;
  /**
   * The commits on `main` past the base that no run merged.
   */
  readonly commitsFromElsewhere: PlanLine['discardsCommits'];
  readonly issues: readonly { readonly number: number; readonly title: string }[];
  readonly mainSha: string;
  /**
   * The commits on `main` past the base that a run merged and nobody reverted.
   */
  readonly merges: PlanLine['discardsCommits'];
  readonly plan: PlanLine;
  readonly pullRequests: readonly RepositoryPullRequest[];
}

type ResolvedPeer = { readonly github: IScenarioGitHub } | { readonly skipReason: string };

const failure = (detail: string, fix?: string): { readonly error: ScenarioError } => ({
  error: new ScenarioError({ detail, ...(fix === undefined ? {} : { fix }) }),
});

const Stopped = failure('Stopped before it finished.', 'Run it again when you are ready.');

const shasOf = (commits: PlanLine['discardsCommits']): string =>
  commits.map(({ sha }) => sha.slice(0, ShortShaLength)).join(', ');

const lowerFirst = (text: string): string => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

const plural = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? '' : noun.endsWith('ch') ? 'es' : 's'}`;

const heldByOtherWork = ({
  commitsFromElsewhere,
  merges,
}: Pick<ResetTargets, 'commitsFromElsewhere' | 'merges'>): { readonly error: ScenarioError } =>
  failure(
    [
      `main holds ${plural(commitsFromElsewhere.length, 'commit')}`,
      `that no demo run merged (${shasOf(commitsFromElsewhere)}).`,
    ].join(' '),
    [
      'To keep them,',
      ...(merges.length === 0
        ? []
        : [`first revert what the run merged (${shasOf(merges)}) on main, then`]),
      'run `yarn workspace @larder/demo scenario mark-base`, and run this again.',
    ].join(' '),
  );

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

/**
 * Owns the demo's GitHub content in one repository: what it holds now, the issues a seed creates,
 * and the reset that removes them with everything a run made from them.
 */
export class Scenario {
  /**
   * What this command closed, deleted and filed, which GitHub's lists can lag behind by seconds.
   */
  readonly #changed = {
    closed: new Set<number>(),
    deletedBranches: new Set<string>(),
    filed: new Map<number, RepositoryIssue>(),
  };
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
    const marked = this.#baseSha();
    if (marked.error !== undefined) {
      return marked;
    }
    const content = this.#readContent();
    if (content.error !== undefined) {
      return content;
    }
    const ahead = this.#aheadOfBase(marked.data);
    if (ahead.error !== undefined) {
      return ahead;
    }
    const run = RunContent.of(content.data);
    const merges = run.mergesOf(ahead.data);
    if (merges.length > 0) {
      return failure(
        `main holds work a demo run merged (${shasOf(merges)}), which the base would keep.`,
        // A reset would drop the other work on main along with the run's.
        run.commitsFromElsewhere(ahead.data).length === 0
          ? 'Reset the scenario to drop it.'
          : 'Revert those commits on main, then run this again. A reset would drop other work too.',
      );
    }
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
    const idle = yes ? this.#checkNotRecording() : { data: null };
    if (idle.error !== undefined) {
      return idle;
    }
    const targets = this.#resetTargets();
    if (targets.error !== undefined) {
      return targets;
    }
    this.#options.report(targets.data.plan);
    return yes
      ? this.#carryOut(targets.data)
      : { data: 'Nothing was changed. Run reset --yes to carry out this plan.' };
  }

  /**
   * Resets the scenario and seeds it again, on terms that hold with nobody reading the plan: it
   * changes nothing while a run is recorded, or where moving `main` back would discard a commit no
   * run merged.
   */
  public restart(yes: boolean): Result<string, Error> {
    const idle = this.#checkNotRecording();
    if (idle.error !== undefined) {
      return idle;
    }
    const ready = this.#checkAccounts();
    if (ready.error !== undefined) {
      return ready;
    }
    const targets = this.#resetTargets();
    if (targets.error !== undefined) {
      return targets;
    }
    this.#options.report(targets.data.plan);
    if (targets.data.commitsFromElsewhere.length > 0) {
      return heldByOtherWork(targets.data);
    }
    if (!yes) {
      return { data: 'Nothing was changed. Run restart --yes to carry out this plan and seed.' };
    }
    const reset = this.#carryOut(targets.data);
    if (reset.error !== undefined) {
      return reset;
    }
    const seeded = this.seed();
    return seeded.error === undefined ? { data: `${reset.data} ${seeded.data}` } : seeded;
  }

  public seed(): Result<string, Error> {
    if (this.#lock.exists) {
      return failure(
        this.#lock.isComplete
          ? 'The scenario is already seeded. Reset it before seeding again.'
          : 'An earlier seed or reset did not finish. Reset the scenario, then seed again.',
      );
    }
    const base = this.#baseSha();
    if (base.error !== undefined) {
      return base;
    }
    if (base.data === null) {
      return failure(`The ${BaseTag} tag does not exist. Run mark-base first.`);
    }
    const branches = this.#readBranches();
    if (branches.error !== undefined) {
      return branches;
    }
    const existing = this.#readIssuesAndPullRequests();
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
      this.#changed.filed.set(filed.data, {
        isPullRequest: false,
        labels: [...issue.labels],
        number: filed.data,
        state: 'open',
        title: issue.title,
      });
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
    const issues = this.#readIssuesAndPullRequests();
    if (issues.error !== undefined) {
      return issues;
    }
    const pullRequests = this.#readPullRequests();
    if (pullRequests.error !== undefined) {
      return pullRequests;
    }
    const branches = this.#readBranches();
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

  #aheadOfBase(base: null | string): Result<RepositoryComparison['commits'], Error> {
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

  #carryOut(targets: ResetTargets): Result<string, Error> {
    if (this.#options.isStopped?.() === true) {
      return Stopped;
    }
    const lock = this.#lock.read();
    if (lock !== null) {
      // A reset that stops partway leaves a board that is no longer seeded.
      this.#lock.write({ ...lock, incomplete: true });
    }
    for (const { number, title } of targets.pullRequests) {
      const closed = this.#step(
        `close-pull-request:${number}`,
        `Closing pull request #${number}: ${title}`,
        () => this.#close(number),
      );
      if (closed.error !== undefined) {
        return closed;
      }
    }
    for (const branch of targets.plan.deletesBranches) {
      const deleted = this.#step(`delete-branch:${branch}`, `Deleting the branch: ${branch}`, () =>
        this.#deleteBranch(branch),
      );
      if (deleted.error !== undefined) {
        return deleted;
      }
    }
    for (const { number, title } of targets.issues) {
      const closed = this.#step(`close-issue:${number}`, `Closing issue #${number}: ${title}`, () =>
        this.#close(number),
      );
      if (closed.error !== undefined) {
        return closed;
      }
    }
    const moved = this.#step('move-main', 'Moving main back to the base', () => {
      if (targets.mainSha === targets.baseSha) {
        return { data: 'main is already at the base' };
      }
      const forced = this.#options.github.forceRef({
        ...this.#repository,
        ref: `heads/${MainBranch}`,
        sha: targets.baseSha,
      });
      return forced.error === undefined
        ? { data: `main is at ${targets.baseSha.slice(0, ShortShaLength)}` }
        : forced;
    });
    if (moved.error !== undefined) {
      return moved;
    }
    const cleared = this.#step('local-state', 'Clearing the local run state', () => {
      clearRunState(this.#options.mainCheckoutRoot);
      this.#lock.remove();
      return { data: undefined };
    });
    if (cleared.error !== undefined) {
      return cleared;
    }
    return {
      data: [
        `Reset: closed ${plural(targets.pullRequests.length, 'pull request')}`,
        `and ${plural(targets.issues.length, 'issue')},`,
        `deleted ${plural(targets.plan.deletesBranches.length, 'branch')},`,
        'and main is at the base.',
      ].join(' '),
    };
  }

  /**
   * Checks that both accounts can file their issues, so a restart never empties a board it can only
   * half fill.
   */
  #checkAccounts(): Result<null, Error> {
    const presenter = this.#options.github.readViewer();
    if (presenter.error !== undefined) {
      return failure(
        'GitHub did not answer for the account signed in to gh.',
        'Check the network and `gh auth status`, then run this again.',
      );
    }
    if (presenter.data.login.toLowerCase() === PeerLogin.toLowerCase()) {
      return failure(
        `gh is signed in as the teammate, ${PeerLogin}.`,
        "Switch to the presenter's account with `gh auth switch`, then run this again.",
      );
    }
    const peer = this.#resolvePeer();
    if (peer.error !== undefined) {
      return peer;
    }
    return 'skipReason' in peer.data
      ? failure(
          `The teammate's issues cannot be filed: ${peer.data.skipReason}.`,
          "Put the teammate's token in ~/.config/fool-demo/peer-token, then run this again.",
        )
      : { data: null };
  }

  #checkNotRecording(): Result<null, Error> {
    return ActivityLog.at({ primaryCheckoutRoot: this.#options.mainCheckoutRoot }).isRecording
      ? failure(
          'A run is being recorded.',
          'Stop it with `yarn workspace @larder/demo record stop`, then run this again.',
        )
      : { data: null };
  }

  #close(number: number): Result<undefined, Error> {
    const closed = this.#options.github.closeIssue({ ...this.#repository, number });
    if (closed.error !== undefined) {
      return closed;
    }
    this.#changed.closed.add(number);
    return { data: undefined };
  }

  /**
   * Deletes a branch and its local worktree, the worktree first: a reset stopped between the two
   * still finds the branch when it runs again.
   */
  #deleteBranch(branch: string): Result<undefined, Error> {
    const path = this.#options.git.getWorktreesByBranch().get(branch);
    const own = [this.#options.checkoutRoot, this.#options.mainCheckoutRoot];
    if (path !== undefined && !own.some(root => resolve(root) === resolve(path))) {
      const removed = this.#options.git.removeWorktreeForcibly(path);
      if (removed.error !== undefined) {
        return removed;
      }
    }
    const deleted = this.#options.github.deleteRef({
      ...this.#repository,
      ref: `heads/${branch}`,
    });
    if (deleted.error !== undefined) {
      return deleted;
    }
    this.#changed.deletedBranches.add(branch);
    return { data: undefined };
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
    const branches = this.#readBranches();
    if (branches.error !== undefined) {
      return branches;
    }
    const main = branches.data.find(({ name }) => name === MainBranch);
    return main === undefined
      ? failure(`The repository has no ${MainBranch} branch.`)
      : { data: main.sha };
  }

  #readBranches(): Result<readonly RepositoryBranch[], Error> {
    const listed = this.#options.github.readBranches(this.#repository);
    return listed.error === undefined
      ? { data: listed.data.filter(({ name }) => !this.#changed.deletedBranches.has(name)) }
      : listed;
  }

  #readContent(): Result<RepositoryContent, Error> {
    const issues = this.#readIssuesAndPullRequests();
    if (issues.error !== undefined) {
      return issues;
    }
    const pullRequests = this.#readPullRequests();
    if (pullRequests.error !== undefined) {
      return pullRequests;
    }
    const branches = this.#readBranches();
    return branches.error === undefined
      ? {
          data: {
            branches: branches.data,
            issues: issues.data,
            lock: this.#lock.read(),
            pullRequests: pullRequests.data,
          },
        }
      : branches;
  }

  #readIssuesAndPullRequests(): Result<readonly RepositoryIssue[], Error> {
    const listed = this.#options.github.readIssuesAndPullRequests(this.#repository);
    if (listed.error !== undefined) {
      return listed;
    }
    const numbers = new Set(listed.data.map(({ number }) => number));
    return {
      data: [
        ...listed.data.map(issue => this.#settled(issue)),
        ...[...this.#changed.filed.values()].filter(({ number }) => !numbers.has(number)),
      ],
    };
  }

  #readPullRequests(): Result<readonly RepositoryPullRequest[], Error> {
    const listed = this.#options.github.readPullRequests(this.#repository);
    return listed.error === undefined
      ? { data: listed.data.map(pullRequest => this.#settled(pullRequest)) }
      : listed;
  }

  #resetTargets(): Result<ResetTargets, Error> {
    const base = this.#baseSha();
    if (base.error !== undefined) {
      return base;
    }
    if (base.data === null) {
      return failure(`The ${BaseTag} tag does not exist. Run mark-base first.`);
    }
    const content = this.#readContent();
    if (content.error !== undefined) {
      return content;
    }
    const ahead = this.#aheadOfBase(base.data);
    if (ahead.error !== undefined) {
      return ahead;
    }
    const main = content.data.branches.find(({ name }) => name === MainBranch);
    if (main === undefined) {
      return failure(`The repository has no ${MainBranch} branch.`);
    }
    const run = RunContent.of(content.data);
    return {
      data: {
        baseSha: base.data,
        commitsFromElsewhere: run.commitsFromElsewhere(ahead.data),
        issues: run.closingIssues,
        mainSha: main.sha,
        merges: run.mergesOf(ahead.data),
        plan: {
          closes: {
            issues: run.closingIssues.map(({ number }) => number),
            pullRequests: run.closingPullRequests.map(({ number }) => number),
          },
          deletesBranches: run.deletingBranches,
          discardsCommits: ahead.data.map(({ sha, subject }) => ({ sha, subject })),
          kind: 'plan',
          leavesAlone: run.leavesAlone,
          movesMain: main.sha === base.data ? null : { from: main.sha, to: base.data },
        },
        pullRequests: run.closingPullRequests,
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

  #settled<Item extends { readonly number: number; readonly state: 'closed' | 'open' }>(
    item: Item,
  ): Item {
    return this.#changed.closed.has(item.number) ? { ...item, state: 'closed' } : item;
  }

  #step<Data>(
    id: string,
    label: string,
    action: () => Result<Data, Error>,
    detailOf: (data: Data) => string | undefined = data =>
      typeof data === 'string' ? data : undefined,
  ): Result<Data, Error> {
    if (this.#options.isStopped?.() === true) {
      return Stopped;
    }
    this.#options.report({ id, kind: 'step', label, state: 'started' });
    const result =
      id === this.#options.failAt ? failure(`Failed at ${id}, as --fail-at asked.`) : action();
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
