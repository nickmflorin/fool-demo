// <--- DEMO ONLY ---> autopilot: answers AskUserQuestion during an unattended run
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { sessionSegment } from '@tooling/lib/claude-hooks';
import type { Result } from '@tooling/lib/errors';
import { readText, writeAtomically } from '@tooling/lib/files';
import { parseJson } from '@tooling/lib/parse-json';

import type {
  AutopilotDecision,
  AutopilotSessionLocation,
  AutopilotStart,
  AutopilotState,
  ParkedQuestion,
} from './types.mts';

import { AutopilotDirectoryName, AutopilotFileExtension } from '../../config/autopilot.mts';
import { Paths } from '../../config/paths.mts';

import { AutopilotStateError } from './errors.mts';
import { AutopilotStateSchema } from './schemas.mts';

/**
 * Holds whether a session runs under autopilot, the takeovers its kickoff named, and the record of
 * every answer autopilot gave and every question it left unanswered.
 */
export class AutopilotSession {
  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  private write(state: AutopilotState): Result<null, AutopilotStateError> {
    try {
      mkdirSync(dirname(this.#path), { recursive: true });
      writeAtomically({ path: this.#path, text: `${JSON.stringify(state, null, 2)}\n` });
      return { data: null };
    } catch (error) {
      return { error: new AutopilotStateError({ cause: error, path: this.#path }) };
    }
  }

  public static at({ primaryCheckoutRoot, sessionId }: AutopilotSessionLocation): AutopilotSession {
    return new AutopilotSession(
      join(
        primaryCheckoutRoot,
        Paths.store.data.path,
        AutopilotDirectoryName,
        `${sessionSegment(sessionId)}${AutopilotFileExtension}`,
      ),
    );
  }

  /**
   * Records the questions autopilot left unanswered, a question already recorded left as it is.
   *
   * @returns {Result<readonly ParkedQuestion[], AutopilotStateError>} The questions recorded for
   *   the first time.
   */
  public park(
    questions: readonly ParkedQuestion[],
  ): Result<readonly ParkedQuestion[], AutopilotStateError> {
    const state = this.read();
    if (state === null) {
      return { data: [] };
    }
    const known = new Set(state.parked.map(parked => parked.question));
    const added = questions.filter(parked => !known.has(parked.question));
    const written = this.write({ ...state, parked: [...state.parked, ...added] });
    return written.error === undefined ? { data: added } : written;
  }

  /**
   * Reads the session's state.
   *
   * @returns {AutopilotState | null} The state, or null where the session does not run under
   *   autopilot or its file does not parse.
   */
  public read(): AutopilotState | null {
    const text = readText(this.#path);
    if (text === null) {
      return null;
    }
    const parsed = AutopilotStateSchema.safeParse(parseJson(text).data);
    return parsed.success ? parsed.data : null;
  }

  /**
   * Records the answers autopilot gave.
   */
  public record(decisions: readonly AutopilotDecision[]): Result<null, AutopilotStateError> {
    const state = this.read();
    return state === null || decisions.length === 0
      ? { data: null }
      : this.write({ ...state, decisions: [...state.decisions, ...decisions] });
  }

  /**
   * Puts the session under autopilot, keeping the record of a state already there and adding the
   * takeovers named.
   */
  public start({ at, takeovers }: AutopilotStart): Result<AutopilotState, AutopilotStateError> {
    const earlier = this.read();
    const state: AutopilotState = {
      decisions: earlier?.decisions ?? [],
      parked: earlier?.parked ?? [],
      startedAt: earlier?.startedAt ?? at,
      takeovers: [...new Set([...(earlier?.takeovers ?? []), ...takeovers])],
    };
    const written = this.write(state);
    return written.error === undefined ? { data: state } : written;
  }

  /**
   * Takes the session out of autopilot by removing its state.
   */
  public stop(): void {
    rmSync(this.#path, { force: true });
  }
}
