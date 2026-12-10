import type { RuleHeaderShape } from './schemas.mts';
import type { FlatListKey, FlatRuleKeys } from './types.mts';

import {
  RuleAct,
  RuleEnforcement,
  RuleEnforcementEntryType,
  RuleFrontMatterKey,
  RuleGovernedSubject,
  RuleHoldSeverity,
  RuleOperation,
  RuleOperations,
} from '../../../config/rules.mts';

type HeaderEntry = RuleHeaderShape['enforcement'][number];

type HeaderEntryOf<Type extends RuleEnforcementEntryType> = Extract<
  HeaderEntry,
  { readonly type: Type }
>;

type HoldEntry = HeaderEntryOf<typeof RuleEnforcementEntryType.Hold>;

const ActOperations = {
  [RuleAct.DesignDocument]: [],
  [RuleAct.Fence]: [RuleOperation.Fence],
  [RuleAct.Plan]: [RuleOperation.Plan],
  [RuleAct.Read]: [RuleOperation.Read],
} as const satisfies Record<RuleAct, readonly RuleOperation[]>;

const entryOf = <Type extends RuleEnforcementEntryType>(
  { enforcement }: RuleHeaderShape,
  type: Type,
): HeaderEntryOf<Type> | undefined =>
  enforcement.find((entry): entry is HeaderEntryOf<Type> => entry.type === type);

const listOf = (key: FlatListKey, values: readonly string[]): Pick<FlatRuleKeys, FlatListKey> =>
  values.length === 0 ? {} : { [key]: values };

const fileOperationsOf = (
  hold: HoldEntry | undefined,
  acts: RuleHeaderShape['select']['acts'],
): readonly RuleOperation[] => {
  if (hold !== undefined) {
    return [hold.on ?? RuleOperation.Write];
  }
  return acts.includes(RuleAct.DesignDocument) ? [RuleOperation.Write] : [];
};

const operationsOf = (header: RuleHeaderShape): readonly RuleOperation[] => {
  const declared: readonly RuleOperation[] = [
    ...header.select.acts.flatMap(act => ActOperations[act]),
    ...fileOperationsOf(entryOf(header, RuleEnforcementEntryType.Hold), header.select.acts),
  ];
  return RuleOperations.filter(operation => declared.some(candidate => candidate === operation));
};

const appliesWhenOf = (
  hold: HoldEntry | undefined,
): Pick<FlatRuleKeys, typeof RuleFrontMatterKey.AppliesWhen> => {
  if (hold === undefined) {
    return {};
  }
  switch (hold.severity) {
    case RuleHoldSeverity.Block:
      return {};
    case RuleHoldSeverity.Warn:
      return { [RuleFrontMatterKey.AppliesWhen]: hold.when };
  }
};

const enforcementOf = (
  header: RuleHeaderShape,
): Pick<FlatRuleKeys, typeof RuleFrontMatterKey.Enforcement> => {
  if (entryOf(header, RuleEnforcementEntryType.Model) !== undefined) {
    return { [RuleFrontMatterKey.Enforcement]: RuleEnforcement.Diff };
  }
  const tool = entryOf(header, RuleEnforcementEntryType.Tool);
  return tool === undefined ? {} : { [RuleFrontMatterKey.Enforcement]: tool.covers };
};

const reviewOf = (
  header: RuleHeaderShape,
): Pick<FlatRuleKeys, typeof RuleFrontMatterKey.Review> => {
  const review = entryOf(header, RuleEnforcementEntryType.Review);
  return review === undefined
    ? {}
    : {
        [RuleFrontMatterKey.Review]: {
          [RuleFrontMatterKey.Classifications]: review.classifications,
          [RuleFrontMatterKey.Reviewers]: review.reviewers,
          ...(review.severity === undefined
            ? {}
            : { [RuleFrontMatterKey.Severity]: review.severity }),
          ...(review[RuleFrontMatterKey.GroundedIn] === undefined
            ? {}
            : { [RuleFrontMatterKey.GroundedIn]: review[RuleFrontMatterKey.GroundedIn] }),
          ...(review[RuleFrontMatterKey.On] === undefined
            ? {}
            : { [RuleFrontMatterKey.On]: review[RuleFrontMatterKey.On] }),
        },
      };
};

/**
 * Maps a rule's nested header onto the {@link FlatRuleKeys} it stands for.
 */
export const flatRuleKeysOf = (header: RuleHeaderShape): FlatRuleKeys => {
  const tool = entryOf(header, RuleEnforcementEntryType.Tool);
  return {
    ...listOf(RuleFrontMatterKey.Anticipates, header.select.anticipates),
    ...appliesWhenOf(entryOf(header, RuleEnforcementEntryType.Hold)),
    ...(header.binds.contexts === undefined
      ? {}
      : { [RuleFrontMatterKey.Audience]: header.binds.contexts }),
    ...listOf(RuleFrontMatterKey.Content, header.select.content),
    ...(header.select[RuleFrontMatterKey.DesignUnits] === undefined
      ? {}
      : { [RuleFrontMatterKey.DesignUnits]: header.select[RuleFrontMatterKey.DesignUnits] }),
    ...(tool === undefined ? {} : { [RuleFrontMatterKey.EnforcedBy]: tool.by }),
    ...enforcementOf(header),
    ...listOf(RuleFrontMatterKey.ExcludePaths, header.select.exclude),
    ...(header.paths === undefined
      ? { [RuleFrontMatterKey.Governs]: RuleGovernedSubject.Session }
      : {}),
    [RuleFrontMatterKey.Operations]: operationsOf(header),
    ...reviewOf(header),
    ...listOf(RuleFrontMatterKey.Scope, header.select.text),
    ...(header.select[RuleFrontMatterKey.Triggers] === undefined
      ? {}
      : { [RuleFrontMatterKey.Triggers]: header.select[RuleFrontMatterKey.Triggers] }),
  };
};
