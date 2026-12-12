import { afterEach, describe, expect, it } from 'vitest';
import { money, quantity } from '@larder/units';
import type { PantryItem } from '@larder/pantry';
import { Pantry, pantryItem } from '@larder/pantry';

import { createServer } from '../src/server.mts';

const Flour = pantryItem({
  caseSize: 10,
  expiresOn: '2027-01-01',
  id: 'flour',
  name: 'Plain flour',
  stock: quantity(1.5, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(250, 'USD'),
});

const Rice = pantryItem({
  caseSize: 6,
  expiresOn: '2027-02-01',
  id: 'rice',
  name: 'Brown rice',
  stock: quantity(0.5, 'kg'),
  threshold: quantity(1, 'kg'),
  unitPrice: money(320, 'USD'),
});

class FailingPantry extends Pantry {
  override list(): readonly PantryItem[] {
    throw new Error('storage failed');
  }
}

const closers: (() => Promise<void>)[] = [];

const startServer = async (pantry: Pantry): Promise<string> => {
  const server = createServer(pantry);
  await new Promise<void>(resolve => {
    server.listen(0, '127.0.0.1', resolve);
  });
  closers.push(
    () =>
      new Promise<void>(resolve => {
        server.close(() => {
          resolve();
        });
      }),
  );
  const address = server.address();
  if (address === null || typeof address === 'string') {
    throw new TypeError('the server did not bind a TCP port');
  }
  return `http://127.0.0.1:${address.port}`;
};

describe('createServer', () => {
  afterEach(async () => {
    await Promise.all(closers.splice(0).map(close => close()));
  });

  it.each<[string, string, string, string | undefined, number]>([
    ['lists the items', 'GET', '/items', undefined, 200],
    ['gets one item', 'GET', '/items/flour', undefined, 200],
    ['lists the low-stock items', 'GET', '/low-stock', undefined, 200],
    ['restocks an item', 'POST', '/items/flour/restock', '{"amount":1,"unit":"kg"}', 200],
    ['consumes an item', 'POST', '/items/flour/consume', '{"amount":1,"unit":"kg"}', 200],
    ['rejects a body that is not JSON', 'POST', '/items/flour/restock', '{oops', 400],
    ['rejects an empty body', 'POST', '/items/flour/consume', undefined, 400],
    ['rejects a body of the wrong shape', 'POST', '/items/flour/restock', '{"amount":1}', 400],
    ['answers 404 for an unknown id', 'GET', '/items/salt', undefined, 404],
    ['answers 404 for an unknown route', 'GET', '/pantry', undefined, 404],
  ])('%s', async (_label, method, path, body, status) => {
    expect.hasAssertions();
    const url = await startServer(new Pantry([Flour, Rice]));
    const response = await fetch(`${url}${path}`, { body, method });
    expect(response.status).toBe(status);
    expect(response.headers.get('content-type')).toBe('application/json');
  });

  it('serves the items sorted by name as JSON', async () => {
    expect.hasAssertions();
    const url = await startServer(new Pantry([Flour, Rice]));
    const response = await fetch(`${url}/items`);
    const items: unknown = await response.json();
    expect(items).toStrictEqual([
      {
        caseSize: 6,
        expiresOn: '2027-02-01',
        id: 'rice',
        name: 'Brown rice',
        needsReorder: true,
        stock: '0.5 kg',
        stockStatus: 'low',
        threshold: '1 kg',
        unitPrice: '$3.20',
      },
      {
        caseSize: 10,
        expiresOn: '2027-01-01',
        id: 'flour',
        name: 'Plain flour',
        needsReorder: false,
        stock: '1.5 kg',
        stockStatus: 'ok',
        threshold: '1 kg',
        unitPrice: '$2.50',
      },
    ]);
  });

  it('returns the error message in an error body', async () => {
    expect.hasAssertions();
    const url = await startServer(new Pantry([Flour]));
    const response = await fetch(`${url}/items/flour/restock`, { body: '{oops', method: 'POST' });
    expect(await response.json()).toStrictEqual({ error: 'request body is not valid JSON' });
  });

  it('answers 500 when a handler fails unexpectedly', async () => {
    expect.hasAssertions();
    const url = await startServer(new FailingPantry());
    const response = await fetch(`${url}/items`);
    expect(response.status).toBe(500);
    expect(await response.json()).toStrictEqual({ error: 'internal error' });
  });
});
