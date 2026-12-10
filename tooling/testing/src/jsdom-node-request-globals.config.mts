import { builtinEnvironments } from 'vitest/runtime';

import type { Environment } from 'vitest/runtime';

/**
 * Defines the Node globals installed in a VM context's window in place of the window's own.
 *
 * The VM window has no `ReadableStream`, and its `crypto` has no `subtle`, which the cookie signing
 * of `react-router` needs.
 */
const NodeGlobalsAbsentFromVmWindow = ['ReadableStream', 'crypto'] as const;

/**
 * Defines the stock `jsdom` environment, with the classes `undici` inspects by prototype left as
 * Node's, in a worker's own realm and in a VM context alike.
 *
 * The package `react-router` builds a `Request` around an `AbortSignal` for every client-side
 * navigation, and Node's `undici` admits a signal only when Node's own prototype is on its chain,
 * which the implementation jsdom ships fails. A routed submission encodes its body as a
 * `URLSearchParams`, which meets the same check, and the class `FormData` is deliberately not
 * swapped: jsdom's is the one that interoperates with jsdom's `File` and `Blob`, and the one
 * `new FormData(form)` needs.
 *
 * The swap runs the other way for jsdom's own DOM APIs: they accept only jsdom's `AbortSignal`, so
 * `addEventListener(type, handler, { signal })` throws a `TypeError` for the Node signal this
 * environment installs. A spec exercising that path builds its signal from the window's own
 * `AbortController`.
 *
 * In a VM context, the stock environment already installs Node's `AbortController`, `AbortSignal`
 * and `URLSearchParams`, so the VM setup swaps none of them and adds only
 * {@link NodeGlobalsAbsentFromVmWindow}.
 */
const jsdomWithNodeRequestGlobals: Environment = {
  name: 'jsdom-node-request-globals',
  setup: async (global: Record<string, unknown>, options: Record<string, unknown>) => {
    const { AbortController, AbortSignal, URLSearchParams } = global;
    const { teardown } = await builtinEnvironments.jsdom.setup(global, options);
    Object.assign(global, { AbortController, AbortSignal, URLSearchParams });
    return { teardown };
  },
  setupVM: async options => {
    if (builtinEnvironments.jsdom.setupVM === undefined) {
      throw new TypeError("Expected Vitest's jsdom environment to provide setupVM; it has none.");
    }
    const vmEnvironment = await builtinEnvironments.jsdom.setupVM(options);
    const context = vmEnvironment.getVmContext();
    for (const name of NodeGlobalsAbsentFromVmWindow) {
      Object.defineProperty(context, name, {
        configurable: true,
        value: globalThis[name],
        writable: true,
      });
    }
    return vmEnvironment;
  },
  viteEnvironment: 'client',
};

export default jsdomWithNodeRequestGlobals;
