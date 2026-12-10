import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

import { z } from 'zod';
import type { Result } from '@tooling/lib/errors';
import { readJsonFile } from '@tooling/lib/json-file';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  LiveSession,
  LiveSessionsReadFromCliOptions,
  LiveSessionsReadOptions,
} from './types.mts';

import { Lazy } from '../../base/lazy.mts';

import {
  AgentsJsonTimeoutMs,
  LiveSessionsUnreadableReason,
  NonHolderSessionEntrypoints,
} from './constants.mts';
import { LiveSessionsUnreadableError } from './errors.mts';
import { AgentsJsonSessionSchema } from './schemas.mts';

const AgentsJsonSchema = z.array(z.unknown());

const RegistryRecordSchema = z.object({ entrypoint: z.string().optional() });

const sessionsIn = (
  agentsJson: null | string,
): Result<
  { readonly sessions: readonly LiveSession[]; readonly skippedEntryCount: number },
  LiveSessionsUnreadableError
> => {
  if (agentsJson === null) {
    return {
      error: new LiveSessionsUnreadableError({ reason: LiveSessionsUnreadableReason.Unread }),
    };
  }
  const parsed = parseJson(agentsJson);
  if (parsed.error !== undefined) {
    return {
      error: new LiveSessionsUnreadableError({
        cause: parsed.error,
        reason: LiveSessionsUnreadableReason.Unparsable,
      }),
    };
  }
  const elements = AgentsJsonSchema.safeParse(parsed.data);
  if (!elements.success) {
    return {
      error: new LiveSessionsUnreadableError({
        cause: elements.error,
        reason: LiveSessionsUnreadableReason.NotAList,
      }),
    };
  }
  const sessions = elements.data.flatMap(element => {
    const session = AgentsJsonSessionSchema.safeParse(element);
    return session.success ? [session.data] : [];
  });
  return elements.data.length > 0 && sessions.length === 0
    ? {
        error: new LiveSessionsUnreadableError({
          malformedEntryCount: elements.data.length,
          reason: LiveSessionsUnreadableReason.MalformedEntry,
        }),
      }
    : { data: { sessions, skippedEntryCount: elements.data.length - sessions.length } };
};

const isNonHolderSession = ({ pid }: LiveSession, registryDirectory: string): boolean =>
  pid !== undefined &&
  NonHolderSessionEntrypoints.has(
    readJsonFile(join(registryDirectory, `${pid}.json`), { schema: RegistryRecordSchema }).data
      ?.entrypoint ?? '',
  );

const agentsJsonFromCli = ({
  includeCompleted,
}: Required<Pick<LiveSessionsReadFromCliOptions, 'includeCompleted'>>): null | string => {
  const run = spawnSync('claude', ['agents', '--json', ...(includeCompleted ? ['--all'] : [])], {
    encoding: 'utf8',
    timeout: AgentsJsonTimeoutMs,
  });
  return run.error === undefined && run.status === 0 ? run.stdout : null;
};

/**
 * Holds the Claude Code sessions the agents list reports: the running ones, and the completed ones
 * too where the read asked for them.
 *
 * The sessions come from `claude agents --json`, Claude Code's documented source of live sessions.
 * The `~/.claude/sessions/<pid>.json` registry is undocumented, so it is read only to exclude
 * VS Code and headless sessions, and every failure reading it is tolerated. It also counts the
 * entries of the agents list that were not sessions, which `read` otherwise drops silently.
 */
export class LiveSessions {
  readonly #all: readonly LiveSession[];
  readonly #names = new Lazy(() =>
    [...new Set(this.#all.map(({ name }) => name))].toSorted((left, right) =>
      left.localeCompare(right),
    ),
  );
  readonly #skippedEntryCount: number;
  readonly #skippedEntriesNotice = new Lazy(() => {
    if (this.#skippedEntryCount === 0) {
      return null;
    }
    const skipped =
      this.#skippedEntryCount === 1
        ? '1 entry of the claude agents list was not a session and was skipped'
        : `${this.#skippedEntryCount} entries of the claude agents list were not sessions and ` +
          'were skipped';
    return `${skipped}, so a session may have gone uncounted`;
  });

  private constructor(all: readonly LiveSession[], skippedEntryCount: number) {
    this.#all = all;
    this.#skippedEntryCount = skippedEntryCount;
  }

  /**
   * The sessions, in the order the agents list reported them.
   */
  public get all(): readonly LiveSession[] {
    return this.#all;
  }

  /**
   * The distinct names of the sessions, sorted.
   */
  public get names(): readonly string[] {
    return this.#names.value;
  }

  /**
   * The warning that counts the entries of the agents list that were not sessions and were skipped,
   * or `null` where none was.
   *
   * The Claude Code CLI can change the output of `claude agents --json` in any release, so the
   * warning is the only signal that a change of shape has left holders uncounted.
   */
  public get skippedEntriesNotice(): null | string {
    return this.#skippedEntriesNotice.value;
  }

  public static of(sessions: readonly LiveSession[]): LiveSessions {
    return new LiveSessions(sessions, 0);
  }

  /**
   * Reads the sessions out of the output of `claude agents --json`, dropping a session its
   * registry record marks as a VS Code or headless session. An entry that is no session is
   * skipped, and an error is returned only where the list is unusable: the output could not be
   * read or parsed, is no list, or is a non-empty list in which no entry is a session.
   *
   * The Claude Code CLI can change that output in any release, and output it could not read must
   * never pass for a list in which no session holds a branch.
   */
  public static read({
    home,
    readAgentsJson,
  }: LiveSessionsReadOptions): Result<LiveSessions, LiveSessionsUnreadableError> {
    const { data, error } = sessionsIn(readAgentsJson());
    if (error !== undefined) {
      return { error };
    }
    const registryDirectory = join(home, '.claude', 'sessions');
    return {
      data: new LiveSessions(
        data.sessions.filter(session => !isNonHolderSession(session, registryDirectory)),
        data.skippedEntryCount,
      ),
    };
  }

  /**
   * Reads the sessions by running `claude agents --json`, which is stopped after a time cap so a
   * hung CLI cannot hang the caller, with `--all` added where the completed sessions are asked for.
   *
   * The default listing leaves out a completed background session, which `claude rm` still
   * removes.
   */
  public static readFromCli({
    home,
    includeCompleted = false,
  }: LiveSessionsReadFromCliOptions): Result<LiveSessions, LiveSessionsUnreadableError> {
    return LiveSessions.read({
      home,
      readAgentsJson: () => agentsJsonFromCli({ includeCompleted }),
    });
  }

  /**
   * Finds the short id of the background session carrying the name, or `null` where none does.
   *
   * The agents list gives an id to a background session alone, and `claude stop` and `claude rm`
   * take that id rather than the session's name.
   */
  public backgroundIdNamed(name: string): null | string {
    return this.#all.find(session => session.name === name && session.id !== undefined)?.id ?? null;
  }

  /**
   * Resolves the sessions other than the one carrying the id.
   */
  public others(sessionId: string): LiveSessions {
    return new LiveSessions(
      this.#all.filter(session => session.sessionId !== sessionId),
      this.#skippedEntryCount,
    );
  }
}
