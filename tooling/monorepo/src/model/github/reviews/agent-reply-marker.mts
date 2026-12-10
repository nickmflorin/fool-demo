import {
  AgentReplyMarkerAnswersKey,
  AgentReplyMarkerClosing,
  AgentReplyMarkerOpening,
  AgentReplyMarkerPattern,
  AgentReplyMarkerText,
} from '../../../config/pull-requests/agent-reply-marker.mts';
import { Lazy } from '../../base/lazy.mts';

/**
 * Resolves the hidden marker of an agent's post in one comment body: whether the body carries it,
 * the feedback item it names as answered, and the body marked with it.
 */
export class AgentReplyMarker {
  readonly #body: string;
  readonly #markedBody = new Lazy((): string =>
    this.isPresent ? this.#body : `${this.#body.trimEnd()}\n\n${AgentReplyMarkerText}`,
  );
  readonly #match = new Lazy((): RegExpExecArray | undefined =>
    [...this.#body.matchAll(AgentReplyMarkerPattern)].at(0),
  );
  readonly #text = new Lazy((): string => this.#body.replaceAll(AgentReplyMarkerPattern, ''));

  private constructor(body: string) {
    this.#body = body;
  }

  /**
   * The id of the feedback item the marker names as answered, or null where the body carries no
   * marker or only the plain one.
   */
  public get answeredItemId(): null | string {
    return this.#match.value?.at(1) ?? null;
  }

  public get isPresent(): boolean {
    return this.#match.value !== undefined;
  }

  /**
   * The body carrying the marker, unchanged where it already carries one.
   */
  public get markedBody(): string {
    return this.#markedBody.value;
  }

  /**
   * The body with every marker removed.
   */
  public get text(): string {
    return this.#text.value;
  }

  public static of(body: string): AgentReplyMarker {
    return new AgentReplyMarker(body);
  }

  /**
   * Marks the body as an agent's post answering one feedback item, in place of any marker it
   * already carries.
   */
  public answering(itemId: string): string {
    return (
      `${this.text.trimEnd()}\n\n` +
      `${AgentReplyMarkerOpening}${AgentReplyMarkerAnswersKey}${itemId}${AgentReplyMarkerClosing}`
    );
  }
}
