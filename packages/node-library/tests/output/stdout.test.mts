/* Every case captures the real writes: each stream's write is replaced for one call, and the
   argument it received is the assertion. That pins the stream each role goes to, which reading the
   class would not prove. */
import assert from 'node:assert/strict';

import { describe, it, vi } from 'vitest';

import type { RoleWriteOptions } from '../../src/output/stdout.mts';

import { stdout } from '../../src/output/stdout.mts';

type Stream = 'stderr' | 'stdout';

type Written = Record<Stream, string>;

const captured = (run: () => void): Written => {
  const written: Written = { stderr: '', stdout: '' };
  const capture = (stream: Stream) =>
    vi.spyOn(process[stream], 'write').mockImplementation((chunk: string | Uint8Array) => {
      written[stream] += String(chunk);
      return true;
    });
  const spies = [capture('stdout'), capture('stderr')];
  try {
    run();
  } finally {
    for (const spy of spies) {
      spy.mockRestore();
    }
  }
  return written;
};

const OtherStream = { stderr: 'stdout', stdout: 'stderr' } as const satisfies Record<
  Stream,
  Stream
>;

describe('stdout', () => {
  const streamCases: readonly (readonly [string, (message: string) => void, Stream])[] = [
    ['error', message => stdout.error(message), 'stderr'],
    ['warn', message => stdout.warn(message), 'stderr'],
    ['success', message => stdout.success(message), 'stdout'],
    ['heading', message => stdout.heading(message), 'stdout'],
    ['muted', message => stdout.muted(message), 'stdout'],
    ['log', message => stdout.log(message), 'stdout'],
    ['write', message => stdout.write(message), 'stdout'],
  ];

  it.each(streamCases)(
    'invariant: %s writes to its own stream and to nothing else',
    (_label, call, stream) => {
      const written = captured(() => call('a message'));
      assert.match(written[stream], /a message/);
      assert.equal(written[OtherStream[stream]], '');
    },
  );

  const defaultIconCases: readonly (readonly [string, (message: string) => void, string])[] = [
    ['error', message => stdout.error(message), '❌'],
    ['success', message => stdout.success(message), '✅'],
    ['warn', message => stdout.warn(message), '⚠️'],
  ];

  it.each(defaultIconCases)(
    'invariant: %s marks its line with %s without being asked',
    (_label, call, icon) => {
      const written = captured(() => call('a message'));
      assert.equal(`${written.stdout}${written.stderr}`, `${icon} a message\n`);
    },
  );

  it('an icon is suppressed by false and replaced by a string', () => {
    assert.equal(captured(() => stdout.error('m', { icon: false })).stderr, 'm\n');
    assert.equal(captured(() => stdout.error('m', { icon: '»' })).stderr, '» m\n');
  });

  it('a role that declares no icon stays unmarked even when one is asked for', () => {
    assert.equal(captured(() => stdout.write('m', { icon: true, role: 'muted' })).stdout, 'm\n');
  });

  it('write with no role writes the text alone', () => {
    assert.equal(captured(() => stdout.write('m')).stdout, 'm\n');
  });

  it('trailingNewline false leaves the line open for the next write', () => {
    assert.equal(captured(() => stdout.write('m', { trailingNewline: false })).stdout, 'm');
  });

  /* The reason content is unknown rather than a primitive: String({}) is [object Object], so a
     parsed payload would lose its marker if stringified. */
  it('an object is inspected rather than stringified, and keeps its role', () => {
    const written = captured(() => stdout.error({ code: 'ENOENT' }));
    assert.match(written.stderr, /code: 'ENOENT'/);
    assert.doesNotMatch(written.stderr, /\[object Object\]/);
  });

  it('an array is inspected too', () => {
    assert.match(captured(() => stdout.write([1, 2])).stdout, /\[ 1, 2 ]/);
  });

  it('a deeply nested object is printed in full rather than elided', () => {
    const deep = { a: { b: { c: { d: 'bottom' } } } };
    assert.match(captured(() => stdout.write(deep)).stdout, /bottom/);
  });

  it('a single-line value takes its icon inline', () => {
    assert.equal(captured(() => stdout.success('done')).stdout, '✅ done\n');
  });

  it('a multi-line string takes its icon on a line above the block', () => {
    assert.equal(captured(() => stdout.success('one\ntwo')).stdout, '✅\none\ntwo\n');
  });

  it('a multi-line inspected object takes the same treatment as a multi-line string', () => {
    const wide = { alpha: 'x'.repeat(60), beta: 'y'.repeat(60) };
    const written = captured(() => stdout.error(wide));
    assert.ok(written.stderr.startsWith('❌\n'), 'the icon should stand on its own line');
  });

  it('log substitutes across its arguments, as console.log does', () => {
    assert.equal(captured(() => stdout.log('%s has %d', 'budget', 4)).stdout, 'budget has 4\n');
  });

  it('log inspects a non-string argument', () => {
    assert.match(captured(() => stdout.log('payload', { size: 1 })).stdout, /payload \{ size: 1 }/);
  });

  it('a percent sign in a single-value write survives, since nothing substitutes it', () => {
    assert.equal(captured(() => stdout.write('100% of the budget')).stdout, '100% of the budget\n');
  });

  const causeCases: readonly (readonly [
    string,
    (message: string, options: RoleWriteOptions) => void,
    string,
  ])[] = [
    ['error', (message, options) => stdout.error(message, options), '❌'],
    ['warn', (message, options) => stdout.warn(message, options), '⚠️'],
  ];

  describe.each(causeCases)('%s with a cause', (_label, call, icon) => {
    it('invariant: writes the message and the cause as one block under one icon', () => {
      const written = captured(() => call('msg', { cause: new Error('boom') }));
      const lines = written.stderr.split('\n');
      assert.equal(lines.at(0), icon);
      assert.equal(lines.at(1), 'msg');
      assert.ok(lines.at(2)?.includes('boom'), 'the cause should follow the message');
      assert.equal(written.stderr.split(icon).length, 2);
      assert.equal(written.stdout, '');
    });

    it('a string cause renders as its text', () => {
      assert.equal(
        captured(() => call('msg', { cause: 'because' })).stderr,
        `${icon}\nmsg\nbecause\n`,
      );
    });

    it('no cause leaves the single-line output unchanged', () => {
      assert.equal(captured(() => call('msg', {})).stderr, `${icon} msg\n`);
    });
  });

  const pluralCases: readonly (readonly [
    string,
    (values: readonly string[], options?: RoleWriteOptions) => void,
    Stream,
  ])[] = [
    ['errors', (values, options) => stdout.errors(values, options), 'stderr'],
    ['warnings', (values, options) => stdout.warnings(values, options), 'stderr'],
  ];

  describe.each(pluralCases)('%s', (_method, write, stream) => {
    it('invariant: writes one line per value, to its own stream', () => {
      const written = captured(() => write(['first', 'second']));
      assert.equal(written[stream].split('\n').filter(Boolean).length, 2);
      assert.match(written[stream], /first/);
      assert.match(written[stream], /second/);
    });

    it('invariant: applies its options to every line alike', () => {
      const written = captured(() => write(['first', 'second']));
      const marked = captured(() => write(['first', 'second'], { icon: false }));
      assert.notEqual(written[stream], marked[stream]);
      assert.equal(marked[stream], 'first\nsecond\n');
    });

    it('invariant: writes nothing for an empty collection', () => {
      assert.deepEqual(
        captured(() => write([])),
        { stderr: '', stdout: '' },
      );
    });
  });
});
