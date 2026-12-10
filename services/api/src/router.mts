export type RouteParams = Readonly<Partial<Record<string, string>>>;

export interface RouteMatch<Handler> {
  readonly handler: Handler;
  readonly params: RouteParams;
}

interface Route<Handler> {
  readonly handler: Handler;
  readonly method: string;
  readonly segments: readonly string[];
}

const segmentsOf = (path: string): readonly string[] =>
  path.split('/').filter(segment => segment.length > 0);

const paramsOf = <Handler,>(
  route: Route<Handler>,
  segments: readonly string[],
): null | RouteParams => {
  if (route.segments.length !== segments.length) {
    return null;
  }
  const params: Record<string, string> = {};
  for (const [index, part] of route.segments.entries()) {
    const segment = segments.at(index);
    if (segment === undefined) {
      return null;
    }
    if (part.startsWith(':')) {
      params[part.slice(1)] = segment;
    } else if (part !== segment) {
      return null;
    }
  }
  return params;
};

export class Router<Handler> {
  private readonly routes: Route<Handler>[] = [];

  match(method: string, url: string): null | RouteMatch<Handler> {
    const segments = segmentsOf(url.split('?').at(0) ?? '');
    for (const route of this.routes) {
      const params = route.method === method ? paramsOf(route, segments) : null;
      if (params !== null) {
        return { handler: route.handler, params };
      }
    }
    return null;
  }

  route(method: string, pattern: string, handler: Handler): void {
    this.routes.push({ handler, method, segments: segmentsOf(pattern) });
  }
}
