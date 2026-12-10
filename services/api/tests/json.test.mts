import { describe, expect, it, vi } from 'vitest';

import { BadRequestError, BodyLimitBytes, readJson, sendJson } from '../src/json.mts';

const chunksOf = async function* (...chunks: readonly unknown[]): AsyncGenerator<unknown> {
  yield* chunks;
};

describe('readJson', () => {
  it.each<[string, readonly unknown[], unknown]>([
    ['one buffer', [Buffer.from('{"amount":2}')], { amount: 2 }],
    ['several buffers', [Buffer.from('{"amo'), Buffer.from('unt":2}')], { amount: 2 }],
    ['a string chunk', ['[1,2]'], [1, 2]],
  ])('parses a body sent as %s', async (_label, chunks, expected) => {
    expect.hasAssertions();
    expect(await readJson(chunksOf(...chunks))).toStrictEqual(expected);
  });

  it.each<[string, readonly unknown[], string]>([
    ['an empty body', [], 'request body is required'],
    ['malformed JSON', [Buffer.from('{oops')], 'request body is not valid JSON'],
    [
      'a body past the limit',
      [Buffer.alloc(BodyLimitBytes + 1, 'a')],
      'request body exceeds 64 KB',
    ],
  ])('rejects %s', async (_label, chunks, message) => {
    expect.hasAssertions();
    await expect(readJson(chunksOf(...chunks))).rejects.toThrow(new BadRequestError(message));
  });

  it('reads a body exactly at the limit', async () => {
    expect.hasAssertions();
    const body = `"${'a'.repeat(BodyLimitBytes - 2)}"`;
    expect(await readJson(chunksOf(Buffer.from(body)))).toHaveLength(BodyLimitBytes - 2);
  });
});

describe('sendJson', () => {
  it('writes the status, the JSON headers and the serialized body', () => {
    const response = { end: vi.fn(), writeHead: vi.fn() };
    sendJson(response, 201, { ok: true });
    expect(response.writeHead).toHaveBeenCalledWith(201, {
      'content-length': 11,
      'content-type': 'application/json',
    });
    expect(response.end).toHaveBeenCalledWith('{"ok":true}');
  });
});
