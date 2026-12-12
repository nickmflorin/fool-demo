/**
 * Returns a record's value under a key the record may not hold.
 */
export const lookup = <Key extends number | string, Value>(
  record: Readonly<Record<Key, Value>>,
  key: NoInfer<Key>,
): undefined | Value => (Object.hasOwn(record, key) ? record[key] : undefined);
