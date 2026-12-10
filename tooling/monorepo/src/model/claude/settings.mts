import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { InvalidFileError, UnreadableFileError } from '@tooling/lib/errors';
import { escapeRegExp } from '@tooling/lib/regexp';

import type {
  HooksBlock,
  IClaudeSettings,
  IClaudeSettingsFile,
  IHookRegistration,
  RegistersHookOptions,
  SettingsEnv,
  SettingsReadError,
} from './types.mts';
import type { Lazy } from '../base/index.mts';
import type { z } from 'zod';

import { JsonFileModel } from '../base/index.mts';

import { HookRegistration } from './hook-registration.mts';
import { SettingsFileSchema } from './schemas.mts';

type SettingsFileData = z.output<typeof SettingsFileSchema>;

/**
 * Reads one Claude Code settings file from disk, on the first member that needs it.
 *
 * A file that does not exist reads as an empty one, so its collections read empty and
 * {@link ClaudeSettingsFile.exists} says whether it was there.
 */
export class ClaudeSettingsFile
  extends JsonFileModel<SettingsFileData>
  implements IClaudeSettingsFile
{
  public static readonly absent: SettingsFileData = {};
  public static readonly schema = SettingsFileSchema;

  public constructor(path: string, raw: Lazy<SettingsFileData> | SettingsFileData) {
    super(path, raw);
  }

  public get env(): SettingsEnv {
    return this.raw.env ?? {};
  }

  public get exists(): boolean {
    return existsSync(this.path);
  }

  public get hookRegistrations(): readonly IHookRegistration[] {
    return HookRegistration.allIn(this.hooks);
  }

  public get hooks(): HooksBlock {
    return this.raw.hooks ?? {};
  }

  public get sparsePaths(): null | string[] {
    return this.raw.worktree?.sparsePaths ?? null;
  }

  private tryRead<Data>(read: () => Data): Result<Data, SettingsReadError> {
    try {
      return { data: read() };
    } catch (error) {
      if (error instanceof UnreadableFileError || error instanceof InvalidFileError) {
        return { error };
      }
      throw error;
    }
  }

  /**
   * Builds the model over the user's own settings file, which the harness loads for every session
   * on the machine beside the project's pair.
   *
   * @param {string} [home] The home directory the file sits under, the user's own where omitted.
   *
   * @returns {ClaudeSettingsFile} The model, read on the first member that needs it.
   */
  public static user(home: string = homedir()): ClaudeSettingsFile {
    return ClaudeSettingsFile.at(join(home, '.claude', 'settings.json'));
  }

  public registersHook(id: string, { mode }: RegistersHookOptions = {}): boolean {
    const spelled =
      mode === undefined ? null : new RegExp(`\\b${escapeRegExp(id)} ${escapeRegExp(mode)}\\b`);
    return this.hookRegistrations.some(
      registration =>
        spelled?.test(registration.command) === true ||
        (registration.hook === id && (mode === undefined || registration.args.at(0) === mode)),
    );
  }

  public tryEnv(): Result<SettingsEnv, SettingsReadError> {
    return this.tryRead(() => this.env);
  }

  public tryRegistersHook(
    id: string,
    options?: RegistersHookOptions,
  ): Result<boolean, SettingsReadError> {
    return this.tryRead(() => this.registersHook(id, options));
  }
}

/**
 * Reads the committed and the per-machine settings file of one checkout.
 */
export class ClaudeSettings implements IClaudeSettings {
  public readonly committed: IClaudeSettingsFile;
  public readonly local: IClaudeSettingsFile;

  public constructor(committed: IClaudeSettingsFile, local: IClaudeSettingsFile) {
    this.committed = committed;
    this.local = local;
  }

  public get env(): SettingsEnv {
    return { ...this.committed.env, ...this.local.env };
  }
}
