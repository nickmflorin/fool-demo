import { OverrideKind, Overrides } from '@tooling/monorepo/config/settings';
import type { SettingsEnv } from '@tooling/monorepo/model';

import { isOverrideNamespace, overrideNamed } from '../../overrides.mts';

/**
 * Defines the four ways a settings file can disagree with the registry.
 *
 * The `invalid` and `unrecognized` kinds apply to any file; `missing` and `drifted` apply to the
 * committed file alone, which carries every default.
 */
export const SettingsProblemKind = Object.freeze({
  Drifted: 'drifted',
  Invalid: 'invalid',
  Missing: 'missing',
  Unrecognized: 'unrecognized',
} as const);

export type SettingsProblemKind = (typeof SettingsProblemKind)[keyof typeof SettingsProblemKind];

export interface SettingsProblem {
  readonly kind: SettingsProblemKind;
  readonly message: string;
  readonly variable: string;
}

const unrecognizedMessage = (name: string): string =>
  name.startsWith('CHECK_')
    ? `${name} is a check schedule cell, which no settings file sets any more. The schedule is ` +
      'checks.config.mts, and a machine overrides a cell in checks.config.local.mts beside its ' +
      'main checkout; docs/wiki/reference/workflows/checks/schedule/index.md has the cells.'
    : `${name} is not a variable any hook reads. The registered names are in ` +
      'docs/wiki/reference/ai/settings/hooks/overrides.md.';

/**
 * Checks every variable inside the repository's namespace against the registry.
 *
 * @param {SettingsEnv} env The merged variables.
 *
 * @returns {SettingsProblem[]}
 *   Every invalid or unrecognized variable; empty when the block is sound.
 */
export const validateEnv = (env: SettingsEnv): SettingsProblem[] => {
  const problems: SettingsProblem[] = [];
  for (const [name, value] of Object.entries(env)) {
    if (!isOverrideNamespace(name) || value === undefined) {
      continue;
    }
    const entry = overrideNamed(name);
    if (entry === undefined) {
      problems.push({
        kind: SettingsProblemKind.Unrecognized,
        message: unrecognizedMessage(name),
        variable: name,
      });
    } else if (entry.values !== undefined && !entry.values.includes(value)) {
      problems.push({
        kind: SettingsProblemKind.Invalid,
        message:
          `${name}=${value} is not a value ${entry.hook} admits (${entry.values.join(', ')}); ` +
          `the hook runs at its default, ${entry.default}.`,
        variable: name,
      });
    }
  }
  return problems;
};

/**
 * Checks that the committed block carries every mode and policy variable at its default, and no
 * path override at all.
 *
 * A list variable is neither required nor reported, since a machine supplies its value.
 *
 * @param {SettingsEnv} env The committed file's variables.
 *
 * @returns {SettingsProblem[]}
 *   Every missing or drifted variable; empty when the block is the inventory.
 */
export const committedDrift = (env: SettingsEnv): SettingsProblem[] =>
  Overrides.flatMap((entry): SettingsProblem[] => {
    const value = env[entry.name];
    if (entry.kind === OverrideKind.Path) {
      return value === undefined
        ? []
        : [
            {
              kind: SettingsProblemKind.Drifted,
              message: `${entry.name} is a test-isolation override and is never committed.`,
              variable: entry.name,
            },
          ];
    }
    if (entry.kind === OverrideKind.List) {
      return [];
    }
    if (value === undefined) {
      return [
        {
          kind: SettingsProblemKind.Missing,
          message: `${entry.name} is absent; the committed block carries it at ${entry.default}.`,
          variable: entry.name,
        },
      ];
    }
    if (value !== entry.default) {
      return [
        {
          kind: SettingsProblemKind.Drifted,
          message:
            `${entry.name}=${value} differs from the default ${entry.default} the registry ` +
            'declares; change the registry and the block together.',
          variable: entry.name,
        },
      ];
    }
    return [];
  });
