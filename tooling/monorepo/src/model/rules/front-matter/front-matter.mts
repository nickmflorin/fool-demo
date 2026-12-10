import yaml from 'js-yaml';
import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';

import type { RuleReviewDeclaration } from './types.mts';
import type { TierField } from '../../../config/context-budget.mts';
import type {
  DesignUnit,
  FlatRuleKey,
  ReviewedFileKind,
  RuleOperation,
  RuleReviewer,
  RuleScope,
} from '../../../config/rules.mts';
import type { RuleHeaderShape, RuleTrigger } from '../header/schemas.mts';
import type {
  DeclaredList,
  DeclaredScalar,
  GlobListKey,
  InvalidContentPattern,
  IRuleFrontMatter,
  IRulePathTokens,
  RuleFrontMatterDeclaration,
  SeverityBound,
  SeverityDeclaration,
} from '../types.mts';

import { MeasurementField } from '../../../config/context-budget.mts';
import {
  DeclaredKind,
  DesignUnits,
  FlatRuleKeys,
  RuleEnforcement,
  RuleFrontMatterKey,
  RuleOperations,
  RuleReviewers,
  RuleReviewShape,
  RuleScopes,
  RuleSeverityBandKey,
  SeverityKind,
  UniversalGlob,
} from '../../../config/rules.mts';
import { Lazy, Model } from '../../base/index.mts';
import { flatRuleKeysOf } from '../header/flat-keys.mts';
import { RuleHeaderObjectSchema, RuleTriggersSchema } from '../header/schemas.mts';
import { LensSourcesSchema } from '../schemas.mts';

import { contentPatternOf } from './content-pattern.mts';
import { declaredFrontMatterTextOf } from './declaring.mts';
import {
  expandGlob,
  expandGlobList,
  spelledOutTokensIn,
  splitApplyTo,
  tokenizedGlobs,
  unknownTokensIn,
} from './glob-tokens.mts';
import { RulePathTokens } from './path-tokens.mts';
import { reviewDeclarationOf } from './review-declaration.mts';
import { isMapping, isStringList } from './values.mts';

const WhitespaceRun = /\s+/g;

const TopLevelLine = /^[^\s-]/;

const NestedHeaderKeys: ReadonlySet<RuleFrontMatterKey> = new Set([
  RuleFrontMatterKey.Binds,
  RuleFrontMatterKey.Enforcement,
  RuleFrontMatterKey.Select,
]);

/**
 * Reads the frontmatter a rule file opens with, in the flat form or the nested form, each key by
 * the getter that names it, and builds the frontmatter of a new rule.
 */
export class RuleFrontMatter extends Model<null | string> implements IRuleFrontMatter {
  public static readonly expandGlob = expandGlob;
  public static readonly spelledOutTokensIn = spelledOutTokensIn;
  public static readonly splitApplyTo = splitApplyTo;
  public static readonly tokenizedGlobs = tokenizedGlobs;
  public static readonly unknownTokensIn = unknownTokensIn;
  readonly #content = new Lazy(() => {
    const parsed = (this.declaredContent.values ?? []).map(contentPatternOf);
    return {
      invalid: parsed.flatMap(entry => (entry.pattern === undefined ? [entry] : [])),
      patterns: parsed.flatMap(({ pattern }) => pattern ?? []),
    };
  });
  readonly #document = new Lazy((): Result<unknown, Error> => {
    if (this.raw === null) {
      return { data: null };
    }
    try {
      return { data: yaml.load(this.raw) };
    } catch (error) {
      return { error: z.instanceof(Error).parse(error) };
    }
  });
  readonly #mapping = new Lazy((): null | Record<string, unknown> =>
    isMapping(this.#document.value.data) ? this.#document.value.data : null,
  );
  readonly #nested = new Lazy((): null | Result<RuleHeaderShape, z.ZodError> => {
    const mapping = this.#mapping.value;
    if (mapping === null || !Object.hasOwn(mapping, RuleFrontMatterKey.Select)) {
      return null;
    }
    const parsed = RuleHeaderObjectSchema.safeParse(mapping);
    return parsed.success ? { data: parsed.data } : { error: parsed.error };
  });
  readonly #keys = new Lazy((): null | Record<string, unknown> => {
    const mapping = this.#mapping.value;
    const nested = this.#nested.value;
    if (mapping === null || nested === null) {
      return mapping;
    }
    return {
      ...Object.fromEntries(
        Object.entries(mapping).filter(([key]) => !NestedHeaderKeys.has(key as RuleFrontMatterKey)),
      ),
      ...(nested.error === undefined ? flatRuleKeysOf(nested.data) : {}),
    };
  });
  readonly #lines = new Lazy(() => this.text.split('\n'));
  readonly #pathTokens = new Lazy(() => RulePathTokens.of(this));
  readonly #review = new Lazy(
    (): RuleReviewDeclaration =>
      reviewDeclarationOf({
        keys: this.#keys.value,
        reviewers: this.list(RuleFrontMatterKey.Review),
      }),
  );
  readonly #topLevelKeys = new Lazy((): readonly string[] =>
    this.#mapping.value === null ? [] : Object.keys(this.#mapping.value),
  );
  readonly #triggers = new Lazy((): DeclaredList<RuleTrigger> => {
    if (!this.hasKey(RuleFrontMatterKey.Triggers)) {
      return { kind: DeclaredKind.Absent };
    }
    const parsed = RuleTriggersSchema.safeParse(this.#keys.value?.[RuleFrontMatterKey.Triggers]);
    return parsed.success
      ? { kind: DeclaredKind.List, values: parsed.data }
      : { kind: DeclaredKind.Unreadable };
  });

  public get appliesWhen(): string {
    return this.collapsedScalar(RuleFrontMatterKey.AppliesWhen);
  }

  public get audience(): null | readonly string[] {
    const declared = this.list(RuleFrontMatterKey.Audience);
    return declared.kind === DeclaredKind.List ? declared.values : null;
  }

  public get budgetTier(): TierField {
    if (this.globs === null) {
      return MeasurementField.AlwaysOn;
    }
    return this.globs.includes(UniversalGlob)
      ? MeasurementField.Universal
      : MeasurementField.Scoped;
  }

  public get classifications(): readonly string[] {
    const review = this.#review.value;
    switch (review.shape) {
      case RuleReviewShape.Absent:
      case RuleReviewShape.Legacy:
        return [];
      case RuleReviewShape.Nested:
        return review.classifications;
    }
  }

  public get contentPatterns(): readonly RegExp[] {
    return this.#content.value.patterns;
  }

  public get declaredAnticipates(): null | string[] {
    return this.globList(RuleFrontMatterKey.Anticipates);
  }

  public get declaredAudience(): DeclaredList {
    return this.list(RuleFrontMatterKey.Audience);
  }

  public get declaredContent(): DeclaredList {
    return this.list(RuleFrontMatterKey.Content);
  }

  public get declaredDesignUnits(): DeclaredList {
    return this.list(RuleFrontMatterKey.DesignUnits);
  }

  public get declaredEnforcedBy(): DeclaredList {
    return this.list(RuleFrontMatterKey.EnforcedBy);
  }

  public get declaredExcludeAgent(): null | string {
    const declared = this.scalar(RuleFrontMatterKey.ExcludeAgent);
    switch (declared.kind) {
      case DeclaredKind.Absent:
        return null;
      case DeclaredKind.Scalar:
        return declared.value;
      case DeclaredKind.Unreadable:
        return '';
    }
  }

  public get declaredExcludePaths(): null | string[] {
    return this.globList(RuleFrontMatterKey.ExcludePaths);
  }

  public get declaredOperations(): DeclaredList {
    return this.list(RuleFrontMatterKey.Operations);
  }

  public get declaredPaths(): null | string[] {
    return this.globList(RuleFrontMatterKey.Paths);
  }

  public get declaredReview(): DeclaredList {
    return this.#review.value.reviewers;
  }

  public get declaredReviewedOn(): null | readonly ReviewedFileKind[] {
    return this.#review.value.reviewedOn;
  }

  public get declaredScope(): DeclaredList {
    return this.list(RuleFrontMatterKey.Scope);
  }

  public get declaredTriggers(): DeclaredList<RuleTrigger> {
    return this.#triggers.value;
  }

  public get description(): string {
    return this.collapsedScalar(RuleFrontMatterKey.Description);
  }

  public get designUnits(): null | readonly DesignUnit[] {
    const declared = this.list(RuleFrontMatterKey.DesignUnits);
    return declared.kind === DeclaredKind.Absent
      ? null
      : (declared.values ?? []).filter(RuleFrontMatter.isDesignUnit);
  }

  public get enforcement(): DeclaredScalar {
    return this.scalar(RuleFrontMatterKey.Enforcement);
  }

  public get excludedGlobs(): null | readonly string[] {
    return this.raw === null
      ? null
      : expandGlobList(this.globList(RuleFrontMatterKey.ExcludePaths));
  }

  public get flatKeys(): readonly FlatRuleKey[] {
    const mapping = this.#mapping.value ?? {};
    const declared = FlatRuleKeys.filter(key => Object.hasOwn(mapping, key));
    return this.#nested.value === null
      ? declared
      : declared.filter(key => key !== RuleFrontMatterKey.Enforcement);
  }

  /**
   * The globs from whichever key the tree uses, so a library rule and its mirror read the same
   * list.
   *
   * The `applyTo` scalar is read from the parsed YAML document, so a folded or quoted spelling
   * yields the same globs as a plain one.
   */
  public get globs(): null | readonly string[] {
    const applyTo = this.scalar(RuleFrontMatterKey.ApplyTo);
    switch (applyTo.kind) {
      case DeclaredKind.Absent: {
        const declared = this.globList(RuleFrontMatterKey.Paths);
        const anticipated = this.globList(RuleFrontMatterKey.Anticipates);
        return declared === null && anticipated === null
          ? null
          : expandGlobList([...(declared ?? []), ...(anticipated ?? [])]);
      }
      case DeclaredKind.Scalar:
        return splitApplyTo(applyTo.value);
      case DeclaredKind.Unreadable:
        return [];
    }
  }

  public get governs(): DeclaredScalar {
    return this.scalar(RuleFrontMatterKey.Governs);
  }

  public get groundedIn(): readonly string[] {
    return this.#review.value.groundedIn;
  }

  public get invalidContentPatterns(): readonly InvalidContentPattern[] {
    return this.#content.value.invalid;
  }

  public get isCheckedAfterWrite(): boolean {
    return (
      this.enforcement.kind === DeclaredKind.Scalar &&
      this.enforcement.value === RuleEnforcement.Diff
    );
  }

  public get isCheckedByTool(): boolean {
    return (
      this.enforcement.kind === DeclaredKind.Scalar &&
      this.enforcement.value === RuleEnforcement.Complete
    );
  }

  public get isMalformed(): boolean {
    return this.#document.value.error !== undefined;
  }

  public get isPresent(): boolean {
    return this.raw !== null;
  }

  public get mirrorApplyTo(): string {
    return this.globs === null || this.globs.length === 0 ? UniversalGlob : this.globs.join(',');
  }

  public get nestedMapping(): null | Readonly<Record<string, unknown>> {
    return this.#nested.value === null ? null : this.#mapping.value;
  }

  public get operations(): readonly RuleOperation[] {
    return (this.list(RuleFrontMatterKey.Operations).values ?? []).filter(
      RuleFrontMatter.isOperation,
    );
  }

  public get pathTokens(): IRulePathTokens {
    return this.#pathTokens.value;
  }

  public get review(): readonly RuleReviewer[] {
    return (this.declaredReview.values ?? []).filter(RuleFrontMatter.isReviewer);
  }

  public get reviewKeys(): readonly string[] {
    const review = this.#review.value;
    switch (review.shape) {
      case RuleReviewShape.Absent:
      case RuleReviewShape.Legacy:
        return [];
      case RuleReviewShape.Nested:
        return review.keys;
    }
  }

  public get reviewSchemaIssues(): readonly string[] {
    const review = this.#review.value;
    switch (review.shape) {
      case RuleReviewShape.Absent:
      case RuleReviewShape.Legacy:
        return [];
      case RuleReviewShape.Nested:
        return review.schemaIssues;
    }
  }

  public get reviewShape(): RuleReviewShape {
    return this.#review.value.shape;
  }

  public get scopes(): readonly RuleScope[] {
    return (this.list(RuleFrontMatterKey.Scope).values ?? []).filter(RuleFrontMatter.isScope);
  }

  public get severity(): SeverityDeclaration {
    return this.#review.value.severity;
  }

  /**
   * The `min` and `max` rung of every severity band, in file order, empty where the severity is
   * absent or a single rung.
   */
  public get severityBounds(): readonly SeverityBound[] {
    const severity = this.severity;
    switch (severity.kind) {
      case SeverityKind.Absent:
      case SeverityKind.Rung:
        return [];
      case SeverityKind.Bands:
        return severity.bands.flatMap(({ max, min }): SeverityBound[] => [
          ...(min === null ? [] : [{ bound: RuleSeverityBandKey.Min, rung: min }]),
          ...(max === null ? [] : [{ bound: RuleSeverityBandKey.Max, rung: max }]),
        ]);
    }
  }

  public get sourceUrls(): readonly string[] {
    if (this.#document.value.error !== undefined) {
      throw this.#document.value.error;
    }
    return this.raw === null
      ? []
      : LensSourcesSchema.parse(this.#document.value.data).sources.map(source => source.url);
  }

  public get text(): string {
    return this.raw ?? '';
  }

  public get topLevelKeys(): readonly string[] {
    return this.#topLevelKeys.value;
  }

  public get triggers(): readonly RuleTrigger[] {
    return this.#triggers.value.values ?? [];
  }

  /**
   * Reads a scalar key from the parsed YAML document with its runs of whitespace collapsed to one
   * space, so a value Prettier wraps across lines reads as one line, or empty where the key is
   * absent or holds no string.
   */
  private collapsedScalar(key: string): string {
    return (this.scalar(key).value ?? '').replace(WhitespaceRun, ' ').trim();
  }

  private globList(key: string): null | string[] {
    const declared = this.list(key);
    switch (declared.kind) {
      case DeclaredKind.Absent:
        return null;
      case DeclaredKind.List:
        return [...declared.values];
      case DeclaredKind.Unreadable:
        return [];
    }
  }

  private list(key: string): DeclaredList {
    if (!this.hasKey(key)) {
      return { kind: DeclaredKind.Absent };
    }
    const value = this.#keys.value?.[key];
    return isStringList(value)
      ? { kind: DeclaredKind.List, values: value }
      : { kind: DeclaredKind.Unreadable };
  }

  private scalar(key: string): DeclaredScalar {
    if (!this.hasKey(key)) {
      return { kind: DeclaredKind.Absent };
    }
    const value = this.#keys.value?.[key];
    return typeof value === 'string'
      ? { kind: DeclaredKind.Scalar, value }
      : { kind: DeclaredKind.Unreadable };
  }

  /**
   * Builds the frontmatter of a new rule from what the rule declares, with its reviewers,
   * classifications and severity nested under `review`.
   */
  public static declaring(declaration: RuleFrontMatterDeclaration): RuleFrontMatter {
    return new RuleFrontMatter(declaredFrontMatterTextOf(declaration));
  }

  /**
   * Narrows a value read out of a rule's frontmatter to one of the {@link DesignUnits}.
   */
  public static isDesignUnit(this: void, value: string): value is DesignUnit {
    return DesignUnits.includes(value as DesignUnit);
  }

  /**
   * Narrows a value read out of a rule's frontmatter to one of the {@link RuleOperations}.
   */
  public static isOperation(this: void, value: string): value is RuleOperation {
    return RuleOperations.includes(value as RuleOperation);
  }

  /**
   * Narrows a value read out of a rule's frontmatter to one of the {@link RuleReviewers}.
   */
  public static isReviewer(this: void, value: string): value is RuleReviewer {
    return RuleReviewers.includes(value as RuleReviewer);
  }

  /**
   * Narrows a value read out of a rule's frontmatter to one of the {@link RuleScopes}.
   */
  public static isScope(this: void, value: string): value is RuleScope {
    return RuleScopes.includes(value as RuleScope);
  }

  public blockOf(key: string): readonly string[] {
    const lines = this.#lines.value;
    const start = lines.findIndex(line => line.startsWith(`${key}:`));
    if (start === -1) {
      return [];
    }
    const end = lines.findIndex((line, index) => index > start && TopLevelLine.test(line));
    return lines.slice(start, end === -1 ? undefined : end);
  }

  public declaredGlobList(key: GlobListKey): null | string[] {
    return this.globList(key);
  }

  public hasKey(key: string): boolean {
    const mapping = this.#keys.value;
    return mapping === null
      ? this.isMalformed && this.#lines.value.some(line => line.startsWith(`${key}:`))
      : Object.hasOwn(mapping, key);
  }
}
