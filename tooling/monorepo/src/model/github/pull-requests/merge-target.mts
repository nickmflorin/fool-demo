import type { IMergeTarget, MergeTargetInput, MergeTargetResolveOptions } from './types.mts';
import type { FeedbackInventoryCoordinates } from '../reviews/feedback/types.mts';

/**
 * Resolves the pull request a merge targets to the coordinates its feedback is read at.
 *
 * `gh` fills the `{owner}` and `{repo}` placeholders from the working directory's repository, so a
 * placeholder resolves to the repository of the origin remote. A branch is looked up in the
 * repository the call names, and otherwise in origin's.
 */
export class MergeTarget implements IMergeTarget {
  readonly #input: MergeTargetInput | null;

  private constructor(input: MergeTargetInput | null) {
    this.#input = input;
  }

  public get name(): string {
    if (this.#input === null) {
      return 'the pull request this call merges';
    }
    if (this.#input.branch === undefined) {
      return `${this.#input.owner}/${this.#input.repo}#${this.#input.number}`;
    }
    const branch = `the open pull request of branch \`${this.#input.branch}\``;
    return this.#input.repository === undefined
      ? branch
      : `${branch} in ${this.#input.repository.owner}/${this.#input.repository.repo}`;
  }

  static #branchCoordinatesOf(
    { branch, headOwner, repository }: Extract<MergeTargetInput, { readonly branch: string }>,
    { gitHub, origin }: MergeTargetResolveOptions,
  ): FeedbackInventoryCoordinates | null {
    const named =
      repository ?? (origin === null ? null : { owner: origin.owner, repo: origin.repository });
    if (named === null) {
      return null;
    }
    const { owner, repo } = named;
    const number = gitHub.getPullRequestNumber({ branch, headOwner, owner, repo, state: 'open' });
    return number === null ? null : { owner, pullRequest: number, repo };
  }

  static #numberedCoordinatesOf(
    target: Extract<MergeTargetInput, { readonly number: number }>,
    { origin, placeholders }: MergeTargetResolveOptions,
  ): FeedbackInventoryCoordinates | null {
    const owner = target.owner === placeholders.owner ? origin?.owner : target.owner;
    const repo = target.repo === placeholders.repo ? origin?.repository : target.repo;
    return owner === undefined || repo === undefined
      ? null
      : { owner, pullRequest: target.number, repo };
  }

  public static of(input: MergeTargetInput | null): MergeTarget {
    return new MergeTarget(input);
  }

  public coordinatesIn(options: MergeTargetResolveOptions): FeedbackInventoryCoordinates | null {
    if (this.#input === null) {
      return null;
    }
    return this.#input.branch === undefined
      ? MergeTarget.#numberedCoordinatesOf(this.#input, options)
      : MergeTarget.#branchCoordinatesOf(this.#input, options);
  }
}
