export type GitRunResult =
  | {
      readonly ok: false;
      readonly status: null | number;
      readonly stderr: string;
      readonly stdout?: never;
    }
  | {
      readonly ok: true;
      readonly status?: never;
      readonly stderr?: never;
      readonly stdout: string;
    };

export type Git = {
  readonly branchExists: (name: string) => boolean;
  readonly branchTip: (name: string) => null | string;
  readonly checkout: string;
  readonly currentBranch: () => null | string;
  readonly currentBranchIn: (dir: string) => null | string;
  readonly fetch: () => GitRunResult;
  readonly hasOriginMain: () => boolean;
  readonly isAncestor: (commit: string, ref: string) => boolean;
  readonly isIgnored: (relativePath: string) => boolean;
  mainCommit(): null | string;
  readonly mainRef: () => null | string;
  mergeCommitFor(tip: string, ref?: string): null | string;
  readonly resolve: (ref: string) => null | string;
};

export interface SettingsRoots {
  readonly checkout: string;
  readonly workTree: string;
}
