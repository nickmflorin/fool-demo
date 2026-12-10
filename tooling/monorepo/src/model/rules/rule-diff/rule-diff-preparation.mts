import type {
  RuleDiffFileTask,
  RuleDiffPreparationSources,
  RuleDiffPreparedFile,
} from './types.mts';

import { RuleDiffMaxDiffCharacters } from '../../../config/checks.mts';
import { RuleId } from '../../../config/generated/rule-ids.mts';
import { Lazy } from '../../base/index.mts';

import { RuleDiffFileJudge } from './rule-diff-file-judge.mts';
import { buildRuleDiffPrompt } from './rule-diff-prompt.mts';
import { RuleDiffPromptKind } from './types.mts';

interface RuleDiffFileSources extends Omit<RuleDiffPreparationSources, 'files'> {
  readonly blob: string;
  readonly diff: string;
  readonly headBlob: string;
}

const AbsentBlob = '';

/**
 * Prepares the files a rule-diff run judges: for each file a `diff` rule governs and whose diff is
 * not empty, a prompt, the key its verdict is stored under and the rules it carries, each with its
 * stem and requirement lines, from which the run's stems are read. A file whose diff cannot be read
 * is withheld and noted as unreadable.
 *
 * A file's prompt lists the deprecated names only where the rules governing the file include
 * `deprecated-apis`.
 */
export class RuleDiffPreparation {
  readonly #files: readonly RuleDiffPreparedFile[];
  readonly #oversized = new Lazy((): readonly string[] =>
    this.#files.flatMap(file =>
      file.built.kind === RuleDiffPromptKind.Skipped ? [file.path] : [],
    ),
  );
  readonly #tasks = new Lazy((): readonly RuleDiffFileTask[] =>
    this.#files.flatMap(({ built, ...file }) =>
      built.kind === RuleDiffPromptKind.Prompt ? [{ ...file, prompt: built.prompt }] : [],
    ),
  );
  readonly #stems = new Lazy((): readonly string[] => [
    ...new Set(this.#tasks.value.flatMap(task => RuleDiffFileJudge.stemsOf(task))),
  ]);
  readonly #unreadable: readonly string[];

  private constructor(files: readonly RuleDiffPreparedFile[], unreadable: readonly string[]) {
    this.#files = files;
    this.#unreadable = unreadable;
  }

  public get notes(): readonly string[] {
    const skipped = this.oversized.join(', ');
    return [
      ...(skipped === ''
        ? []
        : [`rule-diff skipped, diff over ${RuleDiffMaxDiffCharacters} characters: ${skipped}`]),
      ...this.#unreadable.map(path => `rule-diff skipped ${path}: could not read its diff`),
    ];
  }

  public get oversized(): readonly string[] {
    return this.#oversized.value;
  }

  public get stems(): readonly string[] {
    return this.#stems.value;
  }

  public get tasks(): readonly RuleDiffFileTask[] {
    return this.#tasks.value;
  }

  /**
   * The paths of the governed files whose diff could not be read.
   */
  public get unreadable(): readonly string[] {
    return this.#unreadable;
  }

  static #preparedOf(
    path: string,
    { blob, blobsBeforeRewrite, deprecations, diff, headBlob, selections }: RuleDiffFileSources,
  ): RuleDiffPreparedFile[] {
    if (diff.trim() === '') {
      return [];
    }
    const rules = selections.flatMap(selection =>
      selection.paths.includes(path)
        ? [
            {
              card: selection.rule.card.text,
              paths: [path],
              requirements: selection.rule.card.requirements,
              stem: selection.rule.stem,
            },
          ]
        : [],
    );
    const deprecatedNames = rules.some(rule => rule.stem === RuleId.DeprecatedApis)
      ? deprecations.names
      : [];
    const blobBeforeRewrite = blobsBeforeRewrite.get(path);
    return [
      {
        built: buildRuleDiffPrompt(rules, [{ diff, path }], { deprecatedNames }),
        headBlob,
        key: RuleDiffFileJudge.keyOf({ blob, deprecatedNames, headBlob, path, rules }),
        path,
        rewrittenFrom:
          blobBeforeRewrite === undefined || blobBeforeRewrite === blob
            ? null
            : RuleDiffFileJudge.keyOf({
                blob: blobBeforeRewrite,
                deprecatedNames,
                headBlob,
                path,
                rules,
              }),
        rules: rules.map(({ requirements, stem }) => ({ requirements, stem })),
      },
    ];
  }

  public static of({ files, ...sources }: RuleDiffPreparationSources): RuleDiffPreparation {
    const selected = new Set(sources.selections.flatMap(selection => selection.paths));
    const read = files.flatMap(file =>
      selected.has(file.path)
        ? [{ diff: sources.checkout.diffOf(file.path), path: file.path }]
        : [],
    );
    const readable = read.flatMap(({ diff, path }) => (diff === null ? [] : [{ diff, path }]));
    const paths = readable.map(file => file.path);
    const blobs = sources.checkout.blobsOf(paths, { staged: false });
    const heads = sources.checkout.headBlobsOf(paths);
    return new RuleDiffPreparation(
      readable.flatMap(({ diff, path }) =>
        RuleDiffPreparation.#preparedOf(path, {
          ...sources,
          blob: blobs.get(path) ?? AbsentBlob,
          diff,
          headBlob: heads.get(path) ?? AbsentBlob,
        }),
      ),
      read.flatMap(({ diff, path }) => (diff === null ? [path] : [])),
    );
  }
}
