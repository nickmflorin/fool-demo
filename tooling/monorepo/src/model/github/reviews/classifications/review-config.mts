import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';

import type { Result } from '@tooling/lib/errors';
import { FileNotFoundError, InvalidFileError, UnreadableFileError } from '@tooling/lib/errors';

import type {
  LoadedReviewPresets,
  ReviewConfig,
  ReviewConfigImporter,
  ReviewConfigLoadOptions,
  ReviewConfigWarning,
  ReviewLocalConfigSource,
  ReviewOverrides,
  ReviewPresetsLoad,
} from './types.mts';
import type { z } from 'zod';

import {
  LocalPrWorkflowConfigEnvironmentVariable,
  LocalPrWorkflowConfigFile,
} from '../../../../config/pr-workflow.mts';
import { DefaultReviewConfig } from '../../../../config/review-selection.mts';
import { Lazy } from '../../../base/index.mts';

import { ReviewChecksSettings } from './review-checks-settings.mts';
import { ReviewConfigModuleSchema, ReviewOverridesModuleSchema } from './schemas.mts';

const ignoredWarningOf = ({ cause, message }: Error): ReviewConfigWarning =>
  cause === undefined
    ? { message: `${message} It is ignored.` }
    : { cause, message: `${message} It is ignored.` };

const issueLineOf = ({ message, path }: z.ZodIssue): string =>
  path.length === 0 ? message : `${path.join('.')}: ${message}`;

const defaultExportOf = <Data,>(
  schema: z.ZodType<{ readonly default: Data }>,
  namespace: unknown,
  path: string,
): Result<Data, InvalidFileError> => {
  const parsed = schema.safeParse(namespace);
  return parsed.success
    ? { data: parsed.data.default }
    : {
        error: new InvalidFileError({
          cause: parsed.error,
          fileName: basename(path),
          issues: parsed.error.issues.map(issueLineOf),
          path,
        }),
      };
};

/**
 * Owns the review config the `review` key of the committed pull request workflow config module
 * declares.
 */
export class ReviewConfigFile {
  static readonly #none = new Lazy<LoadedReviewPresets>(() =>
    Object.freeze({
      checks: ReviewChecksSettings.of({
        committed: DefaultReviewConfig,
        effective: DefaultReviewConfig,
      }),
      config: DefaultReviewConfig,
      warnings: [],
    }),
  );
  readonly #config: ReviewConfig;

  private constructor(config: ReviewConfig) {
    this.#config = config;
  }

  /**
   * The loaded presets that stand in where a review names no preset.
   */
  public static get none(): LoadedReviewPresets {
    return ReviewConfigFile.#none.value;
  }

  public get config(): ReviewConfig {
    return this.#config;
  }

  static async #imported(
    path: string,
    importModule: ReviewConfigImporter,
  ): Promise<Result<unknown, UnreadableFileError>> {
    try {
      return { data: await importModule(path) };
    } catch (error) {
      return { error: new UnreadableFileError({ cause: error, fileName: basename(path), path }) };
    }
  }

  static async #read(
    path: string,
    importModule: ReviewConfigImporter,
  ): Promise<Result<ReviewConfigFile, InvalidFileError | UnreadableFileError>> {
    const imported = await ReviewConfigFile.#imported(path, importModule);
    return imported.error === undefined ? ReviewConfigFile.ofModule(imported.data, path) : imported;
  }

  static async #readOverrides(
    path: string,
    importModule: ReviewConfigImporter,
  ): Promise<Result<ReviewOverrides, InvalidFileError | UnreadableFileError>> {
    const imported = await ReviewConfigFile.#imported(path, importModule);
    if (imported.error !== undefined) {
      return imported;
    }
    const parsed = defaultExportOf(ReviewOverridesModuleSchema, imported.data, path);
    return parsed.error === undefined ? { data: parsed.data.review ?? {} } : parsed;
  }

  /**
   * Loads the committed config and lays the local config's overrides over it.
   */
  public static async load({
    committedPath,
    importModule,
    localNamedExplicitly,
    localPath,
  }: ReviewConfigLoadOptions): Promise<
    Result<LoadedReviewPresets, InvalidFileError | UnreadableFileError>
  > {
    const [committed, local] = await Promise.all([
      ReviewConfigFile.#read(committedPath, importModule),
      existsSync(localPath) ? ReviewConfigFile.#readOverrides(localPath, importModule) : null,
    ]);
    if (committed.error !== undefined) {
      return committed;
    }
    const { config } = committed.data;
    const checks = ReviewChecksSettings.of({ committed: config, effective: config });
    if (local === null) {
      return {
        data: {
          checks,
          config,
          warnings: localNamedExplicitly
            ? [
                ignoredWarningOf(
                  new FileNotFoundError({ fileName: basename(localPath), path: localPath }),
                ),
              ]
            : [],
        },
      };
    }
    if (local.error !== undefined) {
      return { data: { checks, config, warnings: [ignoredWarningOf(local.error)] } };
    }
    const effective = committed.data.overriddenBy(local.data);
    return {
      data: {
        checks: ReviewChecksSettings.of({ committed: config, effective }),
        config: effective,
        warnings: [],
      },
    };
  }

  /**
   * Resolves the path of the local pull request workflow config for the checkout at `root`, and
   * whether the caller named that path rather than taking the default.
   *
   * The default is the main checkout's copy: the file is gitignored, and git leaves an ignored file
   * out of every checkout but the one that created it.
   */
  public static localConfigOf(
    source: ReviewLocalConfigSource,
    root: string,
  ): Pick<ReviewConfigLoadOptions, 'localNamedExplicitly' | 'localPath'> {
    if (source.localPath !== undefined) {
      return source;
    }
    const named = source.environment[LocalPrWorkflowConfigEnvironmentVariable];
    return named === undefined
      ? {
          localNamedExplicitly: false,
          localPath: join(source.mainCheckoutRoot ?? root, LocalPrWorkflowConfigFile),
        }
      : { localNamedExplicitly: true, localPath: named };
  }

  /**
   * Reads the review config the `review` key of a pull request workflow config module's default
   * export declares, or fails with an {@link InvalidFileError} where the export does not match the
   * config's schema.
   */
  public static ofModule(
    namespace: unknown,
    path: string,
  ): Result<ReviewConfigFile, InvalidFileError> {
    const parsed = defaultExportOf(ReviewConfigModuleSchema, namespace, path);
    return parsed.error === undefined ? { data: new ReviewConfigFile(parsed.data.review) } : parsed;
  }

  /**
   * Loads the review presets through `load` where a preset is named, and returns
   * {@link ReviewConfigFile.none} without loading where `presets` is undefined.
   */
  public static presetsFor<Failure extends Error>(
    presets: readonly string[] | undefined,
    load: ReviewPresetsLoad<Failure>,
  ): Promise<Result<LoadedReviewPresets, Failure>> {
    return presets === undefined ? Promise.resolve({ data: ReviewConfigFile.none }) : load();
  }

  /**
   * Lays a machine-local file's overrides over this config.
   */
  public overriddenBy({ checks, parallel, presets, refutation }: ReviewOverrides): ReviewConfig {
    return {
      ...this.#config,
      checks: {
        correctness: {
          effort: {
            code: checks?.correctness?.effort?.code ?? this.#config.checks.correctness.effort.code,
            prose:
              checks?.correctness?.effort?.prose ?? this.#config.checks.correctness.effort.prose,
          },
          run: checks?.correctness?.run ?? this.#config.checks.correctness.run,
          tests: checks?.correctness?.tests ?? this.#config.checks.correctness.tests,
        },
        lenses: {
          mode: checks?.lenses?.mode ?? this.#config.checks.lenses.mode,
          run: checks?.lenses?.run ?? this.#config.checks.lenses.run,
          tests: checks?.lenses?.tests ?? this.#config.checks.lenses.tests,
        },
        rules: {
          run: checks?.rules?.run ?? this.#config.checks.rules.run,
          tests: checks?.rules?.tests ?? this.#config.checks.rules.tests,
        },
      },
      parallel: {
        maxSessions: parallel?.maxSessions ?? this.#config.parallel.maxSessions,
        maxSubagents: parallel?.maxSubagents ?? this.#config.parallel.maxSubagents,
        mode: parallel?.mode ?? this.#config.parallel.mode,
      },
      presets: { ...this.#config.presets, ...presets },
      refutation: refutation ?? this.#config.refutation,
    };
  }
}
