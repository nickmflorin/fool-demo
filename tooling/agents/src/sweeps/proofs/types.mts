/**
 * Defines the two versions of a file a proof compares.
 */
export interface ProofInput {
  /**
   * The file's text after the rewrite.
   */
  readonly afterText: string;
  /**
   * The file's text before the rewrite.
   */
  readonly beforeText: string;
  /**
   * The file's path, which selects how it is parsed.
   */
  readonly path: string;
}

/**
 * Defines the verdict of the strings proof: identical, reordered or differing at an offset.
 */
export type StringsVerdict =
  | {
      readonly after: string;
      readonly at: number;
      readonly before: string;
      readonly verdict: 'DIFF';
    }
  | { readonly verdict: 'EXACT' }
  | { readonly verdict: 'REORDERED' };
