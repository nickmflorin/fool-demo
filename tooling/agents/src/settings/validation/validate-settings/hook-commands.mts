import { existsSync } from 'node:fs';
import { join } from 'node:path';

import type { IHookRegistration } from '@tooling/monorepo/model';

/**
 * Defines the three ways a hook registration can be wrong:
 *
 * 1. **`absent`**: a registration naming a script this checkout does not carry
 * 2. **`unknown-hook`**: a registration that hands the hook runner an identifier the hook registry
 *    does not declare
 * 3. **`unresolved`**: a registration written in a shape that does not resolve the checkout, guard
 *    the script or preserve its exit code
 */
export const HookProblemKind = Object.freeze({
  Absent: 'absent',
  UnknownHook: 'unknown-hook',
  Unresolved: 'unresolved',
} as const);

export type HookProblemKind = (typeof HookProblemKind)[keyof typeof HookProblemKind];

export interface HookProblem {
  readonly command: string;
  readonly kind: HookProblemKind;
  readonly message: string;
}

/**
 * Checks every registration against the shape, and every script it names against the checkout.
 *
 * @param {readonly IHookRegistration[]} registrations The registrations a settings file declares.
 * @param {string} root The checkout the scripts are resolved against.
 *
 * @returns {HookProblem[]} Every misshapen or absent registration; empty when they are sound.
 */
export const validateHooks = (
  registrations: readonly IHookRegistration[],
  root: string,
): HookProblem[] =>
  registrations.flatMap((registration): HookProblem[] => {
    if (!registration.isResolvedShape || registration.script === null) {
      return [
        {
          command: registration.command,
          kind: HookProblemKind.Unresolved,
          message:
            'the registration does not resolve the checkout from git, guard the script with [ -f ' +
            '"$h" ] and exec it. Copy the shape the other registrations use; ' +
            'docs/wiki/reference/ai/settings/hooks/registration-shape.md says what each part ' +
            'of it buys.',
        },
      ];
    }
    if (registration.runsHookRunner && registration.registryEntry === null) {
      return [
        {
          command: registration.command,
          kind: HookProblemKind.UnknownHook,
          message:
            `"${registration.hook ?? ''}" is not a hook the registry declares, and the runner ` +
            'takes only those.',
        },
      ];
    }
    return existsSync(join(root, registration.script))
      ? []
      : [
          {
            command: registration.command,
            kind: HookProblemKind.Absent,
            message: `${registration.script} is registered and this checkout does not carry it.`,
          },
        ];
  });
