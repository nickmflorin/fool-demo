import type { FakeGitHub } from '../store/service.mts';
import type { FakeState } from '../store/types.mts';

/**
 * Defines what one request to the fake runs with: the fake, the state read at the request's
 * start, and the account the request acts as.
 */
export interface RequestContext {
  readonly actor: string;
  readonly github: FakeGitHub;
  /**
   * Re-reads the state, for a read that follows a write within one request.
   */
  readonly refresh: () => FakeState;
  state: FakeState;
}

export const WebHost = 'https://github.com';

export const ApiHost = 'https://api.github.com';

export const repoSlugOf = (state: FakeState): string => `${state.repository.owner}/${state.repository.name}`;

export const htmlUrlOf = (state: FakeState, path = ''): string => `${WebHost}/${repoSlugOf(state)}${path}`;

export const apiUrlOf = (state: FakeState, path = ''): string => `${ApiHost}/repos/${repoSlugOf(state)}${path}`;
