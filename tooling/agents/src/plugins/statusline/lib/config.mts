import type { IClaudeSettingsFile } from '@tooling/monorepo/model';

import type { StatuslineEnvironment, StatuslineRow, StatuslineTheme } from './toggles.mts';

import { StatuslineToggles } from './toggles.mts';

/**
 * Resolves the status line's toggles from the `env` block of Claude Code settings files, with the
 * process environment taking precedence.
 *
 * A settings file that is missing, cannot be read or fails the settings schema contributes nothing.
 */
export class StatuslineConfig {
  public get theme(): StatuslineTheme {
    return this.toggles.theme;
  }

  private readonly toggles: StatuslineToggles;

  constructor(settingsFiles: readonly IClaudeSettingsFile[], environment: StatuslineEnvironment) {
    this.toggles = new StatuslineToggles({
      ...settingsFiles.reduce<StatuslineEnvironment>((merged, file) => {
        const read = file.tryEnv();
        return read.error === undefined ? { ...merged, ...read.data } : merged;
      }, {}),
      ...environment,
    });
  }

  public isEnabled(): boolean {
    return this.toggles.isEnabled();
  }

  public shows(row: StatuslineRow): boolean {
    return this.toggles.shows(row);
  }
}
