export const isOneOf = <T extends string>(members: readonly T[], value: unknown): value is T =>
  members.some(member => member === value);

/**
 * Narrows a value to a mapping, which excludes null and lists.
 */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

type AssertPlainObject = (
  value: unknown,
  label: string,
) => asserts value is Record<string, unknown>;

/**
 * Asserts that a document is a mapping, narrowing it to one.
 *
 * A repair other than a quarantine only ever sees a mapping, because a document that is not one
 * raises `not-a-mapping`, which only a quarantine repairs, and no type can say so.
 *
 * @throws {TypeError} If the value is not a mapping.
 */
export const assertPlainObject: AssertPlainObject = (value, label) => {
  if (!isPlainObject(value)) {
    throw new TypeError(`${label} is not a mapping`);
  }
};

/**
 * Narrows a value to a list of unknown items.
 *
 * The guard wraps {@link Array.isArray} because that guard narrows `unknown` to `any[]`, and this
 * one narrows it to `unknown[]`.
 */
export const isList = (value: unknown): value is unknown[] => Array.isArray(value);
