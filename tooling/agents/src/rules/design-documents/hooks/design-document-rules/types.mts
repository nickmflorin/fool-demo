import type { CodeLanguage } from '@tooling/lib/markdown';
import type { PlanSurface } from '@tooling/monorepo/config/rules';
import type { ILibraryRule } from '@tooling/monorepo/model';

/**
 * Defines a path that selects rules for a design document, with the file or workspace the notice
 * credits for it.
 */
export interface ReachingPath {
  readonly path: string;
  readonly source: string;
}

/**
 * Defines the rules one file or workspace a design document names selects.
 */
export interface RuleReach {
  readonly rules: readonly ILibraryRule[];
  readonly source: string;
}

/**
 * Defines the rules of one plan-tier surface, with the first file or workspace that reaches it.
 */
export interface SurfaceReach extends RuleReach {
  readonly surface: PlanSurface;
}

/**
 * Defines what a design document makes concrete, as its text names it.
 */
export interface DocumentSignals {
  /**
   * The language tags of the document's code blocks written in a programming language, each once.
   */
  readonly languages: readonly CodeLanguage[];
  /**
   * The repository files the document names, in prose or in a file tree, each once.
   */
  readonly paths: readonly string[];
  /**
   * The folders of the workspaces the document names by package name or by folder, each once.
   */
  readonly workspaces: readonly string[];
}

/**
 * Defines which signals a selection runs: every signal of the document, the language signal alone,
 * or none, which leaves the plan tier.
 */
export const SelectionScope = Object.freeze({
  Full: 'full',
  Language: 'language',
  Tier: 'tier',
} as const);

export type SelectionScope = (typeof SelectionScope)[keyof typeof SelectionScope];

/**
 * Defines the rules one source of the selection names, under the heading the notice prints.
 */
export interface RuleGroup {
  readonly heading: string;
  readonly rules: readonly ILibraryRule[];
}

/**
 * Defines the sources a design document's binding rules are selected through, each reached by the
 * units a write changes on terms of its own.
 */
export const HeldGroupKind = Object.freeze({
  CodeFences: 'code-fences',
  NamedFiles: 'named-files',
  NamedWorkspaces: 'named-workspaces',
  PlanTier: 'plan-tier',
} as const);

export type HeldGroupKind = (typeof HeldGroupKind)[keyof typeof HeldGroupKind];

/**
 * Defines a {@link RuleGroup} of binding rules together with the source they were selected through.
 */
export interface HeldRuleGroup extends RuleGroup {
  readonly kind: HeldGroupKind;
}

/**
 * Defines the rules that bind a design document, those a write to it is held on, and the rules it
 * is only told of.
 */
export interface DesignDocumentSelection {
  /**
   * The rules selected only through a path the added text names in prose, which hold nothing; empty
   * unless the selection was asked to advise on prose paths.
   */
  readonly advised: readonly RuleGroup[];
  /**
   * The code-fence tags the document carries where it names no workspace and no path, and none
   * where it names either or carries no code.
   */
  readonly gap: readonly CodeLanguage[];
  /**
   * The plan tier and each signal's rules, in that order, a rule appearing in the first group that
   * selects it.
   */
  readonly groups: readonly HeldRuleGroup[];
  /**
   * The stems of the rules in `groups` that reach a unit the write changes, which alone hold it.
   */
  readonly held: ReadonlySet<string>;
  /**
   * The path or workspace that selected each held rule, keyed by stem, for the notice to name; a
   * held rule of the core plan tier or of the code fences has none.
   */
  readonly sources: ReadonlyMap<string, string>;
}
