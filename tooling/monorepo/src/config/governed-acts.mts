import type { TranscriptToolUse } from '../model/claude/session-transcript.mts';

export interface GovernedAct {
  readonly matches: (use: TranscriptToolUse, command: string) => boolean;
  readonly name: string;
}

const CommitOrPush = /\bgit\b[^|;&]*\b(?:commit|push)\b/;
const WorktreeAdd = /\bgit\b[^|;&]*\bworktree add\b/;
const BranchMove = /\bgit\b[^|;&]*\b(?:checkout|switch|rebase|merge|cherry-pick)\b/;
const PullRequestTool = /create_pull_request|update_pull_request/;
const PullRequestCommand = /\bgh pr (?:create|edit)\b/;
const CheckerCommand =
  /\b(?:yarn[^|;&]*\b(?:lint|test|typecheck|eslint)|tsc\b|eslint\b|vitest|jest)/;
const ShellReadCommand = /(?:^|[|;&]\s*)(?:rg|grep|cat|head|tail|sed|find)\b/;
const WriteTools: ReadonlySet<string> = new Set(['Edit', 'MultiEdit', 'Write']);

const isBash = (use: TranscriptToolUse): boolean => use.name === 'Bash';

export const GovernedActs: readonly GovernedAct[] = [
  {
    matches: (use, command) => isBash(use) && CommitOrPush.test(command),
    name: 'git commit or push',
  },
  {
    matches: (use, command) =>
      use.name === 'EnterWorktree' || (isBash(use) && WorktreeAdd.test(command)),
    name: 'worktree add or EnterWorktree',
  },
  {
    matches: (use, command) => isBash(use) && BranchMove.test(command),
    name: 'branch switch, rebase or merge',
  },
  {
    matches: (use, command) =>
      PullRequestTool.test(use.name) || (isBash(use) && PullRequestCommand.test(command)),
    name: 'pull request created or updated',
  },
  {
    matches: (use, command) => isBash(use) && CheckerCommand.test(command),
    name: 'checker run',
  },
  { matches: use => use.name === 'Agent' || use.name === 'Task', name: 'agent dispatched' },
  { matches: use => use.name === 'Skill', name: 'skill invoked' },
  { matches: use => WriteTools.has(use.name), name: 'any write or edit' },
  { matches: use => isBash(use), name: 'any bash call' },
  {
    matches: (use, command) => isBash(use) && ShellReadCommand.test(command),
    name: 'shell search or read',
  },
];
