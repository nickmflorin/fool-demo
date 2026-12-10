import type { InvalidFileError, Result, UnreadableFileError } from '@tooling/lib/errors';
import { FileNotFoundError } from '@tooling/lib/errors';
import type { JsonSchema } from '@tooling/lib/json-file';
import { readJsonFile } from '@tooling/lib/json-file';

import { Lazy } from './lazy.mts';
import { Model } from './model.mts';

/**
 * Defines the failures reading a model's file admits.
 */
export type JsonFileModelError = FileNotFoundError | InvalidFileError | UnreadableFileError;

/**
 * Defines what a concrete JSON-file model provides beside its constructor: the schema its file is
 * checked against, and what an absent file reads as.
 *
 * TypeScript has no abstract static member, so the base class requires both through the `this` type
 * of its static methods, and a model that lacks one fails where `at` or `read` is called.
 *
 * @template M The model the class constructs.
 * @template Raw The data the model is built from.
 */
export interface JsonFileModelClass<M, Raw> {
  new (path: string, raw: Lazy<Raw> | Raw): M;
  /**
   * The value a file that does not exist reads as, or null where the file is required.
   */
  readonly absent: null | Raw;
  readonly schema: JsonSchema<Raw>;
}

/**
 * Reads a model from one JSON file.
 */
export abstract class JsonFileModel<Raw> extends Model<Raw> {
  public readonly path: string;

  protected constructor(path: string, raw: Lazy<Raw> | Raw) {
    super(raw);
    this.path = path;
  }

  private static load<M, Raw>(
    cls: JsonFileModelClass<M, Raw>,
    path: string,
  ): Result<Raw, JsonFileModelError> {
    const file = readJsonFile(path, { schema: cls.schema });
    if (file.error !== undefined) {
      return { error: file.error };
    }
    if (file.data !== null) {
      return { data: file.data };
    }
    return cls.absent === null
      ? { error: new FileNotFoundError({ format: 'JSON', path }) }
      : { data: cls.absent };
  }

  /**
   * Builds the model a class names over the file at an absolute path, read on the first member that
   * needs it, so a file that is missing, unreadable or refused by its schema fails where it is
   * used.
   */
  public static at<M, Raw>(this: JsonFileModelClass<M, Raw>, path: string): M {
    return new this(
      path,
      new Lazy(() => {
        const loaded = JsonFileModel.load(this, path);
        if (loaded.error !== undefined) {
          throw loaded.error;
        }
        return loaded.data;
      }),
    );
  }

  /**
   * Builds the model a class names over the file at an absolute path, read at once, returning the
   * failure a consumer expects rather than throwing it.
   */
  public static read<M, Raw>(
    this: JsonFileModelClass<M, Raw>,
    path: string,
  ): Result<M, JsonFileModelError> {
    const loaded = JsonFileModel.load(this, path);
    return loaded.error === undefined
      ? { data: new this(path, loaded.data) }
      : { error: loaded.error };
  }
}
