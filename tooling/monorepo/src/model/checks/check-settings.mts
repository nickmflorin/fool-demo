import { join } from 'node:path';

import type { RejectedSetting, RetiredSetting } from './parse.mts';
import type {
  CheckSchedule,
  CheckScopes,
  ConditionSchedule,
  MemberSchedule,
  ScheduleRow,
} from './schedule.mts';
import type {
  CheckSettingsLoadOptions,
  CheckSettingsOptions,
  CheckSettingsState,
  ICheckSettings,
} from './types.mts';
import type { CheckTrigger, LocalVerificationAction } from '../../config/checks.mts';

import {
  CheckHasMembers,
  CheckPosture,
  CheckTool,
  FanOutPolicy,
  LocalVerificationPolicy,
} from '../../config/checks.mts';

import { CommittedConfigFile, LocalConfigFile } from './constants.mts';
import { cellKey, parseSettings } from './parse.mts';
import {
  conditionsOf,
  DefaultScopes,
  EveryCellOff,
  EveryMemberOff,
  localVerificationOf,
  memberScheduleOf,
  mostHoldingOf,
  NoConditions,
  scheduleOf,
  scopesOf,
} from './schedule.mts';
import { importSettingsFile, loadLocalSettingsFile } from './settings-file.mts';

/**
 * Resolves the check settings a checkout runs under, from the committed `checks.config.mts` and a
 * machine's own `checks.config.local.mts`.
 */
export class CheckSettings implements ICheckSettings {
  readonly #state: CheckSettingsState;

  private constructor(state: CheckSettingsState) {
    this.#state = state;
  }

  public get conditions(): ConditionSchedule {
    return this.#state.conditions;
  }

  public get fanOutPolicy(): FanOutPolicy {
    return this.#state.fanOutPolicy;
  }

  public get members(): MemberSchedule {
    return this.#state.members;
  }

  public get rejected(): readonly RejectedSetting[] {
    return this.#state.rejected;
  }

  public get retired(): readonly RetiredSetting[] {
    return this.#state.retired;
  }

  public get retiredNotice(): null | string {
    if (this.#state.retired.length === 0) {
      return null;
    }
    const moves = this.#state.retired.map(
      ({ file, key, movesTo }) => `${key} in ${file} moves to ${movesTo}`,
    );
    return `Retired check settings are ignored: ${moves.join('; ')}.`;
  }

  public get schedule(): CheckSchedule {
    return this.#state.schedule;
  }

  public get scopes(): CheckScopes {
    return this.#state.scopes;
  }

  public get trustLedger(): boolean {
    return this.#state.trustLedger;
  }

  /**
   * Loads the settings a checkout runs under: its committed settings, overridden cell by cell and
   * action by action by the machine's own where it keeps one.
   *
   * A per-machine file that fails to load is reported and ignored rather than thrown, for the
   * reason {@link CheckSettings.of} reports a bad value: a typo in it would otherwise refuse every
   * commit. A committed file that fails to load is thrown, because a checkout whose committed
   * settings cannot be read has no schedule to run.
   *
   * @throws {Error} If the committed settings file is missing or does not load.
   */
  public static async load({
    env,
    mainCheckoutRoot,
    root,
  }: CheckSettingsLoadOptions): Promise<CheckSettings> {
    if (env.CHECKS === 'off') {
      return CheckSettings.off();
    }
    const committedFile = join(root, CommittedConfigFile);
    const [settings, local] = await Promise.all([
      importSettingsFile(committedFile),
      loadLocalSettingsFile(
        env.CHECKS_LOCAL_CONFIG ?? join(mainCheckoutRoot ?? root, LocalConfigFile),
      ),
    ]);
    const resolved = CheckSettings.of({
      committed: { file: committedFile, settings },
      local: local.source,
    });
    return new CheckSettings({
      ...resolved.#state,
      rejected: [...resolved.rejected, ...local.rejected],
    });
  }

  /**
   * Resolves the settings from the committed file and, where one exists, a machine's overrides,
   * each kind of setting as follows:
   *
   * 1. **A cell**: the overrides' value wins, the committed file's applies where only it sets one,
   *    and a cell neither sets is off. Its condition comes from the file whose value it took, and a
   *    cell set without one runs unconditioned.
   * 2. **An action's local verification policy**: resolved action by action as a cell is, and off
   *    where neither file sets it.
   * 3. **The fan-out policy**: the overrides' value, the committed file's where only it sets one,
   *    and `ask` where neither does.
   * 4. **A scope**: the check's first admitted one where neither file sets it.
   * 5. **A repository validator**: the posture its own entry under `members` sets in either file,
   *    or the validators check's posture where neither does. The check's cell in each row is the
   *    most holding posture any member takes there, so a row read alone still shows the check on.
   *
   * A setting either file carries wrongly is reported rather than thrown, and the cell keeps the
   * value the other layer gives it. A typo in a settings file therefore degrades that one cell,
   * where a check that threw on it would wedge every turn and every commit until someone found the
   * typo.
   */
  public static of({ committed, local }: CheckSettingsOptions): CheckSettings {
    const base = parseSettings(committed);
    const over = local === null ? null : parseSettings(local);

    const postureAt = (trigger: CheckTrigger, tool: CheckTool): CheckPosture =>
      over?.cells.get(cellKey(trigger, tool)) ??
      base.cells.get(cellKey(trigger, tool)) ??
      CheckPosture.Off;

    const members = memberScheduleOf(
      (trigger, validator) =>
        over?.memberCells.get(cellKey(trigger, validator)) ??
        base.memberCells.get(cellKey(trigger, validator)) ??
        postureAt(trigger, CheckTool.Validators),
    );
    return new CheckSettings({
      conditions: conditionsOf((trigger, tool) => {
        const cell = cellKey(trigger, tool);
        return (over?.cells.has(cell) === true ? over : base).conditions.get(cell);
      }),
      fanOutPolicy: over?.fanOut ?? base.fanOut ?? FanOutPolicy.Ask,
      localVerification: localVerificationOf(
        action =>
          over?.localVerification.get(action) ??
          base.localVerification.get(action) ??
          LocalVerificationPolicy.Off,
      ),
      members,
      rejected: [...base.rejected, ...(over?.rejected ?? [])],
      retired: [...base.retired, ...(over?.retired ?? [])],
      schedule: scheduleOf((trigger, tool) =>
        CheckHasMembers[tool] ? mostHoldingOf(members[trigger]) : postureAt(trigger, tool),
      ),
      scopes: scopesOf(tool => over?.policies.get(tool) ?? base.policies.get(tool)),
      trustLedger: over?.trustLedger ?? base.trustLedger ?? false,
    });
  }

  /**
   * Builds the settings with every check off, which `CHECKS=off` runs under.
   */
  public static off(): CheckSettings {
    return new CheckSettings({
      conditions: NoConditions,
      fanOutPolicy: FanOutPolicy.Ask,
      localVerification: localVerificationOf(() => LocalVerificationPolicy.Off),
      members: EveryMemberOff,
      rejected: [],
      retired: [],
      schedule: EveryCellOff,
      scopes: DefaultScopes,
      trustLedger: false,
    });
  }

  public rowAt(trigger: CheckTrigger): ScheduleRow {
    return this.#state.schedule[trigger];
  }

  public startPolicyOf(action: LocalVerificationAction): LocalVerificationPolicy {
    return this.#state.localVerification[action];
  }
}
