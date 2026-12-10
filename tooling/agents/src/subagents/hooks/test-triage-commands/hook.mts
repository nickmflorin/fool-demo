import type { Hook } from '@tooling/lib/claude-hooks';
import { denial, field, stringField } from '@tooling/lib/claude-hooks';

import { reasonFor } from '../../read-only.mts';

/**
 * Defines the one command beyond a read the triage agent may run: a workspace's `test` script over
 * a single spec file, named by a relative path with no parent segment.
 *
 * The suite runs uncached and without coverage, so a run reports on the one file and on nothing a
 * coverage bar or a ledger would record as a pass.
 */
const SpecRun =
  /^yarn workspace (@?[\w.-]+(?:\/[\w.-]+)?) test ((?!\.\.?\/)(?:[\w.@-]+\/)*[\w.@-]+\.(?:spec|test)\.[cm]?[jt]sx?)$/;

const Route =
  'The triage agent reads, and runs only the one failing spec it was handed, alone: `yarn ' +
  'workspace <workspace> test <path/to/the.test.mts>`, with no other argument and no other ' +
  'statement in the command. The agent file is .claude/agents/test-failure-triage.md.';

/**
 * Checks whether a command is the single spec run the triage agent may make.
 *
 * @param {string} command The Bash command, as the payload carries it.
 *
 * @returns {boolean} Whether the command runs one spec file of one workspace and nothing else.
 */
export const isSpecRun = (command: string): boolean => {
  const path = SpecRun.exec(command.trim())?.at(2);
  return path !== undefined && !path.split('/').includes('..');
};

/**
 * Denies a Bash command that is neither a read nor the one spec run, and answers nothing otherwise.
 *
 * A payload the runner could not parse arrives as null and is denied, because the harness lets a
 * call through when its hook gives no answer, so a guard that answered nothing here would open on
 * exactly the input it could not read.
 */
export const hook: Hook = payload => {
  if (payload === null) {
    return denial('test-triage-commands: refused a call whose payload could not be read.');
  }
  if (field(payload, 'tool_name') !== 'Bash') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command');
  if (command === undefined || isSpecRun(command)) {
    return null;
  }
  const reason = reasonFor(command);
  return reason === null ? null : denial(`test-triage-commands: ${reason} ${Route}`);
};
