import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

import { z } from 'zod';

import type { SpokenMessage, StreamMessage, ToolResult, ToolUse } from './stream.mts';
import type { CheckName, RunEventBody, Source } from '../mission-control/src/events.ts';

import { topicOf } from '../mission-control/src/tree.ts';

import { LiveDirectory } from './checkout.mts';
import { changeOf, GuardrailView } from './guardrail-view.mts';
import { heldWriteIn, turnedBackIn } from './hook-notices.mts';
import { readStreamMessage } from './stream.mts';
import { plain, shortHashes } from './text.mts';

/**
 * Describes one event a session's stream is told as, and where it comes from.
 */
export interface Told {
  body: RunEventBody;
  source: Source;
}

type Model = 'haiku' | 'opus' | 'sonnet';

interface Line {
  /**
   * What an edit changes, where the line is a write.
   */
  change?: ReturnType<typeof changeOf>;
  /**
   * Tells how a commit ended, where the line is one.
   */
  committed?: (text: string) => void;
  detail: string;
  /**
   * The file a write is to, where the line is one.
   */
  file: null | string;
  id: string;
  /**
   * How many lines a write puts in its file.
   */
  lines: number;
  /**
   * The node whose work it shows.
   */
  node: string;
  tool: string;
}

interface RunningAgent {
  /**
   * True once it has written a file, so its stop checks something.
   */
  hasWritten: boolean;
  /**
   * Its line in the conversation, or null for an agent another agent launched.
   */
  line: Line | null;
  /**
   * The skill that runs as this agent and ends with it, or null for an agent of its own.
   */
  skill: null | Skill;
}

interface Skill {
  id: string;
  line: Line;
  name: string;
}

const AnswerSchema = z.object({
  hookSpecificOutput: z.object({ additionalContext: z.string().optional() }).optional(),
  reason: z.string().optional(),
  systemMessage: z.string().optional(),
});

const parsed = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/**
 * Defines the agents one skill alone launches, by the skill.
 */
const AgentHomes = new Map([
  ['design-writer', 'docs-writing-plan'],
  ['prose-writer', 'ai-sweeping-doc-debt'],
]);

/**
 * Defines the skills that are each one step of an issue's work, over once the next step starts.
 */
const WorkSkills = new Set([
  'ai-sweeping-doc-debt',
  'docs-revising-plan',
  'docs-writing-plan',
  'issue-planning',
]);

/**
 * Defines the review Claude Code has built in.
 */
const BuiltInReview = 'code-review';

/**
 * Defines where the repository's rules are.
 */
const Library = fileURLToPath(new URL('../../.rule-library/', import.meta.url));

const textAt = (path: string): null | string => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

/**
 * Defines where a session's clone and its worktrees are on this machine, which no one else has.
 */
const Checkouts = new RegExp(
  `${LiveDirectory.replaceAll('.', '\\.')}/[\\w-]+/[\\w-]+(?:/\\.claude/worktrees/[\\w.-]+)?`,
  'g',
);

/**
 * Returns a text with the paths in it as the repository names them, and the home directory as a
 * shell does. A git command on the checkout is one on the repository, which is where it runs.
 */
export const withoutPaths = (text: string): string =>
  text
    .replaceAll(new RegExp(`\\bgit -C (["']?)${Checkouts.source}\\1(?=\\s)`, 'g'), 'git')
    // A worktree named whole comes first, or what is left of it would read as a folder in it.
    .replaceAll(new RegExp(`${Checkouts.source}(?![\\w/-])`, 'g'), 'the repository')
    .replaceAll(new RegExp(`${Checkouts.source}/`, 'g'), '')
    .replaceAll(homedir(), '~');

const DetailLength = 160;
const RuleFile = /\.rule-(?:library|cards)\/(.+)\.md$/;

/**
 * Defines what makes a command a commit.
 */
const CommitCommand = /\bgit\s+(?:-\S+\s+)*commit\b/;

/**
 * Defines the line of a conversation each of Claude's tools is told on, by the input that says
 * what it did. A tool that is not here has no line.
 */
const DetailKeys = {
  Bash: ['description', 'command'],
  Edit: ['file_path'],
  EnterWorktree: ['name', 'path'],
  Glob: ['pattern'],
  Grep: ['pattern'],
  Read: ['file_path'],
  Write: ['file_path'],
} as const satisfies Record<string, readonly string[]>;

const hasLine = (tool: string): tool is keyof typeof DetailKeys => Object.hasOwn(DetailKeys, tool);

const shortened = (text: string): string => {
  const line = plain(withoutPaths(text)).split('\n', 1).join('').trim();
  return line.length > DetailLength ? `${line.slice(0, DetailLength - 1)}…` : line;
};

/**
 * Defines why a session stopped before its turn was over, by the stream's name for it.
 */
const StopReasons: Readonly<Partial<Record<string, string>>> = {
  error_max_budget_usd: 'I reached the limit set for this session',
  error_max_turns: 'I reached the most steps allowed for one turn',
};

const WriteTools = { Edit: 'new_string', Write: 'content' } as const;

const isWriteTool = (tool: string): tool is keyof typeof WriteTools =>
  Object.hasOwn(WriteTools, tool);

const textIn = (value: unknown): string => (typeof value === 'string' ? value : '');

const linesOf = (input: Readonly<Record<string, unknown>>): number => {
  const text = Object.values(WriteTools)
    .map(key => input[key])
    .find(value => typeof value === 'string');
  return typeof text === 'string' ? text.split('\n').length : 0;
};

/**
 * Returns a rule's title as the library has it, or its name as words where the library has no such
 * rule.
 */
const titleOf = (rule: string): string =>
  /^# (.+)$/m.exec(textIn(textAt(join(Library, `${rule}.md`))))?.at(1) ??
  basename(rule)
    .replaceAll('-', ' ')
    .replace(/\b[a-z]/g, letter => letter.toUpperCase());

/**
 * Returns the text of a tool's result, which is a string or a list of blocks.
 */
const textOf = (content: unknown): string => {
  if (typeof content === 'string') {
    return content;
  }
  return Array.isArray(content)
    ? content
        .map((block: unknown) =>
          typeof block === 'object' && block !== null && 'text' in block ? String(block.text) : '',
        )
        .join('\n')
    : '';
};

/**
 * Returns the line of a failed call's text that says why, past the wrapping around it.
 */
const reasonOf = (text: string): string =>
  shortened(
    text
      .replace(/<\/?tool_use_error>/g, '')
      .replace(/^(?:PreToolUse:\w+ hook error|Error): /, '')
      .split('\n')
      .find(line => /[a-z]/i.test(line) && !/^Exit code \d+$/.test(line.trim())) ?? '',
  );

/**
 * Returns the words of a hook's answer, which is JSON with the text in it, or the text alone.
 */
const wordsOf = (stdout: string): string => {
  const { data } = AnswerSchema.safeParse(parsed(stdout));
  return data === undefined
    ? stdout
    : [data.reason, data.systemMessage, data.hookSpecificOutput?.additionalContext]
        .filter(text => text !== undefined)
        .join('\n');
};

/**
 * Defines which side of an agent's stream its hooks speak on.
 */
const IsHarness = { assistant: false, user: true } as const;

const FinishedAs = { done: 'completed', failed: 'failed' } as const;

/**
 * Defines how a text names an issue or a pull request.
 */
const Named = {
  issue: /\bissue\s+#?(\d+)/gi,
  'pull request': /\b(?:PR|pull request):?\s+#?(\d+)/gi,
} as const;

/**
 * Returns the one number a text names, or null where it names none or several.
 */
const onlyNumberIn = (pattern: RegExp, text: string): null | number => {
  const numbers = new Set([...text.matchAll(pattern)].map(match => Number(match.at(1))));
  return numbers.size === 1 ? Math.max(...numbers) : null;
};

/**
 * Defines what each tool of the repository's commit hook checks, by the name it prints it under.
 */
const HookChecks = {
  cspell: 'spelling',
  eslint: 'lint',
  'eslint-typed': 'lint',
  jsdoc: 'rules',
  prettier: 'format',
  'rule-diff': 'rules',
  test: 'tests',
  typecheck: 'types',
} as const satisfies Record<string, CheckName>;

/**
 * Defines what is checked at the end of every turn that wrote code, by the tool that checks it.
 */
const StopChecks = [
  ['lint', 'eslint'],
  ['spelling', 'cspell'],
] as const satisfies readonly (readonly [CheckName, string])[];

const isHookCheck = (tool: string): tool is keyof typeof HookChecks =>
  Object.hasOwn(HookChecks, tool);

/**
 * Returns the checks a commit ran, as its hook reports them, with how many problems each found.
 */
const checksIn = (text: string): { check: CheckName; problems: number }[] => {
  const timings = /^check-runner timings: (.+)$/m.exec(text)?.at(1) ?? '';
  const problems = new Map<CheckName, number>();
  for (const [, tool] of timings.matchAll(/([\w-]+) [\d.]+s/g)) {
    if (isHookCheck(tool)) {
      const found = new RegExp(`^${tool}: (\\d+) finding`, 'm').exec(text)?.at(1) ?? '0';
      const check = HookChecks[tool];
      problems.set(check, (problems.get(check) ?? 0) + Number(found));
    }
  }
  return [...problems].map(([check, count]) => ({ check, problems: count }));
};

/**
 * Tells one developer's live session as the events a simulated one emits: the conversation, the
 * work tree and whose move it is. It only translates, so a recorded stream gives the same events
 * as the session it was recorded from.
 */
export class SessionView {
  /**
   * The agents running now, which are the only ones the session may message.
   */
  public get agents(): ReadonlySet<string> {
    return new Set(this.#agents.keys());
  }
  readonly #agents = new Map<string, RunningAgent>();
  /**
   * What each agent was launched with, by the call that launched it.
   */
  readonly #briefs = new Map<string, string>();
  readonly #checkout: string;
  #depths = new Map<string, number>();
  readonly #developer: string;
  readonly #guardrails: GuardrailView;
  /**
   * Who wrote code since the last end of a turn, or null where nobody did.
   */
  #lastWriter: null | string = null;
  /**
   * The lines waiting on a tool's result, by the tool call's id.
   */
  readonly #lines = new Map<string, Line>();
  /**
   * The model the session and every agent under it runs on, whatever a launch asked for.
   */
  readonly #model: Model;
  readonly #name: string;
  readonly #root: string;
  /**
   * The rules each node has read, by topic.
   */
  readonly #rules = new Map<string, Record<string, string[]>>();
  /**
   * The skills in use, the one used last at the end.
   */
  #skills: Skill[] = [];
  #told: Told[] = [];
  #turn: 'working' | 'yours' | null = null;
  /**
   * True once Claude has ended a turn with no agent running. Where one still is, Claude takes its
   * report up by itself, so the turn is not over until it ends one after that.
   */
  #turnOver = true;

  private constructor(developer: { id: string; name: string }, checkout: string, model: Model) {
    this.#checkout = checkout;
    this.#model = model;
    this.#developer = developer.id;
    this.#name = developer.name;
    this.#root = `${developer.id}/orchestrator`;
    this.#guardrails = GuardrailView.of(developer.id, body => {
      this.#tell(body);
    });
  }

  public static of(
    developer: { id: string; name: string },
    { checkout, model }: { checkout: string; model: Model },
  ): SessionView {
    return new SessionView(developer, checkout, model);
  }

  /**
   * Tells what the demo passed on to the session, which takes it up as it would the developer's
   * words.
   */
  public notice(note: string): Told[] {
    this.#turnOver = false;
    this.#move();
    this.#step('note', note);
    return this.#flush();
  }

  /**
   * Tells a session that has just started, waiting for its developer's first words.
   */
  public open(): Told[] {
    this.#startNode(this.#root, null, 'session', `${this.#name} · orchestrator`, {
      label: 'talks to Claude',
      model: this.#model,
    });
    this.#move();
    return this.#flush();
  }

  /**
   * Tells what the developer typed, as it is sent to the session.
   */
  public prompt(text: string): Told[] {
    this.#tell({ developer: this.#developer, kind: 'chat.prompt', text });
    this.#turnOver = false;
    this.#move();
    return this.#flush();
  }

  /**
   * Tells one message of the session's stream. A message nothing is told from gives no events.
   */
  public take(message: unknown): Told[] {
    const read = readStreamMessage(message);
    if (read !== null) {
      this.#read(read);
      this.#move();
    }
    return this.#flush();
  }

  #calls(call: ToolUse, agentId: string | undefined): void {
    switch (call.name) {
      case 'Agent':
      case 'Task':
        // It is told where the agent starts.
        this.#briefs.set(call.id, textIn(call.input.prompt));
        return;
      case 'Skill':
        if (agentId === undefined) {
          this.#startSkill(call);
        }
        return;
      default:
    }
    const value = hasLine(call.name)
      ? DetailKeys[call.name].map(key => call.input[key]).find(entry => typeof entry === 'string')
      : undefined;
    if (typeof value !== 'string') {
      return;
    }
    const rule = call.name === 'Read' ? RuleFile.exec(value)?.at(1) : undefined;
    if (rule !== undefined) {
      this.#readRule(agentId ?? this.#root, rule);
    }
    const node = agentId ?? this.#root;
    const command = call.name === 'Bash' ? call.input.command : undefined;
    const line: Line = {
      ...(isWriteTool(call.name)
        ? {
            change: changeOf(
              textIn(call.input.old_string),
              textIn(call.input[WriteTools[call.name]]),
            ),
          }
        : {}),
      ...(typeof command === 'string' && CommitCommand.test(command)
        ? { committed: this.#guardrails.commits(node, node === this.#root) }
        : {}),
      detail: shortened(this.#within(value)),
      file: isWriteTool(call.name) ? this.#repositoryFile(value) : null,
      id: agentId === undefined ? call.id : `${agentId}:${call.id}`,
      lines: linesOf(call.input),
      node,
      tool: call.name,
    };
    this.#lines.set(call.id, line);
    this.#show(line, 'running');
  }

  /**
   * Tells the checks a commit ran, where a command's output reports them.
   */
  #checked({ node }: Line, text: string): void {
    for (const { check, problems } of checksIn(text)) {
      this.#tell({
        agentId: node,
        check,
        detail: problems === 0 ? 'passed' : `${String(problems)} to fix`,
        kind: 'check.run',
        pullRequest: null,
        stage: 'commit',
        state: problems === 0 ? 'passed' : 'failed',
      });
    }
  }

  #endAgent(id: string, state: 'done' | 'failed', summary: string, seconds: number): void {
    const agent = this.#agents.get(id);
    if (agent === undefined) {
      return;
    }
    this.#agents.delete(id);
    // The stream can leave out what a call of an agent under an agent came to.
    for (const [call, line] of [...this.#lines].filter(([, { node }]) => node === id)) {
      this.#lines.delete(call);
      this.#show(line, state);
    }
    this.#guardrails.agentEnded(id, agent.hasWritten);
    this.#tell({
      agentId: id,
      kind: 'agent.finished',
      status: FinishedAs[state],
      tokensRead: null,
      wallSeconds: seconds,
    });
    this.#endNode(id, state, summary);
    if (agent.line !== null) {
      this.#show(agent.line, state, summary);
    }
    if (agent.skill !== null) {
      this.#endSkill(agent.skill, state);
    }
  }

  #endNode(id: string, state: 'done' | 'failed', summary?: string): void {
    this.#tell({
      id,
      kind: 'node.ended',
      state,
      ...(summary === undefined || summary === '' ? {} : { summary }),
    });
  }

  #endSkill(skill: Skill, state: 'done' | 'failed'): void {
    this.#skills = this.#skills.filter(entry => entry !== skill);
    this.#endNode(skill.id, state);
    this.#show(skill.line, state);
  }

  /**
   * Ends the skills of one step of the work, which the next step follows.
   */
  #endWorkSkills(): void {
    for (const skill of this.#skills.filter(({ name }) => WorkSkills.has(name))) {
      this.#endSkill(skill, 'done');
    }
  }

  #flush(): Told[] {
    const told = this.#told;
    this.#told = [];
    return told;
  }

  /**
   * Tells what a hook of the repository answered. What it says to an agent that stops reaches that
   * agent by name, and is told from there.
   */
  /**
   * Returns the node an agent of the session's own works under. A skill that has agents of its own
   * has them. Whoever writes or fixes by a plan works for the session, and the plan is over then.
   */
  #homeOf(agent: string): string {
    const skill = AgentHomes.get(agent);
    if (skill !== undefined) {
      return this.#skills.findLast(({ name }) => name === skill)?.id ?? this.#root;
    }
    const review = this.#skills.findLast(({ name }) => name.startsWith('pr-'));
    if (review === undefined) {
      this.#endWorkSkills();
    }
    return review?.id ?? this.#root;
  }

  #hooked(event: 'PostToolUse' | 'Stop' | 'SubagentStop', stdout: string): void {
    const said = wordsOf(stdout);
    switch (event) {
      case 'PostToolUse':
        this.#guardrails.formatted(said);
        break;
      case 'Stop':
        this.#guardrails.turnEnded(this.#root, said);
        this.#stopped(said);
        break;
      case 'SubagentStop':
        this.#stopped(said);
    }
  }

  /**
   * Tells whose move it is, where that has changed: Claude's until its turn is over, and then the
   * developer's.
   */
  #move(): void {
    const turn = this.#turnOver ? 'yours' : 'working';
    if (turn === this.#turn) {
      return;
    }
    this.#turn = turn;
    switch (turn) {
      case 'working':
        this.#state(this.#root, 'running');
        break;
      case 'yours':
        for (const skill of [...this.#skills].reverse()) {
          this.#endSkill(skill, 'done');
        }
        this.#state(this.#root, 'queued', 'idle');
    }
    this.#tell({ developer: this.#developer, kind: 'chat.turn', state: turn });
  }

  /**
   * Returns the issue or the pull request an agent is for, as what it was launched with names it.
   */
  #numberOf(
    { description, tool_use_id }: { description: string; tool_use_id?: string | undefined },
    what: keyof typeof Named,
  ): null | number {
    return (
      onlyNumberIn(Named[what], description) ??
      onlyNumberIn(Named[what], this.#briefs.get(tool_use_id ?? '') ?? '')
    );
  }

  #progressed(id: string, description: string): void {
    const line = this.#agents.get(id)?.line ?? null;
    if (line !== null) {
      this.#show(line, 'running', shortened(description));
    }
  }

  #read(message: StreamMessage): void {
    switch (message.type) {
      case 'assistant':
      case 'user':
        this.#spoken(message);
        break;
      case 'result':
        this.#turnOver = this.#agents.size === 0;
        if (message.is_error === true || message.subtype !== 'success') {
          this.#say(`I had to stop: ${StopReasons[message.subtype] ?? 'something went wrong'}.`);
        }
        break;
      case 'system':
        this.#reported(message);
    }
  }

  #readRule(node: string, rule: string): void {
    const topics = this.#rules.get(node) ?? {};
    const topic = topicOf(rule);
    const read = topics[topic] ?? [];
    if (!read.includes(rule)) {
      topics[topic] = [...read, rule];
      this.#rules.set(node, topics);
      this.#tell({
        id: node,
        kind: 'node.rules',
        rules: { ...topics },
        topics: Object.fromEntries(
          Object.entries(topics).map(([name, rules]) => [name, rules.length]),
        ),
      });
    }
  }

  #reported(message: Extract<StreamMessage, { type: 'system' }>): void {
    switch (message.subtype) {
      case 'code_change_published':
        this.#step('note', `${message.action} pull request #${message.identifier}`);
        break;
      case 'hook_response':
        this.#hooked(message.hook_event, message.stdout ?? '');
        break;
      case 'task_notification':
        this.#endAgent(
          message.task_id,
          message.status === 'completed' ? 'done' : 'failed',
          shortened(message.summary ?? ''),
          (message.duration_ms ?? 0) / 1000,
        );
        break;
      case 'task_progress':
        this.#progressed(message.task_id, message.description);
        break;
      case 'task_started':
        // A shell command in the background is a task too, and no agent.
        if (message.subagent_type !== undefined) {
          this.#startAgent({ ...message, subagent_type: message.subagent_type });
        }
        break;
      case 'vcs_state_changed':
        switch (message.kind) {
          case 'commit':
            this.#step('check', `committed: ${message.branch}`);
            break;
          case 'push':
            this.#step('push', `pushed ${message.branch}`);
            break;
          default:
        }
    }
  }

  /**
   * Returns a file as the repository names it, or null for one that is not the repository's: a note
   * a session keeps for itself, in a temporary folder or beside its checkout.
   */
  #repositoryFile(path: string): null | string {
    const file = this.#within(path);
    return isAbsolute(file) || /^\.(?:cache|store)\//.test(file) ? null : file;
  }

  /**
   * Tells what a tool call came to. A write the write gate held says how many rules it has to meet
   * first, and loads them, since the refusal carries their cards.
   */
  #returned(result: ToolResult): void {
    const line = this.#lines.get(result.tool_use_id);
    if (line === undefined) {
      return;
    }
    this.#lines.delete(result.tool_use_id);
    const text = textOf(result.content);
    this.#checked(line, text);
    line.committed?.(text);
    if (line.tool === 'Bash') {
      this.#guardrails.dismissed(text);
    }
    if (result.is_error !== true) {
      const released = line.file === null ? null : this.#guardrails.wrote(line.node, line.file);
      if (released !== null) {
        this.#step('gate', released, line.node);
        this.#state(line.node, 'running');
      }
      this.#wrote(line, 'written');
      this.#show(line, 'done');
      return;
    }
    const held = line.file === null ? null : heldWriteIn(text);
    if (line.file === null || held === null) {
      if (line.file !== null) {
        this.#guardrails.wasDeferred(line.node, line.file, text);
      }
      const turnedBack = turnedBackIn(text);
      if (turnedBack === null) {
        this.#show(line, 'failed', reasonOf(text));
      } else {
        this.#show(line, 'held', turnedBack);
      }
      return;
    }
    for (const rule of held.rules) {
      this.#readRule(line.node, rule);
    }
    this.#wrote(line, 'held');
    const count = this.#guardrails.holdsWrite(line.node, line.file, held, titleOf);
    this.#step('gate', `write held: ${basename(line.file)} → ${count}`, line.node, 'held');
    this.#state(line.node, 'held', `write gate · ${count}`);
    this.#guardrails.advised(line.node, line.file, text, titleOf);
    this.#show(line, 'held', `held by the write gate: ${count} to meet first`);
  }

  #say(text: string): void {
    this.#tell({ developer: this.#developer, kind: 'chat.message', text });
  }

  #show(line: Line, state: 'done' | 'failed' | 'held' | 'running', result?: string): void {
    this.#tell({
      detail: line.detail,
      developer: this.#developer,
      id: line.id,
      kind: 'chat.tool',
      state,
      tool: line.tool,
      ...(result === undefined || result === '' ? {} : { result }),
    });
  }

  #spoken({ agent_id, message, type }: SpokenMessage): void {
    const blocks = typeof message.content === 'string' ? [] : message.content;
    switch (type) {
      case 'assistant':
        if (agent_id === undefined) {
          this.#turnOver = false;
          for (const block of blocks) {
            if (block.type === 'text' && block.text.trim() !== '') {
              this.#say(shortHashes(block.text.trim()));
            }
          }
        }
        break;
      case 'user':
    }
    for (const block of blocks) {
      switch (block.type) {
        case 'other':
          break;
        case 'text':
          if (IsHarness[type] && agent_id !== undefined) {
            this.#guardrails.agentTold(agent_id, block.text);
          }
          break;
        case 'tool_result':
          this.#returned(block);
          break;
        case 'tool_use':
          this.#calls(block, agent_id);
      }
    }
  }

  #startAgent(task: {
    description: string;
    parent_task_id?: string | undefined;
    subagent_type: string;
    task_id: string;
    tool_use_id?: string | undefined;
  }): void {
    const forked = this.#skills.find(skill => skill.line.id === task.tool_use_id);
    const parent = task.parent_task_id ?? forked?.id ?? this.#homeOf(task.subagent_type);
    this.#startNode(task.task_id, parent, 'agent', task.subagent_type, {
      label: task.description,
      model: this.#model,
    });
    this.#tell({
      agentId: task.task_id,
      agentType: task.subagent_type,
      description: task.description,
      developer: this.#developer,
      issue: this.#numberOf(task, 'issue'),
      kind: 'agent.launched',
      model: this.#model,
      pullRequest: this.#numberOf(task, 'pull request'),
    });
    this.#state(task.task_id, 'running');
    const line =
      task.parent_task_id === undefined && forked === undefined
        ? {
            detail: `${task.subagent_type}: ${task.description}`,
            file: null,
            id: task.task_id,
            lines: 0,
            node: task.task_id,
            tool: 'Agent',
          }
        : null;
    this.#agents.set(task.task_id, { hasWritten: false, line, skill: forked ?? null });
    if (line !== null) {
      this.#show(line, 'running');
    }
  }

  #startNode(
    id: string,
    parent: null | string,
    node: 'agent' | 'session' | 'skill',
    name: string,
    more: { label?: string; model?: Model } = {},
  ): void {
    const depth = parent === null ? 0 : (this.#depths.get(parent) ?? 0) + 1;
    this.#depths.set(id, depth);
    this.#tell({
      depth,
      developer: this.#developer,
      id,
      kind: 'node.started',
      name,
      node,
      parent,
      ...more,
    });
  }

  #startSkill(call: ToolUse): void {
    const name = typeof call.input.skill === 'string' ? call.input.skill : 'skill';
    const args = typeof call.input.args === 'string' ? shortened(call.input.args) : '';
    const line = {
      detail: `${name} ${args}`.trim(),
      file: null,
      id: call.id,
      lines: 0,
      node: `skill:${call.id}`,
      tool: 'Skill',
    };
    const id = `skill:${call.id}`;
    // The built-in review is one of the readers of the review that asks for it.
    const asking =
      name === BuiltInReview
        ? this.#skills.findLast(skill => skill.name.startsWith('pr-'))
        : undefined;
    if (asking === undefined) {
      this.#endWorkSkills();
    }
    if (name.startsWith('pr-')) {
      // One step of a pull request follows another: the one before is over.
      for (const skill of this.#skills.filter(entry => entry.name.startsWith('pr-'))) {
        this.#endSkill(skill, 'done');
      }
    }
    this.#skills.push({ id, line, name });
    this.#startNode(
      id,
      asking?.id ?? this.#root,
      'skill',
      name,
      args === '' ? {} : { label: args },
    );
    this.#state(id, 'running');
    this.#show(line, 'running');
  }

  #state(id: string, state: 'held' | 'queued' | 'running', detail?: string): void {
    this.#tell({ id, kind: 'node.state', state, ...(detail === undefined ? {} : { detail }) });
  }

  #step(
    step: 'check' | 'gate' | 'note' | 'push',
    text: string,
    id = this.#root,
    state: 'done' | 'held' = 'done',
  ): void {
    this.#tell({ id, kind: 'node.step', state, step, text });
  }

  /**
   * Tells the checks at the end of a turn that wrote code. They say what they found and are silent
   * where they found nothing.
   */
  #stopped(said: string): void {
    const agentId = this.#lastWriter;
    if (agentId === null) {
      return;
    }
    this.#lastWriter = null;
    for (const [check, tool] of StopChecks) {
      const problems = new RegExp(`\\b${tool}: (\\d+) finding`).exec(said)?.at(1) ?? '0';
      this.#tell({
        agentId,
        check,
        detail: problems === '0' ? 'passed' : `${problems} to fix`,
        kind: 'check.run',
        pullRequest: null,
        stage: 'stop',
        state: problems === '0' ? 'passed' : 'failed',
      });
    }
  }

  #tell(body: RunEventBody): void {
    // A path can be in anything a session or a hook says, so each event is looked over as it goes.
    const text = JSON.stringify(body);
    this.#told.push({
      body: text.includes(homedir()) ? (JSON.parse(withoutPaths(text)) as RunEventBody) : body,
      source: 'sessions',
    });
  }

  /**
   * Returns a path inside the checkout as the repository names it, and anything else as it is.
   */
  #within(text: string): string {
    if (!isAbsolute(text)) {
      return text;
    }
    const path = relative(this.#checkout, text);
    return path.startsWith('..') ? text : path.replace(/^\.claude\/worktrees\/[^/]+\//, '');
  }

  #wrote({ change, file, lines, node, tool }: Line, stage: 'held' | 'written'): void {
    if (file === null || !isWriteTool(tool)) {
      return;
    }
    const agent = this.#agents.get(node);
    switch (stage) {
      case 'held':
        this.#tell({ agentId: node, file, kind: 'code.written', lines, stage, tool });
        break;
      case 'written':
        this.#lastWriter = node;
        if (agent !== undefined) {
          agent.hasWritten = true;
        }
        this.#tell({ agentId: node, file, kind: 'code.written', lines, stage, tool, ...change });
    }
  }
}
