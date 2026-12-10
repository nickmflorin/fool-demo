import type { ReviewWriteRequest, ReviewWriteRouteData } from './types.mts';
import type { ReviewWriteRouteEndpoint } from '../../../config/pull-requests/review-write-classes.mts';

import {
  ReviewWriteEndpoints,
  ReviewWriteRoutes,
} from '../../../config/pull-requests/review-write-classes.mts';
import { Lazy } from '../../base/index.mts';

/**
 * Resolves the HTTP method and the path of one write to a GitHub API route from the route's data.
 */
export class ReviewWriteRoute<Endpoint extends ReviewWriteRouteEndpoint> {
  readonly #data: ReviewWriteRouteData<Endpoint>;
  readonly #request = new Lazy(
    (): ReviewWriteRequest => ({
      method: ReviewWriteEndpoints[this.#data.endpoint].method,
      path: Object.entries(this.#data.parts).reduce(
        (path, [name, value]) => path.replace(`{${name}}`, String(value)),
        `repos/${this.#data.owner}/${this.#data.repo}/${ReviewWriteRoutes[this.#data.endpoint]}`,
      ),
    }),
  );

  private constructor(data: ReviewWriteRouteData<Endpoint>) {
    this.#data = data;
  }

  public get request(): ReviewWriteRequest {
    return this.#request.value;
  }

  public static of<Endpoint extends ReviewWriteRouteEndpoint>(
    data: ReviewWriteRouteData<Endpoint>,
  ): ReviewWriteRoute<Endpoint> {
    return new ReviewWriteRoute(data);
  }
}
