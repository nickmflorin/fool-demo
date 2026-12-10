import type { IOneOffWrite, OneOffWriteInputs } from './types.mts';

import { Lazy } from '../../base/lazy.mts';

import { AgentReplyMarker } from './agent-reply-marker.mts';
import { WritePayload } from './write-payload.mts';

/**
 * Resolves the body a one-off write posts to a pull request, which carries the agent's marker
 * unless it is a command comment.
 */
export class OneOffWrite implements IOneOffWrite {
  readonly #inputs: OneOffWriteInputs;
  readonly #isCommand = new Lazy((): boolean => WritePayload.isCommandComment(this.#inputs));
  readonly #postedBody = new Lazy((): string => {
    if (this.isCommand) {
      return this.#inputs.body;
    }
    const { markedBody } = AgentReplyMarker.of(this.#inputs.body);
    return markedBody;
  });

  private constructor(inputs: OneOffWriteInputs) {
    this.#inputs = inputs;
  }

  public get isCommand(): boolean {
    return this.#isCommand.value;
  }

  public get postedBody(): string {
    return this.#postedBody.value;
  }

  public static of(inputs: OneOffWriteInputs): OneOffWrite {
    return new OneOffWrite(inputs);
  }
}
