import type {
  AdmittedTriggers,
  CheckCondition,
  CheckTool,
  ConditionTrigger,
  FanOutPolicy,
  LocalVerificationAction,
  LocalVerificationPolicy,
  PostureOf,
  RepositoryValidator,
  SelectionOf,
} from '@tooling/monorepo/config/checks';
import type { ScopedCheck } from '@tooling/monorepo/model/checks';

export type { ScopedCheck };

/**
 * Defines what a check's `on` key holds: a posture for each trigger the check admits, a trigger it
 * leaves out being off for it.
 */
export type TriggerPostures<K extends CheckTool> = Readonly<
  Partial<Record<(typeof AdmittedTriggers)[K][number], PostureOf<K>>>
>;

/**
 * Defines one repository validator's entry under the validators check's `members`, whose `on`
 * overrides the check's own trigger by trigger.
 */
export interface ValidatorMember {
  readonly on: TriggerPostures<'validators'>;
}

/**
 * Defines the validators check's `members`: an entry for each repository validator that takes a
 * posture of its own.
 */
export type ValidatorMembers = Readonly<Partial<Record<RepositoryValidator, ValidatorMember>>>;

type ScopeEntry<K extends CheckTool> = K extends ScopedCheck
  ? { readonly scope: SelectionOf<K> }
  : unknown;

type MembersEntry<K extends CheckTool> = K extends 'validators'
  ? { readonly members: ValidatorMembers }
  : unknown;

/**
 * Defines a cell set with a condition, which runs at its posture only where the condition holds.
 */
export interface ConditionalCell<K extends CheckTool> {
  readonly posture: PostureOf<K>;
  readonly when: CheckCondition;
}

/**
 * Defines what a check's `on` key holds: a posture for each trigger the check admits, or a posture
 * with a condition at a trigger that admits one, a trigger it leaves out being off for it.
 */
export type TriggerCells<K extends CheckTool> = {
  readonly [T in (typeof AdmittedTriggers)[K][number]]?: T extends ConditionTrigger
    ? ConditionalCell<K> | PostureOf<K>
    : PostureOf<K>;
};

/**
 * Defines one check's entry in the committed settings file: its cells by trigger, and the scope or
 * the members where the check takes one.
 */
export type CheckEntry<K extends CheckTool> = MembersEntry<K> &
  ScopeEntry<K> & { readonly on: TriggerCells<K> };

/**
 * Defines what a settings file's `verification` key holds: under `localVerification`, a policy for
 * each {@link LocalVerificationAction} the file sets, an action neither settings file sets being
 * off, and under `fanOut`, the {@link FanOutPolicy} for a run past the workspaces the change
 * touches, `ask` where neither settings file sets one.
 */
export type Verification = Readonly<{
  readonly fanOut?: FanOutPolicy;
  readonly localVerification?: Readonly<
    Partial<Record<LocalVerificationAction, LocalVerificationPolicy>>
  >;
}>;

/**
 * Defines the committed check config file: an entry for every check, whether a pass the ledger
 * already holds is trusted, and the local verification policies it sets.
 */
export interface CheckConfig {
  readonly checks: { readonly [K in CheckTool]: CheckEntry<K> };
  /**
   * Whether a check leaves out a file the ledger holds a current pass for, and records the passes
   * it makes for the next check to trust.
   */
  readonly trustLedger: boolean;
  readonly verification?: Verification;
}

/**
 * Defines a per-machine check config file, which carries only the entries and keys it changes.
 */
export interface CheckOverrides {
  readonly checks?: { readonly [K in CheckTool]?: Partial<CheckEntry<K>> };
  readonly trustLedger?: boolean;
  readonly verification?: Verification;
}
