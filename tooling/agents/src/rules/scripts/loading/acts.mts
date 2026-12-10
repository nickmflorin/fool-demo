import { stringField } from '@tooling/lib/claude-hooks';
import { GovernedActs } from '@tooling/monorepo/config/governed-acts';
import type { TranscriptToolUse } from '@tooling/monorepo/model';

const EnvAssignment = /^[A-Za-z_][A-Za-z0-9_]*=/;
const Whitespace = /\s+/;
const SubcommandTools: ReadonlySet<string> = new Set(['gh', 'git', 'node', 'yarn']);

const isBash = (use: TranscriptToolUse): boolean => use.name === 'Bash';

const commandHeadOf = (command: string): string => {
  const words = command
    .trim()
    .split(Whitespace)
    .filter(word => !EnvAssignment.test(word));
  const head = words.at(0) ?? '';
  const subcommand = SubcommandTools.has(head)
    ? words.slice(1).find(word => !word.startsWith('-'))
    : undefined;
  return subcommand === undefined ? head : `${head} ${subcommand}`;
};

export const actsOf = (use: TranscriptToolUse): (readonly [family: string, name: string])[] => {
  const command = stringField(use.input, 'command') ?? '';
  const skill = stringField(use.input, 'skill');
  const agent = stringField(use.input, 'subagent_type');
  return [
    ['tool', use.name] as const,
    ...(isBash(use) ? [['bash', commandHeadOf(command)] as const] : []),
    ...(skill === undefined ? [] : [['skill', skill] as const]),
    ...(agent === undefined ? [] : [['agent', agent] as const]),
    ...GovernedActs.flatMap(act => (act.matches(use, command) ? [['act', act.name] as const] : [])),
  ];
};
