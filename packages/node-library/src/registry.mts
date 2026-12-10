/**
 * Declares the factory every registry of the tooling is built with.
 *
 * A registry's config file is read before an install, so this file imports nothing, and a file in
 * that set reaches it by relative path.
 */

/**
 * Defines the identifiers of one registry: a frozen object whose values are string literals, read
 * at a call site as `LibraryRuleId.CodeReview`.
 */
export type Identifiers = Readonly<Record<string, string>>;

/**
 * Extracts the union of identifiers an {@link Identifiers} object declares.
 *
 * @template Ids The identifiers object, declared `as const`.
 */
export type IdentifierOf<Ids extends Identifiers> = Ids[keyof Ids];

export interface RegistryEntry<Id extends string = string> {
  /**
   * The identifier the entry is looked up by, unique within its registry.
   */
  readonly id: Id;
}

/**
 * Extracts the entry an identifier selects, at the literal type it was declared with.
 *
 * @template Entries The registry's entries, as declared.
 * @template Id The identifier looked up.
 */
export type EntryOf<Entries extends readonly RegistryEntry[], Id extends string> = Extract<
  Entries[number],
  { readonly id: Id }
>;

/**
 * Refuses entries that leave a declared identifier without an entry, naming that identifier in the
 * compiler's error.
 *
 * @template Ids The registry's identifiers.
 * @template Entries The registry's entries, as declared.
 */
export type RegistersEvery<Ids extends Identifiers, Entries extends readonly RegistryEntry[]> = [
  Exclude<IdentifierOf<Ids>, Entries[number]['id']>,
] extends [never]
  ? unknown
  : { readonly unregistered: Exclude<IdentifierOf<Ids>, Entries[number]['id']> };

/**
 * Defines the read surface {@link defineRegistry} returns over one registry's entries.
 *
 * @template Ids The registry's identifiers.
 * @template Entries The registry's entries, as declared.
 */
export interface Registry<Ids extends Identifiers, Entries extends readonly RegistryEntry[]> {
  /**
   * Every entry, in the order the registry declares them.
   */
  readonly all: Entries;
  /**
   * The entry an identifier selects, at its declared literal type.
   */
  readonly get: <Id extends IdentifierOf<Ids>>(id: Id) => EntryOf<Entries, Id>;
  /**
   * Narrows a value read at run time, such as a hook identifier a settings command passes, to one
   * of the registry's identifiers.
   */
  readonly isId: (value: unknown) => value is IdentifierOf<Ids>;
}

/**
 * Extracts the union of identifiers a registry is keyed by.
 *
 * @template R The registry, as {@link defineRegistry} returns it.
 */
export type RegistryId<R extends { readonly all: readonly RegistryEntry[] }> =
  R['all'][number]['id'];

const duplicatesOf = (values: readonly string[]): string[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

/**
 * Builds a registry over its identifiers and its entries.
 *
 * Both type parameters are `const`, so the identifiers and every entry keep their literal types
 * without an `as const` at the call site, and {@link Registry.get} returns the entry as declared.
 *
 * @template Ids The registry's identifiers.
 * @template Entries The registry's entries, each keyed by one of the identifiers.
 *
 * @param {Ids} ids The identifiers, which every entry's `id` is drawn from.
 * @param {Entries & RegistersEvery<Ids, Entries>} entries One entry for every identifier.
 *
 * @throws {Error} If two entries share an identifier.
 *
 * @returns {Registry<Ids, Entries>} The read surface over the entries.
 */
export const defineRegistry = <
  const Ids extends Identifiers,
  const Entries extends readonly RegistryEntry<IdentifierOf<Ids>>[],
>(
  ids: Ids,
  entries: Entries & RegistersEvery<Ids, Entries>,
): Registry<Ids, Entries> => {
  const duplicates = duplicatesOf(entries.map(entry => entry.id));
  if (duplicates.length > 0) {
    throw new Error(
      `Each registry entry needs its own identifier, and these repeat: ${duplicates.join(', ')}.`,
    );
  }
  const identifiers = new Set<string>(Object.values(ids));
  return {
    all: entries,
    get: <Id extends IdentifierOf<Ids>>(id: Id): EntryOf<Entries, Id> => {
      const entry = entries.find(
        (candidate): candidate is EntryOf<Entries, Id> => candidate.id === id,
      );
      /* istanbul ignore next -- unreachable for every type-correct caller: the signature of
         defineRegistry fails to compile where an identifier has no entry. */
      if (entry === undefined) {
        throw new Error(`No registry entry is declared for the identifier "${id}".`);
      }
      return entry;
    },
    isId: (value: unknown): value is IdentifierOf<Ids> =>
      typeof value === 'string' && identifiers.has(value),
  };
};
