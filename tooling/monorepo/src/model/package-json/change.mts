import { isDeepStrictEqual } from 'node:util';

import { parseJson } from '@tooling/lib/parse-json';

import type { PackageJsonSides } from './types.mts';

import { Lazy } from '../base/index.mts';

import { PackageJsonObjectSchema } from './schemas.mts';
import { PackageJsonAddableField } from './types.mts';

const AddableFields: ReadonlySet<string> = new Set(Object.values(PackageJsonAddableField));

/**
 * Compares the text of one `package.json` before and after an edit.
 */
export class PackageJsonChange {
  readonly #after: null | string;
  readonly #before: null | string;
  readonly #onlyAdds = new Lazy((): boolean => {
    const before = PackageJsonChange.objectOf(this.#before);
    const after = PackageJsonChange.objectOf(this.#after);
    if (before === null || after === null) {
      return false;
    }
    return [...new Set([...Object.keys(before), ...Object.keys(after)])].every(field =>
      PackageJsonChange.fieldOnlyAdds(field, { after: after[field], before: before[field] }),
    );
  });

  private constructor({ after, before }: PackageJsonSides<null | string>) {
    this.#after = after;
    this.#before = before;
  }

  /**
   * The mark of an edit that only adds entries to the fields {@link PackageJsonAddableField} names,
   * changing no existing entry and no other field. It is unset where either side is missing or does
   * not parse.
   *
   * A new `exports` key counts only as a subpath, because only a subpath leaves the resolution of
   * every existing import of the package alone.
   */
  public get onlyAdds(): boolean {
    return this.#onlyAdds.value;
  }

  private static entriesOf(value: unknown): null | Readonly<Partial<Record<string, unknown>>> {
    const parsed = PackageJsonObjectSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
  }

  private static entriesOnlyAdd(
    { after, before }: PackageJsonSides<unknown>,
    admitsKey: (key: string) => boolean,
  ): boolean {
    const beforeEntries = PackageJsonChange.entriesOf(before);
    const afterEntries = PackageJsonChange.entriesOf(after);
    if (beforeEntries === null || afterEntries === null) {
      return false;
    }
    return (
      Object.entries(beforeEntries).every(
        ([key, value]) =>
          Object.hasOwn(afterEntries, key) && isDeepStrictEqual(afterEntries[key], value),
      ) &&
      Object.keys(afterEntries).every(key => Object.hasOwn(beforeEntries, key) || admitsKey(key))
    );
  }

  private static fieldOnlyAdds(field: string, sides: PackageJsonSides<unknown>): boolean {
    if (isDeepStrictEqual(sides.before, sides.after)) {
      return true;
    }
    if (!PackageJsonChange.isAddableField(field)) {
      return false;
    }
    switch (field) {
      case PackageJsonAddableField.Bin:
        return PackageJsonChange.entriesOnlyAdd(sides, () => true);
      case PackageJsonAddableField.Dependencies:
      case PackageJsonAddableField.DevDependencies:
      case PackageJsonAddableField.OptionalDependencies:
      case PackageJsonAddableField.PeerDependencies:
      case PackageJsonAddableField.Scripts:
        return PackageJsonChange.entriesOnlyAdd(
          { ...sides, before: sides.before === undefined ? {} : sides.before },
          () => true,
        );
      case PackageJsonAddableField.Exports:
        return PackageJsonChange.entriesOnlyAdd(sides, key => key.startsWith('.'));
    }
  }

  private static isAddableField(field: string): field is PackageJsonAddableField {
    return AddableFields.has(field);
  }

  private static objectOf(text: null | string): null | Readonly<Partial<Record<string, unknown>>> {
    if (text === null) {
      return null;
    }
    const json = parseJson(text);
    return json.error === undefined ? PackageJsonChange.entriesOf(json.data) : null;
  }

  public static of(texts: PackageJsonSides<null | string>): PackageJsonChange {
    return new PackageJsonChange(texts);
  }
}
