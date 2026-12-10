import { z } from 'zod';

import type { Check } from '../review-engine.mts';
import type { InvalidContentPattern } from '../types.mts';

import {
  DesignUnit,
  NamesProse,
  ProseAudience,
  RuleAct,
  RuleEnforcement,
  RuleEnforcementEntryType,
  RuleFrontMatterKey,
  RuleHoldSeverity,
  RuleOperation,
  RuleReviewer,
  RuleScope,
  RuleSeverityBandKey,
  RuleTriggerKind,
  RuleTriggerKinds,
} from '../../../config/rules.mts';
import { contentPatternOf } from '../front-matter/content-pattern.mts';
import { findingsOf } from '../review-engine.mts';
import { ReviewedOnSchema } from '../schemas.mts';

const ToolCoverages = [RuleEnforcement.Complete, RuleEnforcement.Partial] as const;

type ToolCoverage = (typeof ToolCoverages)[number];

const CoversEveryCase = {
  [RuleEnforcement.Complete]: true,
  [RuleEnforcement.Partial]: false,
} as const satisfies Record<ToolCoverage, boolean>;

const StringListSchema = z.array(z.string()).readonly();

const SeverityBandSchema = z.object({
  [RuleSeverityBandKey.Max]: z.string().optional(),
  [RuleSeverityBandKey.Min]: z.string().optional(),
  [RuleSeverityBandKey.When]: StringListSchema.optional(),
});

const ReviewSeveritySchema = z.union([
  z.string(),
  SeverityBandSchema,
  z.array(SeverityBandSchema).readonly(),
]);

const entryOwnerOf = (type: RuleEnforcementEntryType): string =>
  `An "enforcement" entry of type "${type}"`;

const unknownKeysRefusalOf = (owner: string, keys: readonly string[]): string =>
  `${owner} carries the unknown key${keys.length === 1 ? '' : 's'} ` +
  `${keys.map(key => `"${key}"`).join(', ')}, which a rule header does not declare.`;

const unknownKeysIn =
  (owner: string): z.ZodErrorMap =>
  (issue, { defaultError }) => {
    if (issue.code !== z.ZodIssueCode.unrecognized_keys) {
      return { message: defaultError };
    }
    return { message: unknownKeysRefusalOf(owner, issue.keys) };
  };

const ToolEntrySchema = z
  .object(
    {
      by: z
        .array(z.string())
        .min(1, { message: 'A "tool" entry names no checker in "by".' })
        .readonly(),
      covers: z.enum(ToolCoverages),
      type: z.literal(RuleEnforcementEntryType.Tool),
    },
    { errorMap: unknownKeysIn(entryOwnerOf(RuleEnforcementEntryType.Tool)) },
  )
  .strict();

const ModelEntrySchema = z
  .object(
    { type: z.literal(RuleEnforcementEntryType.Model) },
    { errorMap: unknownKeysIn(entryOwnerOf(RuleEnforcementEntryType.Model)) },
  )
  .strict();

const ReviewEntrySchema = z
  .object(
    {
      classifications: StringListSchema,
      reviewers: z.array(z.nativeEnum(RuleReviewer)).readonly(),
      [RuleFrontMatterKey.GroundedIn]: StringListSchema.optional(),
      [RuleFrontMatterKey.On]: ReviewedOnSchema.optional(),
      severity: ReviewSeveritySchema.optional(),
      type: z.literal(RuleEnforcementEntryType.Review),
    },
    { errorMap: unknownKeysIn(entryOwnerOf(RuleEnforcementEntryType.Review)) },
  )
  .strict();

const BlockHoldEntrySchema = z
  .object(
    {
      on: z.literal(RuleOperation.Create).optional(),
      severity: z.literal(RuleHoldSeverity.Block).default(RuleHoldSeverity.Block),
      type: z.literal(RuleEnforcementEntryType.Hold),
      when: z.undefined(),
    },
    { errorMap: unknownKeysIn(entryOwnerOf(RuleEnforcementEntryType.Hold)) },
  )
  .strict();

const WarnHoldEntrySchema = z
  .object(
    {
      on: z.literal(RuleOperation.Create).optional(),
      severity: z.literal(RuleHoldSeverity.Warn),
      type: z.literal(RuleEnforcementEntryType.Hold),
      when: z.string(),
    },
    { errorMap: unknownKeysIn(entryOwnerOf(RuleEnforcementEntryType.Hold)) },
  )
  .strict();

const EntryKeys = {
  [RuleEnforcementEntryType.Hold]: new Set(Object.keys(BlockHoldEntrySchema.shape)),
  [RuleEnforcementEntryType.Model]: new Set(Object.keys(ModelEntrySchema.shape)),
  [RuleEnforcementEntryType.Review]: new Set(Object.keys(ReviewEntrySchema.shape)),
  [RuleEnforcementEntryType.Tool]: new Set(Object.keys(ToolEntrySchema.shape)),
} as const satisfies Record<RuleEnforcementEntryType, ReadonlySet<string>>;

const EntryTypeProbeSchema = z
  .object({ type: z.nativeEnum(RuleEnforcementEntryType) })
  .passthrough();

const unknownEntryKeysRefusalOf = (data: unknown): null | string => {
  const probe = EntryTypeProbeSchema.safeParse(data);
  if (!probe.success) {
    return null;
  }
  const unknown = Object.keys(probe.data).filter(key => !EntryKeys[probe.data.type].has(key));
  return unknown.length === 0 ? null : unknownKeysRefusalOf(entryOwnerOf(probe.data.type), unknown);
};

const HoldProbeSchema = z
  .object({
    severity: z.nativeEnum(RuleHoldSeverity).default(RuleHoldSeverity.Block),
    type: z.literal(RuleEnforcementEntryType.Hold),
    when: z.unknown(),
  })
  .passthrough();

const HoldRefusals = {
  [RuleHoldSeverity.Block]:
    'A "hold" entry with "severity" "block" carries a "when", but a blocking hold holds ' +
    'every write it governs and has no situation to name.',
  [RuleHoldSeverity.Warn]:
    'A "hold" entry with "severity" "warn" carries no "when", so the write gate has no line ' +
    'to show a writer deciding whether the rule fits.',
} as const satisfies Record<RuleHoldSeverity, string>;

const refusalOf: z.ZodErrorMap = (issue, { data, defaultError }) => {
  /* istanbul ignore if -- zod reports only an invalid_union issue through a union's own error
     map, so no other code reaches this one. */
  if (issue.code !== z.ZodIssueCode.invalid_union) {
    return { message: defaultError };
  }
  const unknownKeysRefusal = unknownEntryKeysRefusalOf(data);
  if (unknownKeysRefusal !== null) {
    return { message: unknownKeysRefusal };
  }
  const probe = HoldProbeSchema.safeParse(data);
  if (!probe.success) {
    return { message: defaultError };
  }
  switch (probe.data.severity) {
    case RuleHoldSeverity.Block:
      return {
        message: probe.data.when === undefined ? defaultError : HoldRefusals[probe.data.severity],
      };
    case RuleHoldSeverity.Warn:
      return {
        message:
          typeof probe.data.when === 'string' ? defaultError : HoldRefusals[probe.data.severity],
      };
  }
};

const EnforcementEntrySchema = z.union(
  [ToolEntrySchema, ModelEntrySchema, ReviewEntrySchema, BlockHoldEntrySchema, WarnHoldEntrySchema],
  { errorMap: refusalOf },
);

const TriggersKeyName = `${RuleFrontMatterKey.Select}.${RuleFrontMatterKey.Triggers}`;

interface RuleTriggerRefusalOptions {
  readonly holding: string;
}

/**
 * Builds the sentence that refuses a `select.triggers` value naming no act the rule loads at, from
 * how the caller describes the declared value and what each entry must hold.
 */
export const ruleTriggerRefusalOf = (
  declared: string,
  { holding }: RuleTriggerRefusalOptions,
): string =>
  `${declared} with exactly one key out of ` +
  `${RuleTriggerKinds.map(kind => `"${kind}"`).join(', ')} holding ${holding}, so it names no ` +
  'act the rule loads at';

const triggerShapeRefusalOf: z.ZodErrorMap = () => ({
  message: `${ruleTriggerRefusalOf(`A "${TriggersKeyName}" entry is not a mapping`, {
    holding: 'a non-empty string',
  })}.`,
});

const McpToolNamePattern = /^mcp__(?:(?!__).)+__.+$/;

const PatternValueSchema = z.string({ errorMap: triggerShapeRefusalOf }).min(1);

const NameValueSchema = z.string({ errorMap: triggerShapeRefusalOf }).trim().min(1);

const McpToolNameSchema = NameValueSchema.regex(McpToolNamePattern, {
  message:
    `A "${RuleTriggerKind.Mcp}" entry in "${TriggersKeyName}" does not name a tool as ` +
    '"mcp__<server>__<tool>", with a server holding no "__" and a non-empty tool, so no MCP ' +
    'tool call can match it.',
});

const TriggerSchemas = {
  [RuleTriggerKind.Agent]: z
    .object({ [RuleTriggerKind.Agent]: NameValueSchema }, { errorMap: triggerShapeRefusalOf })
    .strict(),
  [RuleTriggerKind.Bash]: z
    .object({ [RuleTriggerKind.Bash]: PatternValueSchema }, { errorMap: triggerShapeRefusalOf })
    .strict(),
  [RuleTriggerKind.Mcp]: z
    .object({ [RuleTriggerKind.Mcp]: McpToolNameSchema }, { errorMap: triggerShapeRefusalOf })
    .strict(),
  [RuleTriggerKind.Skill]: z
    .object({ [RuleTriggerKind.Skill]: NameValueSchema }, { errorMap: triggerShapeRefusalOf })
    .strict(),
  [RuleTriggerKind.Tool]: z
    .object({ [RuleTriggerKind.Tool]: NameValueSchema }, { errorMap: triggerShapeRefusalOf })
    .strict(),
} as const satisfies Record<RuleTriggerKind, z.ZodTypeAny>;

/**
 * Defines one `select.triggers` entry as a rule's frontmatter writes it: a mapping from a trigger
 * kind to the value naming the act the rule loads at.
 */
const RuleTriggerSchema = z.union(
  [
    TriggerSchemas[RuleTriggerKind.Agent],
    TriggerSchemas[RuleTriggerKind.Bash],
    TriggerSchemas[RuleTriggerKind.Mcp],
    TriggerSchemas[RuleTriggerKind.Skill],
    TriggerSchemas[RuleTriggerKind.Tool],
  ],
  { errorMap: triggerShapeRefusalOf },
);

type ListedTrigger = z.infer<typeof RuleTriggerSchema>;

type ListedTriggerKind<Trigger> = Trigger extends unknown ? keyof Trigger : never;

type ListedTriggerOf<Kind extends ListedTriggerKind<ListedTrigger>> = Extract<
  ListedTrigger,
  Record<Kind, string>
> &
  Readonly<Partial<Record<Exclude<RuleTriggerKind, Kind>, never>>>;

export type RuleTrigger = { [Kind in RuleTriggerKind]: ListedTriggerOf<Kind> }[RuleTriggerKind];

/**
 * Defines the `select.triggers` list as a rule's frontmatter writes it, one
 * {@link RuleTriggerSchema} entry per act.
 */
export const RuleTriggersSchema = z.array(RuleTriggerSchema).readonly();

export const RuleHeaderObjectSchema = z.object({
  binds: z
    .object(
      { contexts: StringListSchema.optional() },
      { errorMap: unknownKeysIn(`"${RuleFrontMatterKey.Binds}"`) },
    )
    .strict()
    .default({}),
  description: z.string(),
  enforcement: z.array(EnforcementEntrySchema).readonly().default([]),
  paths: StringListSchema.optional(),
  select: z
    .object(
      {
        acts: z.array(z.nativeEnum(RuleAct)).readonly().default([]),
        anticipates: StringListSchema.default([]),
        content: StringListSchema.default([]),
        exclude: StringListSchema.default([]),
        [RuleFrontMatterKey.DesignUnits]: z.array(z.nativeEnum(DesignUnit)).readonly().optional(),
        [RuleFrontMatterKey.Triggers]: RuleTriggersSchema.optional(),
        text: z.array(z.nativeEnum(RuleScope)).readonly().default([]),
      },
      { errorMap: unknownKeysIn(`"${RuleFrontMatterKey.Select}"`) },
    )
    .strict(),
});

export type RuleHeaderShape = z.infer<typeof RuleHeaderObjectSchema>;

type EnforcementEntry = z.infer<typeof EnforcementEntrySchema>;

interface HeaderContext {
  readonly header: RuleHeaderShape;
}

interface EntryTypeContext {
  readonly header: RuleHeaderShape;
  readonly type: RuleEnforcementEntryType;
}

const decidesEveryCase = (entry: EnforcementEntry): boolean => {
  switch (entry.type) {
    case RuleEnforcementEntryType.Hold:
    case RuleEnforcementEntryType.Model:
    case RuleEnforcementEntryType.Review:
      return false;
    case RuleEnforcementEntryType.Tool:
      return CoversEveryCase[entry.covers];
  }
};

const namesReviewers = (entry: EnforcementEntry): boolean => {
  switch (entry.type) {
    case RuleEnforcementEntryType.Hold:
    case RuleEnforcementEntryType.Model:
    case RuleEnforcementEntryType.Tool:
      return false;
    case RuleEnforcementEntryType.Review:
      return entry.reviewers.length > 0;
  }
};

const hasEntryOf = (header: RuleHeaderShape, type: RuleEnforcementEntryType): boolean =>
  header.enforcement.some(entry => entry.type === type);

const proseContextsMissing = ({
  binds: { contexts },
  select,
}: RuleHeaderShape): readonly (typeof ProseAudience)[number][] => {
  if (contexts === undefined || !select.text.some(text => NamesProse[text])) {
    return [];
  }
  const declared: Partial<Record<string, true>> = Object.fromEntries(
    contexts.map(context => [context, true]),
  );
  return ProseAudience.filter(member => declared[member] === undefined);
};

const repeatedTriggersOf = ({ select }: RuleHeaderShape): readonly string[] => {
  const counts = (select.triggers ?? []).reduce((tally, trigger) => {
    const written = JSON.stringify(trigger);
    return tally.set(written, (tally.get(written) ?? 0) + 1);
  }, new Map<string, number>());
  return [...counts].flatMap(([written, count]) => (count > 1 ? [written] : []));
};

const invalidBashTriggersOf = ({ select }: RuleHeaderShape): readonly InvalidContentPattern[] =>
  (select.triggers ?? []).flatMap(trigger => {
    if (!(RuleTriggerKind.Bash in trigger)) {
      return [];
    }
    const parsed = contentPatternOf(trigger[RuleTriggerKind.Bash]);
    return parsed.pattern === undefined ? [parsed] : [];
  });

const RepeatedEntryCheck: Check<EntryTypeContext> = {
  applies: ({ header, type }) => {
    const { length } = header.enforcement.filter(entry => entry.type === type);
    return length > 1;
  },
  message: ({ type }) =>
    `The "enforcement" list holds more than one "${type}" entry, and a rule is enforced by each ` +
    `type of entry at most once.`,
};

const BesideCompleteToolCheck: Check<EntryTypeContext> = {
  applies: ({ header, type }) =>
    hasEntryOf(header, type) && header.enforcement.some(decidesEveryCase),
  message: ({ type }) =>
    `A "tool" entry covering "complete" sits beside a "${type}" entry, but checkers that ` +
    `decide every case of a rule leave nothing for a hold, a model pass or a review to apply.`,
};

const ReviewerBesideCompleteToolCheck: Check<EntryTypeContext> = {
  applies: ({ header }) =>
    header.enforcement.some(namesReviewers) && header.enforcement.some(decidesEveryCase),
  message: () =>
    'A "tool" entry covering "complete" sits beside a "review" entry naming reviewers, but ' +
    'checkers that decide every case of a rule leave nothing for a review to apply.',
};

const EntryTypeChecks: Record<RuleEnforcementEntryType, readonly Check<EntryTypeContext>[]> = {
  [RuleEnforcementEntryType.Hold]: [RepeatedEntryCheck, BesideCompleteToolCheck],
  [RuleEnforcementEntryType.Model]: [RepeatedEntryCheck, BesideCompleteToolCheck],
  [RuleEnforcementEntryType.Review]: [RepeatedEntryCheck, ReviewerBesideCompleteToolCheck],
  [RuleEnforcementEntryType.Tool]: [RepeatedEntryCheck],
};

const HeaderChecks: readonly Check<HeaderContext>[] = [
  {
    applies: ({ header }) =>
      hasEntryOf(header, RuleEnforcementEntryType.Model) &&
      hasEntryOf(header, RuleEnforcementEntryType.Hold),
    message: () =>
      'A "model" entry sits beside a "hold" entry, but a rule a model pass applies after the ' +
      'write never holds the write.',
  },
  {
    applies: ({ header }) =>
      header.paths === undefined && header.select.acts.some(act => act === RuleAct.DesignDocument),
    message: () =>
      '"select.acts" names "design-document" on a header with no "paths", so no file a design ' +
      'document plans can select the rule.',
  },
  {
    applies: ({ header }) =>
      header.paths === undefined && hasEntryOf(header, RuleEnforcementEntryType.Hold),
    message: () =>
      'The "enforcement" list holds a "hold" entry on a header with no "paths", so the write ' +
      'gate has no file to hold a write on.',
  },
  {
    applies: ({ header }) => {
      const { length } = proseContextsMissing(header);
      return length > 0;
    },
    message: ({ header }) =>
      `"select.text" names "jsdoc" or "comment", and "binds.contexts" leaves out ` +
      `${proseContextsMissing(header)
        .map(member => `"${member}"`)
        .join(', ')} of the prose audience, so those writers of prose are never bound by the rule.`,
  },
  {
    applies: ({ header }) => header.select.triggers?.length === 0,
    message: () =>
      `"${TriggersKeyName}" is an empty list, which names no act the rule loads at; list the ` +
      'acts, or take the key out.',
  },
  {
    applies: ({ header }) => {
      const { length } = repeatedTriggersOf(header);
      return length > 0;
    },
    message: ({ header }) =>
      `"${TriggersKeyName}" lists ${repeatedTriggersOf(header).join(', ')} more than once, ` +
      'though a rule loads at an act once however often the act is listed.',
  },
  {
    applies: ({ header }) => {
      const { length } = invalidBashTriggersOf(header);
      return length > 0;
    },
    message: ({ header }) =>
      `A "${RuleTriggerKind.Bash}" entry in "${TriggersKeyName}" holds ` +
      `${invalidBashTriggersOf(header)
        .map(({ reason, source }) => `"${source}" (${reason})`)
        .join(', ')}, which does not compile as a regular expression, so no command can match it.`,
  },
];

/**
 * Defines a rule header as {@link RuleHeader} derives it from a library rule's frontmatter.
 */
export const RuleHeaderSchema = RuleHeaderObjectSchema.superRefine((header, context) => {
  [
    ...findingsOf(HeaderChecks, { header }),
    ...Object.values(RuleEnforcementEntryType).flatMap(type =>
      findingsOf(EntryTypeChecks[type], { header, type }),
    ),
  ].forEach(message => {
    context.addIssue({ code: z.ZodIssueCode.custom, message });
  });
});

export type RuleHeaderInput = z.input<typeof RuleHeaderSchema>;

export type RuleHeaderData = z.infer<typeof RuleHeaderSchema>;

export type EnforcementEntryInput = z.input<typeof EnforcementEntrySchema>;
