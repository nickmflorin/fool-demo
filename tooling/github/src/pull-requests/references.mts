import type { GitHubRepository } from '@tooling/monorepo/model';

import { ghOrNull, gitOrNull } from '../git/index.mts';

const GhCallTimeoutMs = 8_000;

/**
 * Defines how long `gh` has to answer a question about a branch's pull request before the lookup is
 * abandoned.
 *
 * A hook's whole budget is measured in seconds, and a session spanning several checkouts pays the
 * lookup once for each, so the bound is what keeps an unreachable network from spending the turn's
 * allowance before the first report is written.
 */
export const BaseRefTimeoutMs = 5000;

/**
 * Defines the shape a branch name takes before it is spliced into a ref.
 *
 * What `gh` writes to stdout is outside input, whether it came from GitHub or from something else
 * answering to that name, so it is matched rather than trusted. A name never opens on a dash, which
 * git refuses in a ref and `gh` would read as a flag.
 */
export const BranchNamePattern = /^[A-Za-z0-9._][A-Za-z0-9._-]*(?:\/[A-Za-z0-9._-]+)*$/;

/**
 * Asks GitHub which branch the checkout's pull request targets.
 *
 * Only GitHub records a pull request's base. A branch's `@{upstream}` is its own remote ref once it
 * is pushed, so measuring from it narrows a branch's work to the commits nobody has pushed yet.
 *
 * @returns {null | string}
 *   The remote-tracking ref of the base branch, or null where there is no pull request, no `gh`, no
 *   credentials, or no answer that parses as a branch name.
 */
export const pullRequestBaseRef = (root: string): null | string => {
  const answer = ghOrNull(['pr', 'view', '--json', 'baseRefName', '--jq', '.baseRefName'], {
    cwd: root,
    timeout: BaseRefTimeoutMs,
  })?.trim();
  return answer !== undefined && BranchNamePattern.test(answer) ? `origin/${answer}` : null;
};

const GitHubRemotePattern =
  /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/github\.com\/)([A-Za-z0-9][\w.-]*\/[A-Za-z0-9][\w.-]*?)(?:\.git)?\/?$/;

/**
 * Reads the repository a git remote URL names.
 *
 * @param {string} remoteUrl A remote URL in the SSH or the HTTPS form GitHub issues.
 *
 * @returns {GitHubRepository | null}
 *   The owner and repository, or null where the URL names no GitHub repository.
 */
export const gitHubRepositoryOf = (remoteUrl: string): GitHubRepository | null => {
  const parts = GitHubRemotePattern.exec(remoteUrl)?.at(1)?.split('/') ?? [];
  const owner = parts.at(0);
  const repository = parts.at(1);
  return owner === undefined || repository === undefined ? null : { owner, repository };
};

export interface ReadinessLookup {
  /**
   * The URL of the remote the branch is pushed to, which names the repository whose pull request is
   * read. Where the URL names no GitHub repository, `gh` reads the checkout's default one.
   */
  readonly remoteUrl?: string;
  readonly root: string;
}

/**
 * Builds the `gh` flags that point a command at the GitHub repository a remote URL names, which
 * are none where there is no URL or it names no GitHub repository.
 */
export const repositoryFlagsOf = (remoteUrl: string | undefined): string[] => {
  const repository = remoteUrl === undefined ? undefined : GitHubRemotePattern.exec(remoteUrl)?.[1];
  return repository === undefined ? [] : [`--repo=${repository}`];
};

/**
 * Answers whether a branch has a pull request that is open and marked ready for review.
 *
 * A draft counts as not ready: CI skips a draft, so a push to one is work in progress by the
 * author's own declaration.
 *
 * @returns {boolean}
 *   Whether its pull request is open and ready, and false where it has none, the name is not a
 *   branch name, or `gh` has no credentials, no network or no answer.
 */
export const pullRequestIsReady = (
  branch: string,
  { remoteUrl, root }: ReadinessLookup,
): boolean => {
  if (!BranchNamePattern.test(branch)) {
    return false;
  }
  return (
    ghOrNull(
      [
        'pr',
        'view',
        branch,
        ...repositoryFlagsOf(remoteUrl),
        '--json',
        'isDraft,state',
        '--jq',
        '.state == "OPEN" and .isDraft == false',
      ],
      { cwd: root, timeout: BaseRefTimeoutMs },
    )?.trim() === 'true'
  );
};

/**
 * Defines the shape of a pull request number as a review target or a `gh pr diff` names it, with or
 * without its leading `#`.
 */
export const PullNumberPattern = /^#?(\d+)$/;

export interface PullRequestLookupOptions {
  /**
   * The repository as `owner/name`, or null for the one the checkout's remote names.
   */
  readonly repo: null | string;
  readonly root: string;
}

const repoArgumentsOf = (repo: null | string): string[] => (repo === null ? [] : ['--repo', repo]);

export interface PullRequestReference {
  /**
   * The repository as `owner/name`, or null for the one the checkout's remote names.
   */
  readonly repo: null | string;
  /**
   * The number, URL or branch the read names, or null for the pull request of the current branch.
   */
  readonly selector: null | string;
}

const ValuedDiffFlags = new Set(['--color', '--exclude', '--repo', '-e', '-R']);

const RepoFlags = new Set(['--repo', '-R']);

export const referenceOfArguments = (args: readonly string[]): PullRequestReference => {
  let repo: null | string = null;
  let selector: null | string = null;
  let valuedFlag: null | string = null;
  for (const arg of args) {
    if (/^\d*[<>]/.test(arg)) {
      break;
    }
    const word = arg.replaceAll(/^['"]|['"]$/g, '');
    if (valuedFlag !== null) {
      repo = RepoFlags.has(valuedFlag) ? word : repo;
      valuedFlag = null;
    } else if (ValuedDiffFlags.has(word)) {
      valuedFlag = word;
    } else if (word.startsWith('--repo=')) {
      repo = word.slice('--repo='.length);
    } else if (selector === null && !word.startsWith('-')) {
      selector = word;
    }
  }
  return { repo, selector };
};

export const PullUrlPattern = /\/([^/\s]+\/[^/\s]+)\/pull\/(\d+)/;

/**
 * Defines the shape of a repository as `gh --repo` takes it, so a value read from a payload can
 * never reach `gh` as a flag.
 */
const RepositoryPattern = /^[\w.][\w.-]*\/[\w.][\w.-]*$/;

const pullNumberOf = (
  selector: null | string,
  { repo, root }: PullRequestLookupOptions,
): null | string => {
  const direct = selector === null ? undefined : PullNumberPattern.exec(selector)?.at(1);
  if (direct !== undefined) {
    return direct;
  }
  const answer = ghOrNull(
    [
      'pr',
      'view',
      ...(selector === null ? [] : [selector]),
      '--json',
      'number',
      '--jq',
      '.number',
      ...repoArgumentsOf(repo),
    ],
    { cwd: root, timeout: GhCallTimeoutMs },
  )?.trim();
  return answer !== undefined && /^\d+$/.test(answer) ? answer : null;
};

interface ResolvedPullRequest {
  readonly pull: number;
  /**
   * The repository as `owner/name`, or null for the one the checkout's remote names.
   */
  readonly repo: null | string;
}

const RemoteRepositoryPattern = /[:/]([^/:\s]+\/[^/\s]+?)(?:\.git)?\/?$/;

const originRepositoryOf = (root: string): null | string =>
  RemoteRepositoryPattern.exec(
    gitOrNull(['remote', 'get-url', 'origin'], { cwd: root, timeout: GhCallTimeoutMs })?.trim() ??
      '',
  )?.at(1) ?? null;

/**
 * Resolves the number and the repository of the pull request a diff read names, or null where the
 * repository is not this checkout's origin repository or `gh` cannot name the pull request.
 *
 * This repository's rule selection means nothing against another project's paths, so a pull request
 * of another repository is refused rather than matched.
 */
export const resolvePullRequest = (
  { repo: namedRepo, selector }: PullRequestReference,
  root: string,
): null | ResolvedPullRequest => {
  const url = selector === null ? null : PullUrlPattern.exec(selector);
  const repo = url?.at(1) ?? namedRepo;
  if (repo !== null && !RepositoryPattern.test(repo)) {
    return null;
  }
  if (repo !== null && originRepositoryOf(root)?.toLowerCase() !== repo.toLowerCase()) {
    return null;
  }
  const pull = url?.at(2) ?? pullNumberOf(selector, { repo, root });
  return pull === null ? null : { pull: Number(pull), repo };
};
