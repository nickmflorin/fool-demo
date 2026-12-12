import { basename, isAbsolute, relative } from 'node:path';

import type { SpokenMessage, StreamMessage, ToolResult, ToolUse } from './stream.mts';
import type { CheckName, RunEventBody, Source } from '../mission-control/src/events.ts';

import { topicOf } from '../mission-control/src/tree.ts';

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
}

const DetailLength = 160;
const RuleFile = /\.rule-(?:library|cards)\/(.+)\.md$/;

/**
 * Defines how the write gate's refusal of a write opens, and how it lists the card of each rule.
 */
const HeldWrite = /WRITE GATE: this write to \S+ is held on (\d+) rule/;
const HeldCard = /^Card: \.rule-library\/(\S+)\.md$/gm;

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
  const line = plain(text).split('\n', 1).join('').trim();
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

const linesOf = (input: Readonly<Record<string, unknown>>): number => {
  const text = Object.values(WriteTools)
    .map(key => input[key])
    .find(value => typeof value === 'string');
  return typeof text === 'string' ? text.split('\n').length : 0;
};

/**
 * Returns a rule's name as words, as "conditional branching".
 */
const titleOf = (rule: string): string => basename(rule).replaceAll('-', ' ');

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

const FinishedAs = { done: 'completed', failed: 'failed' } as const;

/**
 * Returns the number a description names, or null where it names none.
 */
const numberAfter = (pattern: RegExp, text: string): null | number => {
  const number = pattern.exec(text)?.at(1);
  return number === undefined ? null : Number(number);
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

const Written = { written: true } as const;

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
  readonly #checkout: string;
  #depths = new Map<string, number>();
  readonly #developer: string;
  /**
   * The writes the write gate holds, by node and file.
   */
  readonly #held = new Set<string>();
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
    if (agentId !== undefined && (this.#agents.get(agentId)?.line ?? null) === null) {
      return;
    }
    const line = {
      detail: this.#within(shortened(value)),
      file: isWriteTool(call.name) ? this.#within(value) : null,
      id: agentId === undefined ? call.id : `${agentId}:${call.id}`,
      lines: linesOf(call.input),
      node: agentId ?? this.#root,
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

  #flush(): Told[] {
    const told = this.#told;
    this.#told = [];
    return told;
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
        this.#stopped(message.stdout ?? '');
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
   * Tells what a tool call came to. A write the write gate held says how many rules it has to meet
   * first, and loads them, since the refusal carries their cards.
   */
  #returned(result: ToolResult): void {
    const line = this.#lines.get(result.tool_use_id);
    if (line === undefined) {
      return;
    }
    this.#lines.delete(result.tool_use_id);
    this.#checked(line, textOf(result.content));
    if (result.is_error !== true) {
      if (line.file !== null && this.#held.delete(`${line.node}:${line.file}`)) {
        this.#step('gate', `released: ${basename(line.file)}`, line.node);
        this.#tell({ agentId: line.node, file: line.file, kind: 'gate.released' });
      }
      this.#wrote(line, 'written');
      this.#show(line, 'done');
      return;
    }
    const text = textOf(result.content);
    const held = line.file === null ? undefined : HeldWrite.exec(text)?.at(1);
    if (line.file === null || held === undefined) {
      this.#show(line, 'failed', reasonOf(text));
      return;
    }
    for (const [, rule] of text.matchAll(HeldCard)) {
      this.#readRule(line.node, rule);
    }
    this.#wrote(line, 'held');
    this.#tell({
      agentId: line.node,
      file: line.file,
      kind: 'gate.held',
      rules: [...text.matchAll(HeldCard)].map(([, id]) => ({ id, title: titleOf(id) })),
    });
    const count = `${held} ${held === '1' ? 'rule' : 'rules'}`;
    this.#held.add(`${line.node}:${line.file}`);
    this.#step('gate', `write held: ${basename(line.file)} → ${count}`, line.node, 'held');
    this.#show(line, 'failed', `held by the write gate: ${count} to meet first`);
  }

  #say(text: string): void {
    this.#tell({ developer: this.#developer, kind: 'chat.message', text });
  }

  #show(line: Line, state: 'done' | 'failed' | 'running', result?: string): void {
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
        case 'text':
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
    const parent = task.parent_task_id ?? forked?.id ?? this.#skills.at(-1)?.id ?? this.#root;
    this.#startNode(task.task_id, parent, 'agent', task.subagent_type, {
      label: task.description,
      model: this.#model,
    });
    this.#tell({
      agentId: task.task_id,
      agentType: task.subagent_type,
      description: task.description,
      developer: this.#developer,
      issue: numberAfter(/\bissue\s+#?(\d+)/i, task.description),
      kind: 'agent.launched',
      model: this.#model,
      pullRequest: numberAfter(/\b(?:PR|pull request)\s+#?(\d+)/i, task.description),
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
    this.#agents.set(task.task_id, { line, skill: forked ?? null });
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
    if (name.startsWith('pr-')) {
      // One step of a pull request follows another: the one before is over.
      for (const skill of this.#skills.filter(({ line: { detail } }) => detail.startsWith('pr-'))) {
        this.#endSkill(skill, 'done');
      }
    }
    this.#skills.push({ id, line });
    this.#startNode(id, this.#root, 'skill', name, args === '' ? {} : { label: args });
    this.#state(id, 'running');
    this.#show(line, 'running');
  }

  #state(id: string, state: 'queued' | 'running', detail?: string): void {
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
    this.#told.push({ body, source: 'sessions' });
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

  #wrote({ file, lines, node, tool }: Line, stage: 'held' | 'written'): void {
    if (stage in Written) {
      this.#lastWriter = node;
    }
    if (file !== null && isWriteTool(tool)) {
      this.#tell({ agentId: node, file, kind: 'code.written', lines, stage, tool });
    }
  }
}
