import dgram from 'node:dgram';
import dns from 'node:dns';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';

import { afterEach, beforeEach } from 'vitest';

import './process-guard-setup.mts';

/**
 * Thrown when a unit test reaches the network.
 */
export class UnitTestNetworkError extends Error {
  public readonly attempt: string;

  public constructor(attempt: string, options?: ErrorOptions) {
    super(
      `A unit test reached the network through ${attempt}. Per ` +
        '.rule-library/testing/unit-test-scope.md a unit test never reaches the network: ' +
        'mock the client, or move the case to an integration suite.',
      options,
    );
    this.name = 'UnitTestNetworkError';
    this.attempt = attempt;
  }
}

const refusedAttempts: string[] = [];

const refuse = (attempt: string, target?: string): never => {
  refusedAttempts.push(target === undefined ? attempt : `${attempt} (${target})`);
  throw new UnitTestNetworkError(attempt);
};

export const takeRefusedAttempts = (): readonly string[] => refusedAttempts.splice(0);

export const failOnRefusedAttempts = (): void => {
  const drained = refusedAttempts.splice(0);
  if (drained.length > 0) {
    throw new UnitTestNetworkError(drained.join(', '));
  }
};

const refusingFetch = (input: Parameters<typeof fetch>[0]): never =>
  refuse('fetch', input instanceof Request ? input.url : String(input));

globalThis.fetch = refusingFetch;

beforeEach(() => {
  globalThis.fetch = refusingFetch;
});

afterEach(failOnRefusedAttempts);

net.Socket.prototype.connect = () => refuse('net.Socket.connect');

const LoopbackHostnames: ReadonlySet<string> = new Set(['127.0.0.1', '::1', 'localhost']);

const originalLookup = dns.lookup;

const originalPromisesLookup = dns.promises.lookup;

Object.assign(dns, {
  lookup: (hostname: string, ...rest: unknown[]): unknown => {
    if (!LoopbackHostnames.has(hostname)) {
      return refuse('dns.lookup', hostname);
    }
    return Reflect.apply(originalLookup, dns, [hostname, ...rest]);
  },
});

Object.assign(dns.promises, {
  lookup: (hostname: string, ...rest: unknown[]): unknown => {
    if (!LoopbackHostnames.has(hostname)) {
      return refuse('dns.promises.lookup', hostname);
    }
    return Reflect.apply(originalPromisesLookup, dns.promises, [hostname, ...rest]);
  },
});

dgram.Socket.prototype.send = () => refuse('dgram.Socket.send');

dgram.Socket.prototype.connect = () => refuse('dgram.Socket.connect');

syncBuiltinESMExports();
