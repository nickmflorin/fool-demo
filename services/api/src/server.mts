import http from 'node:http';

import type { Pantry } from '@larder/pantry';

import type { HandlerResult } from './handlers.mts';
import type { RouteParams } from './router.mts';
import type { IncomingMessage, Server } from 'node:http';

import { consumeItem, getItem, listItems, listLowStock, restockItem } from './handlers.mts';
import { BadRequestError, readJson, sendJson } from './json.mts';
import { Router } from './router.mts';

interface RouteContext {
  readonly params: RouteParams;
  readonly request: IncomingMessage;
}

type RouteHandler = (context: RouteContext) => HandlerResult | Promise<HandlerResult>;

const idOf = (params: RouteParams): string => params.id ?? '';

const routerFor = (pantry: Pantry): Router<RouteHandler> => {
  const router = new Router<RouteHandler>();
  router.route('GET', '/items', () => listItems(pantry));
  router.route('GET', '/items/:id', ({ params }) => getItem(pantry, idOf(params)));
  router.route('POST', '/items/:id/restock', async ({ params, request }) =>
    restockItem(pantry, idOf(params), await readJson(request)),
  );
  router.route('POST', '/items/:id/consume', async ({ params, request }) =>
    consumeItem(pantry, idOf(params), await readJson(request)),
  );
  router.route('GET', '/low-stock', () => listLowStock(pantry));
  return router;
};

const resultOf = async (
  router: Router<RouteHandler>,
  request: IncomingMessage,
): Promise<HandlerResult> => {
  const found = router.match(request.method ?? 'GET', request.url ?? '/');
  if (found === null) {
    return { body: { error: 'not found' }, status: 404 };
  }
  try {
    return await found.handler({ params: found.params, request });
  } catch (error) {
    if (error instanceof BadRequestError) {
      return { body: { error: error.message }, status: 400 };
    }
    throw error;
  }
};

export const createServer = (pantry: Pantry): Server => {
  const router = routerFor(pantry);
  return http.createServer((request, response) => {
    resultOf(router, request).then(
      result => {
        sendJson(response, result.status, result.body);
      },
      () => {
        sendJson(response, 500, { error: 'internal error' });
      },
    );
  });
};
