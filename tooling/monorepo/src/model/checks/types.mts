import type { RejectedSetting, RetiredSetting, SettingsSource } from './parse.mts';
import type {
  CheckSchedule,
  CheckScopes,
  ConditionSchedule,
  MemberSchedule,
  ScheduleRow,
} from './schedule.mts';
import type {
  AdmittedSelections,
  CheckTrigger,
  CommandCheck,
  FanOutPolicy,
  LocalVerificationAction,
  LocalVerificationPolicy,
  SelectionPolicy,
} from '../../config/checks.mts';

/**
 * Defines the two settings files {@link CheckSettings.of} resolves.
 */
export interface CheckSettingsOptions {
  readonly committed: SettingsSource;
  /**
   * The per-machine file, or null where the machine has none.
   */
  readonly local: null | SettingsSource;
}

/**
 * Defines where {@link CheckSettings.load} reads the settings from.
 */
export interface CheckSettingsLoadOptions {
  /**
   * The environment, read for `CHECKS`, which turns every cell off for one invocation when it is
   * `off`, and for `CHECKS_LOCAL_CONFIG`, the per-machine file's path, which a test sets so its
   * runs never read the developer's own overrides.
   */
  readonly env: Readonly<Partial<Record<string, string>>>;
  /**
   * The main checkout, which holds the per-machine file, or null to read that file from `root`.
   */
  readonly mainCheckoutRoot: null | string;
  /**
   * The checkout whose committed settings apply.
   */
  readonly root: string;
}

/**
 * Defines the resolved settings a {@link CheckSettings} holds.
 */
export interface CheckSettingsState {
  readonly conditions: ConditionSchedule;
  readonly fanOutPolicy: FanOutPolicy;
  readonly localVerification: Readonly<Record<LocalVerificationAction, LocalVerificationPolicy>>;
  readonly members: MemberSchedule;
  readonly rejected: readonly RejectedSetting[];
  readonly retired: readonly RetiredSetting[];
  readonly schedule: CheckSchedule;
  readonly scopes: CheckScopes;
  readonly trustLedger: boolean;
}

/**
 * Defines a machine's settings file as it was loaded, with the failure to load it reported beside
 * it.
 */
export interface LoadedLocalSettings {
  readonly rejected: readonly RejectedSetting[];
  /**
   * The file and its default export, or null where the machine has none or it failed to load.
   */
  readonly source: null | SettingsSource;
}

/**
 * Defines the check settings a checkout runs under, as its committed file and a machine's overrides
 * resolve them.
 */
export interface ICheckSettings {
  /**
   * The condition each cell set with one runs under, taken from the file whose value the cell took.
   */
  readonly conditions: ConditionSchedule;
  /**
   * The policy for a run past the workspaces the change touches.
   */
  readonly fanOutPolicy: FanOutPolicy;
  /**
   * The posture each repository validator takes at each trigger.
   */
  readonly members: MemberSchedule;
  /**
   * The settings either file carried wrongly, each reported in place of being applied.
   */
  readonly rejected: readonly RejectedSetting[];
  /**
   * The settings either file carries under a retired key, each with the place it now goes.
   */
  readonly retired: readonly RetiredSetting[];
  /**
   * The one line naming every retired setting and the place it now goes, or null where neither file
   * carries one.
   */
  readonly retiredNotice: null | string;
  /**
   * Reads the posture every check takes at a trigger.
   */
  rowAt(trigger: CheckTrigger): ScheduleRow;
  readonly schedule: CheckSchedule;
  /**
   * The scope each command check runs over.
   */
  readonly scopes: CheckScopes;
  /**
   * Reads the local verification policy resolved for a pull request action.
   */
  startPolicyOf(action: LocalVerificationAction): LocalVerificationPolicy;
  /**
   * Whether a check leaves out a file the ledger holds a current pass for, and records the passes
   * it makes for the next check to trust.
   */
  readonly trustLedger: boolean;
}

/**
 * Defines the command checks that admit more than one scope, which are the ones a settings file may
 * name a `scope` for.
 */
export type ScopedCheck = {
  [K in CommandCheck]: (typeof AdmittedSelections)[K] extends readonly [
    SelectionPolicy,
    SelectionPolicy,
    ...SelectionPolicy[],
  ]
    ? K
    : never;
}[CommandCheck];
