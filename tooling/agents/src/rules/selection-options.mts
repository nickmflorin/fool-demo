import { commaList, InvalidArgumentError } from '@larder/node-lib/cli';

/**
 * Defines the flags that narrow which review rules a command loads.
 */
export const SelectionFlag = Object.freeze({
  Exclude: '--exclude',
  Include: '--include',
  Preset: '--preset',
} as const);

export type SelectionFlag = (typeof SelectionFlag)[keyof typeof SelectionFlag];

/**
 * Defines what a selection flag collects across the command line: the names its one occurrence
 * lists, or a mark that the flag was given more than once.
 */
export type SelectionOperand =
  | { readonly isRepeated: false; readonly names: readonly string[] }
  | { readonly isRepeated: true; readonly names?: never };

/**
 * Defines the outcome of reading a selection flag's names: the names, absent where the flag was not
 * given, or the refusal of a flag repeated or given an empty list.
 */
export type SelectionNamesRead =
  | { readonly error: string; readonly names?: never }
  | { readonly error?: never; readonly names: readonly string[] | undefined };

/**
 * Defines the help text of each selection flag.
 */
export const SelectionOptionDescriptions = Object.freeze({
  [SelectionFlag.Exclude]: 'drop the rules these comma-separated classification tags select',
  [SelectionFlag.Include]: 'load only the rules these comma-separated classification tags select',
  [SelectionFlag.Preset]: 'apply these comma-separated presets of pr-workflow.config.mts',
} as const satisfies Record<SelectionFlag, string>);

/**
 * Collects one occurrence of a selection flag into its operand, marking the operand repeated where
 * the flag was already given.
 *
 * @throws {InvalidArgumentError} Where the value is another flag rather than a list.
 */
export const selectionOperandOf = (
  value: string,
  previous: SelectionOperand | undefined,
): SelectionOperand => {
  if (value.startsWith('-')) {
    throw new InvalidArgumentError('It takes a comma-separated list, and a flag was given.');
  }
  return previous === undefined
    ? { isRepeated: false, names: commaList(value) }
    : { isRepeated: true };
};

/**
 * Reads the names a selection flag was given, refusing a flag named more than once or given an
 * empty list.
 */
export const selectionNamesOf = (
  flag: SelectionFlag,
  operand: SelectionOperand | undefined,
): SelectionNamesRead => {
  if (operand === undefined) {
    return { names: undefined };
  }
  if (operand.isRepeated) {
    return { error: `${flag} takes one comma-separated list, and is named once.` };
  }
  if (operand.names.length === 0) {
    return { error: `${flag} takes one comma-separated list, and it is empty.` };
  }
  return { names: operand.names };
};
