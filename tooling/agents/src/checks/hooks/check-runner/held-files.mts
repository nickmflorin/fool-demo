import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { relative, resolve } from 'node:path';

import { z } from 'zod';
import { messageOf } from '@larder/node-lib/errors';
import { stdout } from '@larder/node-lib/output/stdout';
import { touchedStateDir, touchedStateFileFor } from '@tooling/github/checkouts';
import { field, stringField } from '@tooling/lib/claude-hooks';
import { isPathUnder, realPathOf } from '@tooling/lib/fs';

import type { CheckTarget, ToolOutcome } from '../../run-target.mts';

const AgentWriteLineSchema = z.tuple([
  z.string().min(1),
  z.string().min(1),
  z.coerce.number().int().nonnegative(),
]);

type AgentWriteLine = z.infer<typeof AgentWriteLineSchema>;

/**
 * Defines the part of a Stop payload that lists the session's background tasks still running.
 *
 * The harness owns the field's spelling and the task type values, so they are matched as the Stop
 * input documents them rather than named to fit this module.
 */
const BackgroundTasksSchema = z.object({
  background_tasks: z.array(z.object({ id: z.string(), type: z.string() })),
});

const SubagentTaskType = 'subagent';

export interface SplitTargets {
  readonly free: readonly CheckTarget[];
  readonly held: readonly CheckTarget[];
}

/**
 * Holds the files a running agent wrote, each with the agents that wrote it, and splits check
 * targets into the files free to check and the files held.
 *
 * A session cannot edit a file a running agent holds, so holding the turn on a finding there costs
 * a main-thread round and resolves nothing.
 */
export class HeldFiles {
  public static readonly NoHeld = new HeldFiles(new Map());

  public get agentsByFile(): ReadonlyMap<string, readonly string[]> {
    return this.#agentsByFile;
  }

  readonly #agentsByFile: ReadonlyMap<string, readonly string[]>;

  private constructor(agentsByFile: ReadonlyMap<string, readonly string[]>) {
    this.#agentsByFile = agentsByFile;
  }

  public static of(agentsByFile: ReadonlyMap<string, readonly string[]>): HeldFiles {
    return new HeldFiles(agentsByFile);
  }

  /**
   * Lists the agents that hold a file under a directory, each once.
   */
  public agentsWithin(root: string): string[] {
    const directory = realPathOf(root);
    return [
      ...new Set(
        [...this.#agentsByFile].flatMap(([file, agents]) =>
          isPathUnder({ directory, path: file }) ? agents : [],
        ),
      ),
    ];
  }

  public reportedWithoutHold(
    outcomes: readonly ToolOutcome[],
    targets: readonly CheckTarget[],
  ): ToolOutcome[] {
    const noted = outcomes.findIndex(entry => entry.outcome.findings.length > 0);
    return outcomes.map((entry, index) =>
      index === noted
        ? {
            ...entry,
            outcome: {
              ...entry.outcome,
              notes: [...entry.outcome.notes, this.#holdersNoteOf(targets)],
            },
          }
        : entry,
    );
  }

  public split(targets: readonly CheckTarget[]): SplitTargets {
    const part = (keep: (file: string) => boolean): CheckTarget[] =>
      targets
        .map(({ files, root }) => ({ files: files.filter(keep), root }))
        .filter(target => target.files.length > 0);
    return {
      free: part(file => !this.#agentsByFile.has(file)),
      held: part(file => this.#agentsByFile.has(file)),
    };
  }

  public withoutAgent(agentId: string | undefined): HeldFiles {
    return HeldFiles.of(
      new Map(
        [...this.#agentsByFile].flatMap(([file, agents]) => {
          const others = agents.filter(holder => holder !== agentId);
          return others.length === 0 ? [] : [[file, others] as const];
        }),
      ),
    );
  }

  #holdersNoteOf(targets: readonly CheckTarget[]): string {
    return [
      'check-runner reports the findings above in these files without holding the turn, because ' +
        'a background agent wrote them this session and may still be writing them; resolve what ' +
        'remains once the agent reports:',
      ...targets.flatMap(({ files, root }) => {
        const checked = new Set(files);
        return [...this.#agentsByFile].flatMap(([file, agents]) =>
          checked.has(file) ? [`- ${relative(root, file)} (agent ${agents.join(', ')})`] : [],
        );
      }),
    ].join('\n');
  }
}

const agentWritesFileFor = (sessionId: string): string =>
  `${touchedStateFileFor(sessionId)}.agent-writes`;

const lastStopFileFor = (sessionId: string): string =>
  `${touchedStateFileFor(sessionId)}.last-stop`;

const agentWritesOf = (sessionId: string): AgentWriteLine[] => {
  const path = agentWritesFileFor(sessionId);
  if (!existsSync(path)) {
    return [];
  }
  return readFileSync(path, 'utf8')
    .split('\n')
    .flatMap(line => {
      const parsed = AgentWriteLineSchema.safeParse(line.split('\t'));
      return parsed.success ? [parsed.data] : [];
    });
};

const lastStopOf = (sessionId: string): number => {
  const path = lastStopFileFor(sessionId);
  if (!existsSync(path)) {
    return 0;
  }
  const parsed = z.coerce.number().int().nonnegative().safeParse(readFileSync(path, 'utf8').trim());
  return parsed.success ? parsed.data : 0;
};

const runningSubagentsOf = (payload: unknown): ReadonlySet<string> | undefined => {
  const parsed = BackgroundTasksSchema.safeParse(payload);
  return parsed.success
    ? new Set(
        parsed.data.background_tasks
          .filter(task => task.type === SubagentTaskType)
          .map(task => task.id),
      )
    : undefined;
};

interface SessionRecords {
  readonly since: number;
  readonly writes: readonly AgentWriteLine[];
}

const holderTestOf = (
  payload: unknown,
  { since, writes }: SessionRecords,
): ((write: AgentWriteLine) => boolean) => {
  const running = runningSubagentsOf(payload);
  if (running === undefined) {
    return ([, , at]) => at > since;
  }
  if (running.size === 0) {
    return () => false;
  }
  if (writes.some(([agentId]) => running.has(agentId))) {
    return ([agentId]) => running.has(agentId);
  }
  return ([, , at]) => at > since;
};

const sessionRecordsOf = (sessionId: string): null | SessionRecords => {
  try {
    return { since: lastStopOf(sessionId), writes: agentWritesOf(sessionId) };
  } catch (error) {
    stdout.warn(`The check-runner hook could not read the agents' writes: ${messageOf(error)}`);
    return null;
  }
};

interface RecordAgentWriteOptions {
  readonly cwd: string;
  readonly now: number;
}

interface RecordStopPassOptions {
  readonly now: number;
}

interface SessionAgentWritesFields {
  readonly agentId: string | undefined;
  readonly payload: unknown;
  readonly sessionId: string | undefined;
}

/**
 * Reads and records which agent of a session wrote which file, and answers which files a running
 * agent holds as {@link HeldFiles}.
 */
export class SessionAgentWrites {
  /**
   * The files a running agent holds, each with the agents that wrote it.
   *
   * A session cannot edit a file a running agent holds, so holding the turn on a finding there
   * costs a main-thread round and resolves nothing. Where the payload carries no `background_tasks`
   * field, every agent write since the last Stop pass counts as held.
   */
  public get held(): HeldFiles {
    const records = this.#sessionId === undefined ? null : sessionRecordsOf(this.#sessionId);
    if (records === null) {
      return HeldFiles.NoHeld;
    }
    const held = new Map<string, readonly string[]>();
    for (const [agentId, file] of records.writes.filter(holderTestOf(this.#payload, records))) {
      held.set(file, [...new Set([...(held.get(file) ?? []), agentId])]);
    }
    return HeldFiles.of(held);
  }

  /**
   * The files a running agent other than the stopping one holds.
   *
   * The payload may not carry `background_tasks`, and the stopping agent's own id is removed
   * regardless: otherwise its own files would count as held and nothing would ever block.
   */
  public get heldByOtherAgents(): HeldFiles {
    return this.held.withoutAgent(this.#agentId);
  }

  /**
   * The files the stopping agent wrote in this session, over no time window, because a subagent can
   * run across several main-thread Stop passes.
   */
  public get writtenByAgent(): Set<string> {
    const records =
      this.#agentId === undefined || this.#sessionId === undefined
        ? null
        : sessionRecordsOf(this.#sessionId);
    return new Set(
      (records?.writes ?? []).flatMap(([writer, file]) => (writer === this.#agentId ? [file] : [])),
    );
  }

  readonly #agentId: string | undefined;
  readonly #payload: unknown;
  readonly #sessionId: string | undefined;

  private constructor({ agentId, payload, sessionId }: SessionAgentWritesFields) {
    this.#agentId = agentId;
    this.#payload = payload;
    this.#sessionId = sessionId;
  }

  public static of(payload: unknown): SessionAgentWrites {
    return new SessionAgentWrites({
      agentId: stringField(payload, 'agent_id'),
      payload,
      sessionId: stringField(payload, 'session_id'),
    });
  }

  /**
   * Records which agent wrote the file a tool call produced, in every context, keyed by the
   * payload's `agent_id`, which a main-thread write lacks and so is not recorded.
   *
   * A failure goes to stderr, because a throw would escape the after-edit hook.
   */
  public record({ cwd, now }: RecordAgentWriteOptions): void {
    const filePath =
      stringField(field(this.#payload, 'tool_response'), 'filePath') ??
      stringField(field(this.#payload, 'tool_input'), 'file_path');
    if (
      this.#agentId === undefined ||
      this.#agentId === '' ||
      this.#sessionId === undefined ||
      filePath === undefined ||
      filePath === ''
    ) {
      return;
    }
    const resolved = resolve(cwd, filePath);
    try {
      const file = existsSync(resolved) ? realpathSync(resolved) : resolved;
      mkdirSync(touchedStateDir(), { recursive: true });
      appendFileSync(
        agentWritesFileFor(this.#sessionId),
        `${[this.#agentId, file, String(now)].join('\t')}\n`,
      );
    } catch (error) {
      stdout.warn(`The check-runner hook could not record the agent's write: ${messageOf(error)}`);
    }
  }

  /**
   * Records the start of a Stop pass as the start of the turn's window, because no hook marks the
   * start of a turn, and taking the start keeps a write made during a long pass in the next window.
   */
  public recordStopPass({ now }: RecordStopPassOptions): void {
    if (this.#sessionId === undefined) {
      return;
    }
    try {
      mkdirSync(touchedStateDir(), { recursive: true });
      writeFileSync(lastStopFileFor(this.#sessionId), String(now));
    } catch (error) {
      stdout.warn(`The check-runner hook could not record its Stop pass: ${messageOf(error)}`);
    }
  }
}
