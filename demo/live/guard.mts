import { resolve, sep } from 'node:path';

/**
 * Describes where a live session may work, which every call it makes is judged against.
 */
export interface GuardedPlace {
  /**
   * The agents the session has launched, the only ones it may message.
   */
  agents: ReadonlySet<string>;
  /**
   * The directories it may read and write, its checkout first: relative paths start there.
   */
  folders: readonly string[];
  /**
   * The one GitHub repository it may name, as owner/name.
   */
  repository: string;
}

export type Verdict = { allowed: false; reason: string } | { allowed: true };

/**
 * Defines what a live session may do without anyone pressing a key, by tool. A tool that is not
 * here is refused. `ask` goes to the developer.
 */
export const ToolPolicy: Readonly<Partial<Record<string, 'allow' | 'ask'>>> = {
  Agent: 'allow',
  AskUserQuestion: 'ask',
  Bash: 'allow',
  Edit: 'allow',
  EnterWorktree: 'allow',
  ExitWorktree: 'allow',
  Glob: 'allow',
  Grep: 'allow',
  LSP: 'allow',
  'mcp__eslint__lint-files': 'allow',
  mcp__github__create_pull_request: 'allow',
  mcp__github__get_me: 'allow',
  mcp__github__issue_read: 'allow',
  mcp__github__issue_write: 'allow',
  mcp__github__list_issues: 'allow',
  mcp__github__list_pull_requests: 'allow',
  mcp__github__merge_pull_request: 'allow',
  mcp__github__pull_request_read: 'allow',
  mcp__github__update_pull_request: 'allow',
  Read: 'allow',
  SendMessage: 'allow',
  Skill: 'allow',
  TaskCreate: 'allow',
  TaskGet: 'allow',
  TaskList: 'allow',
  TaskStop: 'allow',
  TaskUpdate: 'allow',
  ToolSearch: 'allow',
  Write: 'allow',
};

/**
 * Describes commands a live session never runs, with the reason Claude is given.
 */
interface CommandRule {
  pattern: RegExp;
  reason: string;
}

const Start =
  String.raw`(?:^|[;&|(\n]\s*|\b(?:exec|nohup|time|xargs|command)\s+)` +
  String.raw`(?:\w+=\S*\s+)*(?:\S*/)?`;
const SecretName = String.raw`\w*(?:TOKEN|_PAT|SECRET|PASSWORD|API_KEY)\w*`;

/**
 * Defines the commands a live session never runs. They are a second line behind the sandbox the
 * session runs in, not a wall: a shell can spell the same command in ways no pattern lists.
 */
export const CommandRules: readonly CommandRule[] = [
  {
    pattern: new RegExp(`${Start}claude(?:\\s|$)`),
    reason: 'it would start another Claude session, outside this one and its limit',
  },
  {
    pattern: new RegExp(String.raw`\$\{?${SecretName}\b|\bprintenv\s+(?:-\S+\s+)*${SecretName}\b`),
    reason: 'it would print a credential',
  },
  {
    pattern: new RegExp(
      String.raw`${Start}(?:(?:env|printenv|set)\s*(?:$|[|>;&\n])|export\s+-p|declare\s+-[px])`,
    ),
    reason: 'it would print the environment, credentials included',
  },
  {
    pattern: /\bprocess\.env\b(?!\.\w)|\bos\.environ\b|\/proc\/\w+\/environ|\bps\s+(?:-\S*)?e\w*ww/,
    reason: 'it would read the environment, credentials included',
  },
  {
    pattern:
      /\bgh\s+auth\s+(?:token|login|logout|refresh|switch|setup-git)\b|\bgh\s+auth\s+status\b.*--show-token|\bgit\s+credential\b|\bsecurity\s+find-/,
    reason: 'it would read or change how this machine signs in',
  },
  {
    pattern:
      /(?:^|[\s'"=/~])\.(?:ssh|netrc|git-credentials|aws|gnupg)\b|\.config\/(?:gh|fool-demo)\b|peer-token/,
    reason: 'it names a file that holds credentials',
  },
  {
    pattern: new RegExp(`${Start}(?:curl|wget|nc|telnet|ssh|scp|sftp|rsync)\\s`),
    reason: 'it would reach the network by itself; use gh or git',
  },
  {
    pattern: new RegExp(`${Start}(?:sudo|osascript|open|launchctl|crontab|pbcopy)(?:\\s|$)`),
    reason: 'it would act on this machine outside the checkout',
  },
  {
    pattern: new RegExp(
      String.raw`${Start}(?:npm|yarn)\s+(?:npm\s+)?publish\b|` +
        String.raw`\bgh\s+repo\s+(?:delete|edit|rename|archive)\b`,
    ),
    reason: 'it would publish a package or change the repository itself',
  },
  {
    pattern: /\bgit\s+push\b[^;&|\n]*(?:\s|:|\/)(?:main|master)(?:\s|$)/,
    reason: 'nothing is pushed to main; open a pull request',
  },
];

const PathKeys = ['file_path', 'path', 'notebook_path'] as const satisfies readonly string[];

const Allowed: Verdict = { allowed: true };

const refused = (reason: string): Verdict => ({ allowed: false, reason });

const isInside = (folder: string, path: string): boolean =>
  path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/**
 * Returns the repository a command names that is not the session's own, or null.
 */
const otherRepositoryIn = (command: string, own: string): null | string => {
  const named = [
    ...command.matchAll(/(?:\s-R|\s--repo)[\s=]+['"]?([\w.-]+\/[\w.-]+)/g),
    ...command.matchAll(/\brepos\/([\w.-]+\/[\w.-]+)/g),
    ...command.matchAll(/github\.com[/:]([\w.-]+\/[\w-]+)/g),
  ].map(match => match[1]);
  return named.find(name => name.toLowerCase() !== own.toLowerCase()) ?? null;
};

/**
 * Judges one tool call of a live session, an agent's of its own included.
 */
export const judgeCall = (
  tool: string,
  { command, owner, repo, to, ...input }: Readonly<Record<string, unknown>>,
  place: GuardedPlace,
): Verdict => {
  if (ToolPolicy[tool] === undefined) {
    return refused(`${tool} is not a tool this session may use`);
  }
  for (const key of PathKeys) {
    const value = input[key];
    const path = typeof value === 'string' ? resolve(place.folders[0] ?? sep, value) : null;
    if (path !== null && !place.folders.some(folder => isInside(folder, path))) {
      return refused(`${path} is outside the folders this session may use`);
    }
  }
  if (typeof owner === 'string' && typeof repo === 'string') {
    const named = `${owner}/${repo}`;
    if (named.toLowerCase() !== place.repository.toLowerCase()) {
      return refused(`it names ${named}, and this session works only on ${place.repository}`);
    }
  }
  if (tool === 'SendMessage' && (typeof to !== 'string' || !place.agents.has(to))) {
    return refused('it may message only the agents it launched');
  }
  if (tool === 'Bash' && typeof command === 'string') {
    const rule = CommandRules.find(({ pattern }) => pattern.test(command));
    if (rule !== undefined) {
      return refused(rule.reason);
    }
    const other = otherRepositoryIn(command, place.repository);
    if (other !== null) {
      return refused(`it names ${other}, and this session works only on ${place.repository}`);
    }
  }
  return Allowed;
};
