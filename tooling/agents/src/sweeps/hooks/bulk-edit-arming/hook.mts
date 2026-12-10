import type { Hook } from '@tooling/lib/claude-hooks';
import { advice, approvalPrompt, field, stringField } from '@tooling/lib/claude-hooks';
import { statementsOf } from '@tooling/lib/shell';
import { BulkEditMarkerLifetimeHours } from '@tooling/monorepo/config/bulk-edit';

const ArmingStatement = new RegExp(
  String.raw`^\s*(?:(?:yarn|npx)\s+(?:workspace\s+\S+\s+)?(?:run\s+|exec\s+)?bulk-edit|` +
    String.raw`node\s+(?:\S+/)?sweeps/scripts/bulk-edit/exec\.mts)\s+(prose|code)(?:\s|$)`,
);

/**
 * Resolves the profile a command arms bulk edit mode with, or null where none of its statements
 * runs the `bulk-edit` script with `prose` or `code`.
 */
export const armedProfileOf = (command: string): null | string => {
  for (const statement of statementsOf(command)) {
    const profile = ArmingStatement.exec(statement)?.at(1);
    if (profile !== undefined) {
      return profile;
    }
  }
  return null;
};

const reasonFor = (profile: string): string =>
  `bulk-edit-arming: this command sets the bulk edit mode of this checkout to ${profile}, which ` +
  'skips the check runner and the write-scope reminder for every session in it until ' +
  `\`bulk-edit off\` or ${String(BulkEditMarkerLifetimeHours)} hours pass. Approve it only if ` +
  `you asked for a ${profile} sweep.`;

export const hook: Hook = (payload, context) => {
  if (context.mode === 'off') {
    return null;
  }
  const command = stringField(field(payload, 'tool_input'), 'command');
  const profile = command === undefined ? null : armedProfileOf(command);
  if (profile === null) {
    return null;
  }
  return context.mode === 'ask' ? approvalPrompt(reasonFor(profile)) : advice(reasonFor(profile));
};
