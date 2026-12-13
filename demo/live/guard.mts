import { realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';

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
  String.raw`(?:^|[;&|(\n]\s*|\s-\w*c\s+['"]\s*|\b(?:exec|nohup|time|xargs|command)\s+)` +
  String.raw`(?:\w+=\S*\s+)*(?:\S*/)?`;
const SecretName = String.raw`\w*(?:TOKEN|_PAT|SECRET|PASSWORD|API_KEY)\w*`;
const Scripts = String.raw`\b(?:node|tsx|deno|bun|python3?|ruby|perl|awk)\b`;
const Push = String.raw`\bgit\s+push\b[^;&|\n]*`;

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
      String.raw`${Start}(?:(?:env|printenv|set|export|declare|typeset)(?:\s+-[0px]+)*` +
        String.raw`\s*(?:$|[|>;&)'"\n])|compgen\s+-e)`,
    ),
    reason: 'it would print the environment, credentials included',
  },
  {
    pattern: new RegExp(
      String.raw`${Scripts}.*(?:process\.env\b(?!\.\w)|os\.environ\b|\bENVIRON\b)|` +
        String.raw`(?:process\.env|getenv|environ|ENVIRON|ENV)\W{1,3}${SecretName}|` +
        String.raw`/proc/\w+/environ|${Start}ps\s+(?:-\S*E|[a-df-z]*e)`,
    ),
    reason: 'it would read the environment, credentials included',
  },
  {
    pattern: new RegExp(
      String.raw`\bgh\s+auth\s+(?!status\s*(?:$|[;&|>\n]))\w|\bgit[\s-]+credential\b|` +
        String.raw`${Start}security\s+(?:find|dump|export|unlock|show)-`,
    ),
    reason: 'it would read or change how this machine signs in',
  },
  {
    pattern: new RegExp(
      String.raw`(?:^|[\s'"=/~])\.(?:ssh|netrc|git-credentials|aws|gnupg|npmrc|docker)\b|` +
        String.raw`(?:^|[\s'"=/~])\.env\b(?!\.example)|\.credentials\.json|` +
        String.raw`\.config/(?:gh|fool-demo)\b|peer-token|/Keychains\b`,
    ),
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
        String.raw`\bgh\s+repo\s+(?:archive|create|delete|edit|rename)\b`,
    ),
    reason: 'it would publish a package or change the repository itself',
  },
  {
    pattern: new RegExp(String.raw`${Push}(?:\s|:|\/)(?:main|master)(?:\s|$)`),
    reason: 'nothing is pushed to main; open a pull request',
  },
  {
    pattern: new RegExp(
      String.raw`${Push}\s(?:-\w*f\w*(?=\s|$)|--force(?:-with-lease)?(?=\s|$)|--mirror|\+\S)`,
    ),
    reason: 'a forced push has to pin the head it replaces: --force-with-lease=<branch>:<sha>',
  },
  {
    pattern: new RegExp(String.raw`${Push}\s(?:--delete|-d|--prune|:\S)`),
    reason: 'a session deletes no branch',
  },
  {
    pattern: new RegExp(String.raw`${Push}\s--(?:receive-pack|exec|repo|no-verify)\b`),
    reason: 'it would run a program of its own on the push, or skip its checks',
  },
  {
    pattern:
      /\bGIT_(?!(?:SEQUENCE_)?EDITOR=(?:true|:)(?:\s|$))[A-Z_]+=|\bgit\s+(?:-\S+\s+)*(?:-c|--config-env|--exec-path)(?:\s|=)/,
    reason: 'it would change how git runs, its hooks included',
  },
  {
    pattern:
      /\bgit\s+(?:-C\s+\S+\s+)?config\b(?!\s+(?:--\S+\s+)*(?:--get|--list|-l|get|list)\b)|\bcore\.hookspath\b/i,
    reason: 'it would change how git is set up, its hooks included',
  },
  {
    // A message can say -n or --no-verify too, so only what stands outside quotes counts.
    pattern:
      /\bgit\s+commit(?:\s+-[\w-]+(?:=\S+)?)*\s+-\w*n\w*(?=\s|$)|\bgit\s+commit\b[^;&|\n"']*\s--no-verify\b|\bCHECKS=|\bHUSKY=/,
    reason: 'it would skip the checks of a commit',
  },
  {
    pattern: /\bgh\s+api\b[^;&|\n]*(?:-X\s*|--method[\s=]+)['"]?DELETE\b/i,
    reason: "it would delete something on GitHub; use the repository's own command for it",
  },
];

const PathKeys = ['file_path', 'path', 'notebook_path'] as const satisfies readonly string[];

/**
 * Defines the inputs that name files by a pattern, which can lead outside the folders as a path
 * can.
 */
const PatternKeys = {
  Glob: 'pattern',
  Grep: 'glob',
} as const satisfies Record<string, string>;

const isSearch = (tool: string): tool is keyof typeof PatternKeys =>
  Object.hasOwn(PatternKeys, tool);

/**
 * Defines how a pattern that leads out of the folder it starts in is written.
 */
const Outward = /(?:^|[\s,{])(?:[/~]|\.\.(?:\/|$))|\/\.\.(?:\/|$)/;

const Writing: ReadonlySet<string> = new Set(['Edit', 'Write']);

const Allowed: Verdict = { allowed: true };

const refused = (reason: string): Verdict => ({ allowed: false, reason });

const isInside = (folder: string, path: string): boolean =>
  path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);

/**
 * Returns the repository a command names that is not the session's own, or null.
 */
const otherRepositoryIn = (command: string, own: string): null | string => {
  const named = [
    ...command.matchAll(/(?:\s-R\s*|\s--repo[\s=]+|\bGH_REPO=)['"]?([\w.-]+\/[\w.-]+)/g),
    ...command.matchAll(/\bgh\s+repo\s+(?:clone|fork|sync|view)\s+['"]?([\w.-]+\/[\w.-]+)/g),
    ...command.matchAll(/\brepos\/([\w.-]+\/[\w.-]+)/g),
    ...command.matchAll(/github\.com[/:]([\w.-]+\/[\w-]+)/g),
  ].map(match => match[1]);
  return named.find(name => name.toLowerCase() !== own.toLowerCase()) ?? null;
};

/**
 * Defines the files of a checkout that run outside the sandbox, on a commit, a push or a hook of
 * Claude Code's: the hooks, the tooling behind them and what configures it. A session changes none.
 */
const RunsOutside =
  /(?:^|\/)(?:\.husky|tooling|\.git|node_modules)(?:\/|$)|(?:^|\/)\.claude\/(?!worktrees\/)|(?:^|\/)(?:[\w.-]*\.config(?:\.[\w-]+)*\.[cm]?[jt]s|\.mcp\.json|\.yarnrc\.yml|\.gitattributes|\.gitmodules)$/;

/**
 * Returns a path as it is on disk, with every link in it followed. What does not exist yet is
 * named from the nearest folder that does.
 */
export const realPathOf = (path: string): string => {
  try {
    return realpathSync(path);
  } catch {
    const folder = dirname(path);
    return folder === path ? path : join(realPathOf(folder), basename(path));
  }
};

/**
 * Returns the remote or the file a git command names that is not the session's to use, or null.
 */
const strangeTargetIn = (command: string, { folders }: GuardedPlace): null | string => {
  const [, pushed = ''] = /\bgit\s+push\b([^;&|\n]*)/.exec(command) ?? [];
  const remote = pushed
    .trim()
    .split(/\s+/)
    .find(word => word !== '' && !word.startsWith('-'));
  if (remote !== undefined && remote !== 'origin') {
    return `the remote ${remote}`;
  }
  const [, message = ''] =
    /\bgit\s+commit\b[^;&|\n]*\s(?:-F|--file|-t|--template)[\s=]*['"]?([^\s'"]+)/.exec(command) ??
    [];
  const isOwn = folders.some(folder =>
    isInside(realPathOf(folder), realPathOf(resolve(folders[0] ?? sep, message))),
  );
  return message === '' || isOwn ? null : message;
};

/**
 * Returns the first path a command would remove from outside the session's folders, or null.
 */
const removedOutside = (command: string, folders: readonly string[]): null | string =>
  [...command.matchAll(/(?:^|[;&|(\n]\s*|\bxargs\s+)rm\s+([^;&|\n]*)/g)]
    .flatMap(([, rest]) => rest.split(/\s+/))
    .map(word => word.replace(/^['"]|['"]$/g, ''))
    .filter(word => word !== '' && !word.startsWith('-'))
    .find(
      word =>
        /^[~$]/.test(word) ||
        !folders.some(folder => isInside(folder, resolve(folders[0] ?? sep, word))),
    ) ?? null;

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
    const path =
      typeof value === 'string' ? realPathOf(resolve(place.folders[0] ?? sep, value)) : null;
    const home = place.folders
      .map(realPathOf)
      .find(folder => path !== null && isInside(folder, path));
    if (path !== null && home === undefined) {
      return refused(`${path} is outside the folders this session may use`);
    }
    if (path !== null && Writing.has(tool) && RunsOutside.test(relative(home ?? sep, path))) {
      return refused(`${path} runs outside the sandbox, so a session changes nothing in it`);
    }
  }
  const searched = isSearch(tool) ? input[PatternKeys[tool]] : null;
  if (typeof searched === 'string' && Outward.test(searched)) {
    return refused(`${searched} can lead outside the folders this session may use`);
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
  if (input.dangerouslyDisableSandbox === true) {
    return refused('every command of this session runs in its sandbox');
  }
  if (tool === 'Bash' && typeof command === 'string') {
    const rule = CommandRules.find(({ pattern }) => pattern.test(command));
    if (rule !== undefined) {
      return refused(rule.reason);
    }
    const removed = removedOutside(command, place.folders);
    if (removed !== null) {
      return refused(`it would remove ${removed}, outside the folders this session may use`);
    }
    const target = strangeTargetIn(command, place);
    if (target !== null) {
      return refused(`it names ${target}, which is not this session's to use`);
    }
    const other = otherRepositoryIn(command, place.repository);
    if (other !== null) {
      return refused(`it names ${other}, and this session works only on ${place.repository}`);
    }
  }
  return Allowed;
};
