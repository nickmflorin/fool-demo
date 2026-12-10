import type { LocalVerificationAction } from '@tooling/monorepo/config/checks';
import { LocalVerificationActions } from '@tooling/monorepo/config/checks';
import type { ICheckSettings } from '@tooling/monorepo/model/checks';

/**
 * Defines where {@link startPolicyStatus} prints an action's policy and its usage error.
 */
export interface StartPolicyOutput {
  readonly error: (text: string) => void;
  readonly write: (text: string) => void;
}

/**
 * Defines the input of one run of the `start-policy` command.
 */
export interface StartPolicyStatusOptions {
  /**
   * The arguments that follow the command name, the first naming the action.
   */
  readonly args: readonly string[];
  readonly output: StartPolicyOutput;
  readonly settings: Pick<ICheckSettings, 'startPolicyOf'>;
}

const isLocalVerificationAction = (value: string): value is LocalVerificationAction =>
  LocalVerificationActions.some(action => action === value);

/**
 * Prints the local verification policy the settings resolve for the action the arguments name, or
 * the usage where they name no {@link LocalVerificationAction}.
 *
 * @returns {0 | 2} The exit status, `2` where the usage was printed.
 */
export const startPolicyStatus = ({ args, output, settings }: StartPolicyStatusOptions): 0 | 2 => {
  const name = args.at(0);
  if (name === undefined || !isLocalVerificationAction(name)) {
    const accepted = LocalVerificationActions.join(', ');
    output.error(`usage: start-policy <action>, where <action> is one of ${accepted}`);
    return 2;
  }
  output.write(settings.startPolicyOf(name));
  return 0;
};
