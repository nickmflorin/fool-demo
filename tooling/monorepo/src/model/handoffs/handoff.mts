import type { HandoffContent } from './types.mts';

import { Lazy } from '../base/index.mts';

import {
  HandoffAbsentValue,
  HandoffEdgeHyphenPattern,
  HandoffFallbackTopic,
  HandoffFrontMatterKey,
  HandoffNonSlugRunPattern,
  HandoffSection,
} from './constants.mts';

/**
 * Composes the text of one handoff, in the shape the `handoff` skill defines, and the topic its
 * file is named for.
 */
export class Handoff {
  readonly #content: HandoffContent;
  readonly #text = new Lazy((): string =>
    [
      '---',
      `${HandoffFrontMatterKey.Created}: ${this.#content.created}`,
      `${HandoffFrontMatterKey.Repository}: ${this.#content.repository}`,
      `${HandoffFrontMatterKey.Branch}: ${this.#content.branch ?? HandoffAbsentValue}`,
      `${HandoffFrontMatterKey.Worktree}: ${this.#content.worktree ?? HandoffAbsentValue}`,
      `${HandoffFrontMatterKey.PullRequest}: ${this.#content.pullRequest ?? HandoffAbsentValue}`,
      '---',
      '',
      `# Handoff: ${this.#content.title}`,
      '',
      this.sectionOf(HandoffSection.ReadFirst, this.#content.readFirst),
      this.sectionOf(HandoffSection.Done, this.#content.done),
      this.sectionOf(HandoffSection.Next, this.#content.next),
      this.sectionOf(HandoffSection.OpenDecisions, this.#content.openDecisions),
      this.sectionOf(HandoffSection.Gotchas, this.#content.gotchas),
    ].join('\n'),
  );
  readonly #topic = new Lazy(
    (): string =>
      this.#content.topic
        .toLowerCase()
        .replaceAll(HandoffNonSlugRunPattern, '-')
        .replaceAll(HandoffEdgeHyphenPattern, '') || HandoffFallbackTopic,
  );

  private constructor(content: HandoffContent) {
    this.#content = content;
  }

  /**
   * The markdown text of the handoff's file.
   */
  public get text(): string {
    return this.#text.value;
  }

  /**
   * The handoff's topic as a slug of lowercase letters, digits and hyphens.
   */
  public get topic(): string {
    return this.#topic.value;
  }

  /**
   * Builds one titled section of the handoff's text.
   */
  private sectionOf(title: HandoffSection, lines: readonly string[]): string {
    return `## ${title}\n\n${lines.length === 0 ? HandoffAbsentValue : lines.join('\n')}\n`;
  }

  public static of(content: HandoffContent): Handoff {
    return new Handoff(content);
  }
}
