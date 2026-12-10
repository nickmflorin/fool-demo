import { inspect } from 'node:util';

import { Lazy } from './lazy.mts';

/**
 * Reads an object from raw data and is the root every model extends.
 *
 * The raw data is held privately and read once, on the first member that needs it, so a model built
 * over a file reads the file at most once and one built from data in hand reads nothing. Every
 * property is therefore derived in a getter rather than in the constructor, and a model logs and
 * serializes as its raw data, which shows what it was read from.
 */
export abstract class Model<Raw> {
  readonly #raw: Lazy<Raw>;

  public constructor(raw: Lazy<Raw> | Raw) {
    this.#raw = Lazy.isLazy(raw) ? raw : new Lazy(() => raw);
  }

  protected get raw(): Raw {
    return this.#raw.value;
  }

  public [inspect.custom](): Raw {
    return this.raw;
  }

  public toJSON(): Raw {
    return this.raw;
  }
}
