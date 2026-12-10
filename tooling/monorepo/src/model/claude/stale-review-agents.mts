import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

import type {
  PresentReviewAgent,
  StaleReviewAgentLine,
  StaleReviewAgentsOptions,
} from './types.mts';

import { Paths } from '../../config/paths.mts';
import { ReviewAgentIds } from '../../config/pull-requests/review-preparation.mts';
import { Lazy } from '../base/index.mts';

import { AgentDefinition } from './agent.mts';
import { StaleReviewAgentKind } from './constants.mts';

/**
 * Compares the review agents a session loaded with those of the checkout it reviews in.
 *
 * Claude Code registers agent definitions from the checkout a session started in, and goes on doing
 * so after the session moves to another.
 *
 * Where the loaded checkout is unknown, every present agent is reported as differing in its
 * instructions. Where it is known, each agent is compared on its own, and an agent whose loaded
 * file is missing is reported as absent.
 */
export class StaleReviewAgents {
  readonly #lines: Lazy<readonly StaleReviewAgentLine[]>;

  private constructor(lines: Lazy<readonly StaleReviewAgentLine[]>) {
    this.#lines = lines;
  }

  /**
   * The {@link StaleReviewAgentLine} of each review agent whose loaded definition differs from its
   * current one.
   *
   * Where the loaded checkout is unknown, every agent with a current definition is listed as
   * {@link StaleReviewAgentKind.Instructions}.
   */
  public get lines(): readonly StaleReviewAgentLine[] {
    return this.#lines.value;
  }

  /**
   * Resolves how a review agent's loaded definition differs from its current one, or null where
   * they do not differ.
   *
   * A frontmatter difference outranks a body difference: a prompt can carry a changed body to the
   * agent, and nothing changes the registration Claude Code made at launch.
   */
  static #kindOf(currentPath: string, loadedPath: string): null | StaleReviewAgentKind {
    if (!existsSync(loadedPath)) {
      return StaleReviewAgentKind.Absent;
    }
    const current = AgentDefinition.at(currentPath);
    const loaded = AgentDefinition.at(loadedPath);
    if (loaded.text === current.text) {
      return null;
    }
    if (!isDeepStrictEqual(loaded.registration, current.registration)) {
      return StaleReviewAgentKind.Registration;
    }
    return loaded.body === current.body ? null : StaleReviewAgentKind.Instructions;
  }

  static #presentIn(checkoutRoot: string): readonly PresentReviewAgent[] {
    return ReviewAgentIds.flatMap(agent => {
      const file = join(Paths.agents.path, `${agent}.md`);
      const path = join(checkoutRoot, file);
      return existsSync(path) ? [{ agent, file, path }] : [];
    });
  }

  public static of({ checkoutRoot, loadedRoot }: StaleReviewAgentsOptions): StaleReviewAgents {
    if (loadedRoot === null) {
      return new StaleReviewAgents(
        new Lazy(() =>
          StaleReviewAgents.#presentIn(checkoutRoot).map(
            ({ agent, path }): StaleReviewAgentLine =>
              `${agent}\t${StaleReviewAgentKind.Instructions}\t${path}`,
          ),
        ),
      );
    }
    return new StaleReviewAgents(
      new Lazy(() =>
        StaleReviewAgents.#presentIn(checkoutRoot).flatMap(
          ({ agent, file, path }): StaleReviewAgentLine[] => {
            const kind = StaleReviewAgents.#kindOf(path, join(loadedRoot, file));
            return kind === null ? [] : [`${agent}\t${kind}\t${path}`];
          },
        ),
      ),
    );
  }
}
