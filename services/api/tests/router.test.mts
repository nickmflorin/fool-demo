import { describe, expect, it } from 'vitest';

import { Router } from '../src/router.mts';

const routerWithRoutes = (): Router<string> => {
  const router = new Router<string>();
  router.route('GET', '/items', 'list');
  router.route('GET', '/items/:id', 'get');
  router.route('POST', '/items/:id/restock', 'restock');
  return router;
};

describe('Router', () => {
  it.each<[string, string, string, string, Record<string, string>]>([
    ['a static path', 'GET', '/items', 'list', {}],
    ['a path with a parameter', 'GET', '/items/flour', 'get', { id: 'flour' }],
    ['a nested path with a parameter', 'POST', '/items/rice/restock', 'restock', { id: 'rice' }],
    ['a path with a query string', 'GET', '/items?sort=name', 'list', {}],
    ['a path with a trailing slash', 'GET', '/items/', 'list', {}],
  ])('matches %s', (_label, method, url, handler, params) => {
    expect(routerWithRoutes().match(method, url)).toStrictEqual({ handler, params });
  });

  it.each<[string, string, string]>([
    ['an unknown path', 'GET', '/pantry'],
    ['a known path under another method', 'POST', '/items'],
    ['a path with too many segments', 'GET', '/items/flour/extra'],
    ['a path with too few segments', 'POST', '/items/restock'],
    ['the root path', 'GET', '/'],
  ])('returns null for %s', (_label, method, url) => {
    expect(routerWithRoutes().match(method, url)).toBeNull();
  });

  it('prefers the route registered first when two match', () => {
    const router = new Router<string>();
    router.route('GET', '/items/:id', 'first');
    router.route('GET', '/items/special', 'second');
    expect(router.match('GET', '/items/special')?.handler).toBe('first');
  });
});
