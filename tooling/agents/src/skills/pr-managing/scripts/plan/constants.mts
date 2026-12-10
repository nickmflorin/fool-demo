/**
 * Defines a `--plan` entry, which names a pull request and the plan file the rule bundler wrote for
 * it.
 */
export const PlanEntryPattern = /^(?<number>[1-9]\d*):(?<path>.+)$/u;

/**
 * Defines the character that separates the `<number>:<operation>[@<baseHead>]` unit key of a
 * `--running` entry from its ISO start time.
 *
 * An ISO time holds `:` and `+`, so the separator is a character no time contains.
 */
export const RunningStartSeparator = '=';

/**
 * Defines a `--stack` entry, written `<lower>:<upper>`, which names a pull request and the pull
 * request stacked directly on it.
 */
export const StackEntryPattern = /^(?<lower>[1-9]\d*):(?<upper>[1-9]\d*)$/u;
