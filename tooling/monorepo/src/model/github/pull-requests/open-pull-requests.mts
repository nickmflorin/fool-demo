import type { Result } from '@tooling/lib/errors';

import type {
  OpenPullRequest,
  ReadAllOpenPullRequestsOptions,
  ReadOpenPullRequestsOptions,
  ReadReviewedByOptions,
  SelectOpenPullRequestsOptions,
} from './types.mts';

import { DraftFilter } from './constants.mts';
import { OpenPullRequestsError } from './errors.mts';
import { ListedPullRequestsSchema } from './schemas.mts';

/**
 * Defines the most pull requests one author's listing asks for, where a listing that reaches it is
 * refused as possibly truncated.
 *
 * The GitHub CLI drops every result past its limit without saying so, and applies a small default
 * limit where it is given none.
 */
const ListLimit = '200';

const DraftMatchers = {
  any: () => true,
  none: (isDraft: boolean) => !isDraft,
  only: (isDraft: boolean) => isDraft,
} as const satisfies Record<DraftFilter, (isDraft: boolean) => boolean>;

/**
 * Holds the open pull requests a listing returned, and selects among them.
 *
 * Only {@link OpenPullRequests.read} refuses a listing at the limit, because a read of one author's
 * pull requests cannot page; {@link OpenPullRequests.readAll} reads every page.
 */
export class OpenPullRequests {
  public readonly members: readonly OpenPullRequest[];

  private constructor(members: readonly OpenPullRequest[]) {
    this.members = Object.freeze([...members]);
  }

  public get numbers(): readonly number[] {
    return this.members.map(member => member.number);
  }

  static #parseJson(json: string): Result<unknown, OpenPullRequestsError> {
    try {
      return { data: JSON.parse(json) };
    } catch (error: unknown) {
      return {
        error: new OpenPullRequestsError({ cause: error, detail: 'the payload is not JSON' }),
      };
    }
  }

  #stackedAbove(bases: ReadonlySet<string>, seen: ReadonlySet<string>): readonly OpenPullRequest[] {
    const level = this.members.filter(
      ({ baseRef, headRef }) => bases.has(baseRef) && !seen.has(headRef),
    );
    if (level.length === 0) {
      return [];
    }
    const heads = new Set(level.map(member => member.headRef));
    return [...level, ...this.#stackedAbove(heads, new Set([...seen, ...heads]))];
  }

  public static of(members: readonly OpenPullRequest[]): OpenPullRequests {
    return new OpenPullRequests(members);
  }

  /**
   * Parses the JSON that `gh pr list` prints, or the paged read of every author's pull requests
   * returns, for the fields this module asks for.
   */
  public static parse(json: string): Result<OpenPullRequests, OpenPullRequestsError> {
    const payload = OpenPullRequests.#parseJson(json);
    if (payload.error !== undefined) {
      return payload;
    }
    const parsed = ListedPullRequestsSchema.safeParse(payload.data);
    if (!parsed.success) {
      return {
        error: new OpenPullRequestsError({ cause: parsed.error, detail: parsed.error.message }),
      };
    }
    return { data: OpenPullRequests.of(parsed.data) };
  }

  /**
   * Lists one author's open pull requests through the GitHub CLI, failing where the command fails,
   * where its output cannot be parsed, and where the listing may have been truncated at
   * {@link ListLimit}.
   */
  public static read({
    author,
    client,
  }: ReadOpenPullRequestsOptions): Result<OpenPullRequests, OpenPullRequestsError> {
    const output = client.getOpenPullRequests({ author, limit: ListLimit });
    if (output === null) {
      return { error: new OpenPullRequestsError({ detail: 'the gh pr list command failed' }) };
    }
    const listed = OpenPullRequests.parse(output);
    if (listed.error === undefined && listed.data.members.length >= Number(ListLimit)) {
      return {
        error: new OpenPullRequestsError({
          detail: `the listing returned ${ListLimit} pull requests, so it may be truncated`,
        }),
      };
    }
    return listed;
  }

  /**
   * Lists every author's open pull requests through the GitHub CLI, failing where the command fails
   * and where its output cannot be parsed.
   *
   * It reads every page, so it never refuses a listing for its length, as
   * {@link OpenPullRequests.read} does at {@link ListLimit}.
   */
  public static readAll({
    client,
  }: ReadAllOpenPullRequestsOptions): Result<OpenPullRequests, OpenPullRequestsError> {
    const output = client.getOpenPullRequests({ limit: ListLimit });
    if (output === null) {
      return {
        error: new OpenPullRequestsError({ detail: 'the open pull request listing failed' }),
      };
    }
    return OpenPullRequests.parse(output);
  }

  public static readReviewedBy({
    author,
    client,
    reviewer,
  }: ReadReviewedByOptions): Result<OpenPullRequests, OpenPullRequestsError> {
    const authorTerm = author === undefined ? `-author:${reviewer}` : `author:${author}`;
    const output = client.getOpenPullRequests({
      limit: ListLimit,
      search: `reviewed-by:${reviewer} ${authorTerm}`,
    });
    if (output === null) {
      return { error: new OpenPullRequestsError({ detail: 'the gh pr list command failed' }) };
    }
    const listed = OpenPullRequests.parse(output);
    if (listed.error === undefined && listed.data.members.length >= Number(ListLimit)) {
      return {
        error: new OpenPullRequestsError({
          detail: `the listing returned ${ListLimit} pull requests, so it may be truncated`,
        }),
      };
    }
    return listed;
  }

  /**
   * Finds the pull request whose head is the given branch.
   */
  public byHeadRef(headRef: string): OpenPullRequest | undefined {
    return this.members.find(member => member.headRef === headRef);
  }

  /**
   * Narrows the pull requests to those every given filter keeps.
   */
  public select({
    author,
    base,
    drafts = DraftFilter.Any,
    exclude = [],
    numbers = [],
  }: SelectOpenPullRequestsOptions): OpenPullRequests {
    const named = new Set(numbers);
    const excluded = new Set(exclude);
    return OpenPullRequests.of(
      this.members.filter(
        member =>
          (named.size === 0 || named.has(member.number)) &&
          !excluded.has(member.number) &&
          DraftMatchers[drafts](member.isDraft) &&
          (author === undefined || member.authorLogin === author) &&
          (base === undefined || member.baseRef === base),
      ),
    );
  }

  /**
   * Finds the pull requests stacked on a branch at any depth, each after the pull request it is
   * based on.
   */
  public stackedOn(branch: string): readonly OpenPullRequest[] {
    return this.#stackedAbove(new Set([branch]), new Set([branch]));
  }
}
