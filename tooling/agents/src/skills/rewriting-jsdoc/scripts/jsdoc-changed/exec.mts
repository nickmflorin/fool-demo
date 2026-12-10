#!/usr/bin/env node
/**
 * Checks every JSDoc block the branch changed against the shape its declaration's leaf takes, and
 * fails on any finding.
 *
 * Arguments:
 * - `--base <ref>`: measures the branch from that ref, in place of the branch its pull request
 *   targets, or `origin/main` where no pull request answers.
 *
 * @example
 * yarn jsdoc:changed
 *
 * @example
 * yarn workspace @tooling/agents jsdoc:changed --base origin/main
 */

import { Repository } from '@tooling/monorepo/model';

import { jsdocChanged } from './changed.mts';

process.exitCode = jsdocChanged(process.argv.slice(2), Repository.current());
