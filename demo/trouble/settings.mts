/**
 * Where the trouble injector takes its switches from, highest first: an active run profile that
 * turns trouble off, the `trouble` command's own state (`trouble on|off|rate|schedule`), the active
 * profile's `trouble` field, and the defaults below. Everything lives in the main checkout, so a
 * sandbox worktree's session reads the same switches as the presenter's terminal.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';

import { z } from 'zod';

import { ActiveFileName, ProfileError, RunProfiles } from '../profiles/profile.mts';

/**
 * Defines the variable a session must carry for the write-time injector to act in it, beside the
 * injector being switched on.
 */
export const DemoModeVariable = 'LARDER_DEMO';

/**
 * Defines the defaults, tuned for a lively 60-second run: about one write in three gets a defect,
 * and no agent gets more than three, so a narrow task meets several stages without drowning in
 * them.
 */
export const TroubleDefaults = Object.freeze({
  enabled: false,
  maxPerAgent: 3,
  rate: 0.35,
});

export const TroubleDirectoryName = '.trouble';

export const ScheduleEntrySchema = z
  .object({
    /**
     * The agent type the entry applies to (`lead` for the main session), any agent where absent.
     */
    agent: z.string().min(1).optional(),
    /**
     * The defect to plant, the next one in rotation that fits the file where absent.
     */
    defect: z.string().min(1).optional(),
    /**
     * The agent's write the entry fires on, counted from 1.
     */
    write: z.number().int().positive(),
  })
  .strict();

export const ScheduleSchema = z.object({ injections: z.array(ScheduleEntrySchema) }).strict();

export type Schedule = z.infer<typeof ScheduleSchema>;
export type ScheduleEntry = z.infer<typeof ScheduleEntrySchema>;

const StateSchema = z
  .object({
    enabled: z.boolean().optional(),
    maxPerAgent: z.number().int().positive().optional(),
    rate: z.number().min(0).max(1).optional(),
    schedule: z.string().nullable().optional(),
  })
  .strict();

export type TroubleState = z.infer<typeof StateSchema>;

const ProfileTroubleSchema = z.object({
  enabled: z.boolean(),
  rate: z.number().min(0).max(1),
  schedule: z.string().optional(),
});

/**
 * The switches the injector acts on, with where each came from.
 */
export interface TroubleSettings {
  readonly enabled: boolean;
  readonly maxPerAgent: number;
  readonly profile: null | string;
  readonly rate: number;
  readonly schedule: null | Schedule;
  readonly schedulePath: null | string;
  readonly sources: Readonly<
    Record<'enabled' | 'rate' | 'schedule', 'default' | 'profile' | 'state'>
  >;
}

export const troubleDirectoryOf = (mainCheckoutRoot: string): string =>
  join(mainCheckoutRoot, 'demo', TroubleDirectoryName);

const statePathOf = (mainCheckoutRoot: string): string =>
  join(troubleDirectoryOf(mainCheckoutRoot), 'state.json');

const readJson = (path: string): unknown => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return undefined;
  }
};

/**
 * Writes a file whole, through a rename, so a reader never sees half of it.
 */
export const writeJsonAtomically = (path: string, value: unknown): void => {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${String(process.pid)}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temporary, path);
};

export const readState = (mainCheckoutRoot: string): TroubleState => {
  const parsed = StateSchema.safeParse(readJson(statePathOf(mainCheckoutRoot)));
  return parsed.success ? parsed.data : {};
};

export const writeState = (mainCheckoutRoot: string, state: TroubleState): void => {
  writeJsonAtomically(statePathOf(mainCheckoutRoot), state);
};

export const clearState = (mainCheckoutRoot: string): void => {
  rmSync(statePathOf(mainCheckoutRoot), { force: true });
};

/**
 * Reads the active run profile's `trouble` field, from `demo/profiles/active` and
 * `demo/profiles/<name>.json` in the main checkout, or from the profile a command names.
 */
export const readProfileTrouble = (
  mainCheckoutRoot: string,
  named?: string,
): null | { readonly name: string; readonly trouble: z.infer<typeof ProfileTroubleSchema> } => {
  const directory = join(mainCheckoutRoot, 'demo', 'profiles');
  const profiles = RunProfiles.at(directory);
  // No pointer and no name leaves the injector on its defaults, rather than the loader's default.
  if (named === undefined && !existsSync(join(directory, ActiveFileName))) {
    return null;
  }
  try {
    const profile = named === undefined ? profiles.active() : profiles.read(named);
    return { name: profile.name, trouble: ProfileTroubleSchema.parse(profile.trouble) };
  } catch (error) {
    if (error instanceof ProfileError || error instanceof z.ZodError) {
      return null;
    }
    throw error;
  }
};

export const readSchedule = (path: string): Schedule => ScheduleSchema.parse(readJson(path));

/**
 * Resolves the switches the injector acts on.
 *
 * A profile that turns trouble off keeps it off whatever the state says, so a "trouble on" left
 * over from a rehearsal never reaches a live run's agents.
 */
export const resolveSettings = (
  mainCheckoutRoot: string,
  options: { readonly profile?: string } = {},
): TroubleSettings => {
  const state = readState(mainCheckoutRoot);
  const profile = readProfileTrouble(mainCheckoutRoot, options.profile);
  const pick = <T,>(
    fromState: T | undefined,
    fromProfile: T | undefined,
    fallback: T,
  ): [T, 'default' | 'profile' | 'state'] => {
    if (fromState !== undefined) {
      return [fromState, 'state'];
    }
    return fromProfile === undefined ? [fallback, 'default'] : [fromProfile, 'profile'];
  };

  const [enabled, enabledFrom] = pick(
    profile?.trouble.enabled === false ? undefined : state.enabled,
    profile?.trouble.enabled,
    TroubleDefaults.enabled,
  );
  const [rate, rateFrom] = pick(state.rate, profile?.trouble.rate, TroubleDefaults.rate);
  const [scheduleSetting, scheduleFrom] = pick<null | string>(
    state.schedule,
    profile?.trouble.schedule,
    null,
  );
  const schedulePath =
    scheduleSetting === null || isAbsolute(scheduleSetting)
      ? scheduleSetting
      : join(mainCheckoutRoot, scheduleSetting);
  let schedule: null | Schedule = null;
  if (schedulePath !== null) {
    try {
      schedule = readSchedule(schedulePath);
    } catch {
      schedule = null;
    }
  }
  return {
    enabled,
    maxPerAgent: state.maxPerAgent ?? TroubleDefaults.maxPerAgent,
    profile: profile?.name ?? null,
    rate,
    schedule,
    schedulePath,
    sources: { enabled: enabledFrom, rate: rateFrom, schedule: scheduleFrom },
  };
};
