/**
 * Publishes the local-development surface: the helper every workspace's 'eslint.config.format.mjs'
 * imports to build its format-only configuration.
 *
 * The tier helpers are reached through the './dev/tier-config' subpath instead, because only the
 * check runner and the `--scope` listing read them and neither is a workspace configuration.
 */
export { toFormatOnlyConfig } from './fast-formatting.mjs';
