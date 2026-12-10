import type { CiRunInput } from './types.mts';

import { shortShaOf } from './short-sha.mts';

const CompletedRunStatus = 'completed';

const SuccessRunConclusion = 'success';

export class CiRun {
  private readonly input: CiRunInput;

  private constructor(input: CiRunInput) {
    this.input = input;
  }

  public get isCompleted(): boolean {
    return this.input.status === CompletedRunStatus;
  }

  public get isSuccess(): boolean {
    return this.isCompleted && this.input.conclusion === SuccessRunConclusion;
  }

  public get line(): string {
    const sha = shortShaOf(this.input.headSha);
    return `base ${sha} CI: ${this.input.conclusion ?? this.input.status} ${this.input.url}`;
  }

  public static latestCompleted(inputs: readonly CiRunInput[]): CiRun | null {
    const newest = inputs.find(input => input.status === CompletedRunStatus);
    return newest === undefined ? null : CiRun.of(newest);
  }

  public static of(input: CiRunInput): CiRun {
    return new CiRun(input);
  }
}
