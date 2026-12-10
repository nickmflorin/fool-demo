import type { Result } from '@tooling/lib/errors';

import type { EnforcementEntryInput, RuleHeaderData, RuleHeaderInput } from './schemas.mts';
import type { DerivedRuleHeader } from './types.mts';
import type { Check } from '../review-engine.mts';
import type { ILibraryRule, IRuleHeader } from '../types.mts';
import type { ZodError } from 'zod';

import {
  DeclaredKind,
  FlatRuleKeyReplacements,
  RuleAct,
  RuleCorpus,
  RuleEnforcement,
  RuleEnforcementEntryType,
  RuleFrontMatterKey,
  RuleHoldSeverity,
  RuleOperation,
  SeverityKind,
} from '../../../config/rules.mts';
import { Lazy } from '../../base/index.mts';
import { findingsOf } from '../review-engine.mts';

import { RuleHeaderSchema, ruleTriggerRefusalOf } from './schemas.mts';
import { ruleHeaderLinesOf } from './yaml.mts';

type HoldEntryInput = Extract<
  EnforcementEntryInput,
  { readonly type: typeof RuleEnforcementEntryType.Hold }
>;

type ModelEntryInput = Extract<
  EnforcementEntryInput,
  { readonly type: typeof RuleEnforcementEntryType.Model }
>;

type ToolEntryInput = Extract<
  EnforcementEntryInput,
  { readonly type: typeof RuleEnforcementEntryType.Tool }
>;

type ReviewEntryInput = Extract<
  EnforcementEntryInput,
  { readonly type: typeof RuleEnforcementEntryType.Review }
>;

interface DerivationContext {
  readonly rule: ILibraryRule;
  readonly value: DerivedRuleHeader;
}

const holdsWrites = ({ value }: DerivationContext): boolean =>
  value.enforcement.some(entry => entry.type === RuleEnforcementEntryType.Hold);

const DerivationChecks: readonly Check<DerivationContext>[] = [
  {
    applies: context =>
      context.rule.attachment.onCreate && !context.rule.attachment.onWrite && !holdsWrites(context),
    message: ({ rule }) =>
      `${rule.path}: names "create" on a rule that holds no write, which the header cannot tell ` +
      'from "write", since a "design-document" act with no "hold" entry reads as "write"',
  },
  {
    applies: context => context.rule.hasAppliesWhen && !holdsWrites(context),
    message: ({ rule }) =>
      `${rule.path}: declares an applies-when on a rule that holds no write, so the header has ` +
      'no "hold" entry to carry it as a "when"',
  },
];

const FlatKeyDefectsByCorpus: Record<RuleCorpus, (rule: ILibraryRule) => readonly string[]> = {
  [RuleCorpus.Committed]: rule =>
    rule.frontMatter.flatKeys.map(
      key =>
        `${rule.path}: declares the flat key "${key}", which a committed rule writes as ` +
        FlatRuleKeyReplacements[key],
    ),
  [RuleCorpus.Local]: () => [],
};

/**
 * Resolves a library rule's nested header, as its frontmatter writes it or derived from its flat
 * keys, and validates it against {@link RuleHeaderSchema} and the form the rule's corpus requires.
 */
export class RuleHeader implements IRuleHeader {
  readonly #rule: ILibraryRule;
  readonly #defects = new Lazy((): readonly string[] => [
    ...(this.result.error?.issues ?? []).map(({ message }) => `${this.#rule.path}: ${message}`),
    ...FlatKeyDefectsByCorpus[this.#rule.corpus](this.#rule),
    ...this.#unreadableTriggerDefects,
    ...findingsOf(DerivationChecks, { rule: this.#rule, value: this.value }),
  ]);
  readonly #result = new Lazy((): Result<RuleHeaderData, ZodError> => {
    const parsed = RuleHeaderSchema.safeParse(this.#rule.frontMatter.nestedMapping ?? this.value);
    return parsed.success ? { data: parsed.data } : { error: parsed.error };
  });
  readonly #value = new Lazy(
    (): DerivedRuleHeader => ({
      binds: this.#bindsContextsOf,
      description: this.#rule.description,
      enforcement: [
        ...this.#toolEntries,
        ...this.#modelEntries,
        ...this.#reviewEntries,
        ...this.#holdEntries,
      ],
      ...(this.#rule.frontMatter.declaredPaths === null
        ? {}
        : { paths: this.#rule.frontMatter.declaredPaths }),
      select: {
        acts: [
          ...(this.#rule.attachment.onRead ? [RuleAct.Read] : []),
          ...(this.#rule.attachment.onPlan ? [RuleAct.Plan] : []),
          ...(this.#rule.attachment.onFence ? [RuleAct.Fence] : []),
          ...this.#designDocumentActOf,
        ],
        anticipates: this.#rule.frontMatter.declaredAnticipates ?? [],
        content: this.#rule.frontMatter.declaredContent.values ?? [],
        ...(this.#rule.designUnits === null
          ? {}
          : { [RuleFrontMatterKey.DesignUnits]: this.#rule.designUnits }),
        exclude: this.#rule.frontMatter.declaredExcludePaths ?? [],
        text: this.#rule.scopes,
        ...this.#triggersOf,
      },
    }),
  );

  private constructor(rule: ILibraryRule) {
    this.#rule = rule;
  }

  public get defects(): readonly string[] {
    return this.#defects.value;
  }

  public get lines(): readonly string[] {
    return ruleHeaderLinesOf(this.value);
  }

  public get result(): Result<RuleHeaderData, ZodError> {
    return this.#result.value;
  }

  public get value(): DerivedRuleHeader {
    return this.#value.value;
  }

  get #bindsContextsOf(): RuleHeaderInput['binds'] {
    return this.#rule.audience === null ? {} : { contexts: this.#rule.audience };
  }

  get #declaresPartialCoverage(): boolean {
    return this.#rule.enforcement.value === RuleEnforcement.Partial;
  }

  get #designDocumentActOf(): readonly (typeof RuleAct.DesignDocument)[] {
    return this.#rule.isCreateScoped ? [RuleAct.DesignDocument] : [];
  }

  get #holdEntries(): readonly HoldEntryInput[] {
    if (
      !this.#rule.attachment.onCreate ||
      this.#rule.frontMatter.isCheckedByTool ||
      this.#rule.frontMatter.isCheckedAfterWrite ||
      (this.#rule.loadsOnRead && !this.#rule.hasAppliesWhen)
    ) {
      return [];
    }
    return [
      {
        ...(this.#rule.attachment.onWrite ? {} : { on: RuleOperation.Create }),
        ...this.#warnWhenOf,
        type: RuleEnforcementEntryType.Hold,
      },
    ];
  }

  get #modelEntries(): readonly ModelEntryInput[] {
    return this.#rule.frontMatter.isCheckedAfterWrite
      ? [{ type: RuleEnforcementEntryType.Model }]
      : [];
  }

  get #reviewEntries(): readonly ReviewEntryInput[] {
    return this.#rule.frontMatter.declaredReview.kind === DeclaredKind.List ||
      this.#rule.frontMatter.classifications.length > 0
      ? [
          {
            classifications: this.#rule.frontMatter.classifications,
            ...(this.#rule.frontMatter.groundedIn.length === 0
              ? {}
              : { [RuleFrontMatterKey.GroundedIn]: this.#rule.frontMatter.groundedIn }),
            ...(this.#rule.frontMatter.declaredReviewedOn === null
              ? {}
              : { [RuleFrontMatterKey.On]: this.#rule.frontMatter.declaredReviewedOn }),
            reviewers: this.#rule.review,
            ...this.#reviewSeverityOf,
            type: RuleEnforcementEntryType.Review,
          },
        ]
      : [];
  }

  get #reviewSeverityOf(): Pick<ReviewEntryInput, 'severity'> {
    switch (this.#rule.frontMatter.severity.kind) {
      case SeverityKind.Absent:
        return {};
      case SeverityKind.Bands:
        return {
          severity: this.#rule.frontMatter.severity.bands.map(({ max, min, when }) => ({
            ...(when.length === 0 ? {} : { when }),
            ...(min === null ? {} : { min }),
            ...(max === null ? {} : { max }),
          })),
        };
      case SeverityKind.Rung:
        return { severity: this.#rule.frontMatter.severity.rung };
    }
  }

  get #toolEntries(): readonly ToolEntryInput[] {
    const checkers = this.#rule.frontMatter.declaredEnforcedBy;
    return checkers.kind === DeclaredKind.Absent &&
      !this.#rule.frontMatter.isCheckedByTool &&
      !this.#declaresPartialCoverage
      ? []
      : [
          {
            by: checkers.values ?? [],
            covers: this.#rule.frontMatter.isCheckedByTool
              ? RuleEnforcement.Complete
              : RuleEnforcement.Partial,
            type: RuleEnforcementEntryType.Tool,
          },
        ];
  }

  get #triggersOf(): Pick<RuleHeaderInput['select'], typeof RuleFrontMatterKey.Triggers> {
    switch (this.#rule.frontMatter.declaredTriggers.kind) {
      case DeclaredKind.Absent:
      case DeclaredKind.Unreadable:
        return {};
      case DeclaredKind.List:
        return { [RuleFrontMatterKey.Triggers]: this.#rule.frontMatter.triggers };
    }
  }

  get #unreadableTriggerDefects(): readonly string[] {
    switch (this.#rule.frontMatter.declaredTriggers.kind) {
      case DeclaredKind.Absent:
      case DeclaredKind.List:
        return [];
      case DeclaredKind.Unreadable:
        return [
          ruleTriggerRefusalOf(
            `${this.#rule.path}: declares "${this.#rule.keyNameOf(RuleFrontMatterKey.Triggers)}" ` +
              'as something other than a list of mappings, each',
            { holding: 'a value its kind accepts' },
          ),
        ];
    }
  }

  get #warnWhenOf():
    | { readonly severity: typeof RuleHoldSeverity.Block }
    | { readonly severity: typeof RuleHoldSeverity.Warn; readonly when: string } {
    return this.#rule.hasAppliesWhen
      ? { severity: RuleHoldSeverity.Warn, when: this.#rule.appliesWhen }
      : { severity: RuleHoldSeverity.Block };
  }

  public static of(rule: ILibraryRule): RuleHeader {
    return new RuleHeader(rule);
  }
}
