import type { ReviewedFileKind, RuleReviewShape } from '../../../config/rules.mts';
import type {
  DeclaredList,
  InvalidContentPattern,
  IRuleFrontMatter,
  SeverityDeclaration,
} from '../types.mts';

export type GlobListSource = Pick<IRuleFrontMatter, 'declaredGlobList'>;

export type ContentPatternParse =
  | (InvalidContentPattern & { readonly pattern?: never })
  | { readonly pattern: RegExp; readonly reason?: never; readonly source?: never };

export interface ExpandedGlob {
  readonly glob: string;
  readonly literals: readonly string[];
}

export type ReviewValueShape =
  | {
      readonly keys: readonly string[];
      readonly shape: typeof RuleReviewShape.Nested;
    }
  | {
      readonly keys?: never;
      readonly shape: typeof RuleReviewShape.Absent | typeof RuleReviewShape.Legacy;
    };

export type RuleReviewDeclaration =
  | {
      readonly classifications: readonly string[];
      readonly groundedIn: readonly string[];
      readonly keys: readonly string[];
      readonly reviewedOn: null | readonly ReviewedFileKind[];
      readonly reviewers: DeclaredList;
      readonly schemaIssues: readonly string[];
      readonly severity: SeverityDeclaration;
      readonly shape: typeof RuleReviewShape.Nested;
    }
  | {
      readonly classifications?: never;
      readonly groundedIn: readonly string[];
      readonly keys?: never;
      readonly reviewedOn: null;
      readonly reviewers: DeclaredList;
      readonly schemaIssues?: never;
      readonly severity: SeverityDeclaration;
      readonly shape: typeof RuleReviewShape.Absent;
    }
  | {
      readonly classifications?: never;
      readonly groundedIn: readonly string[];
      readonly keys?: never;
      readonly reviewedOn: null;
      readonly reviewers: DeclaredList;
      readonly schemaIssues?: never;
      readonly severity: SeverityDeclaration;
      readonly shape: typeof RuleReviewShape.Legacy;
    };
