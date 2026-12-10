import type { IdentifierOf, Identifiers, Registry } from '@larder/node-lib/registry';
import { defineRegistry } from '@larder/node-lib/registry';
import { code, table } from '@tooling/lib/markdown';

import type {
  GeneratedRegion,
  IVocabulary,
  VocabularyColumn,
  VocabularyDefinition,
  VocabularyEntry,
  VocabularyFieldColumn,
  VocabularyProps,
  VocabularyRendering,
  VocabularyTable,
} from './types.mts';
import type { GeneratedPageId } from '../../config/pages.mts';

import { Lazy } from '../base/index.mts';

const DefaultMeaningHeader = 'Meaning';

const DefaultSource = 'the vocabulary constants';

interface VocabularyOptions<Ids extends Identifiers, Entries extends readonly VocabularyEntry[]> {
  readonly columns: readonly VocabularyColumn<Entries[number]>[];
  readonly keyHeader: string;
  readonly meaningHeader: string;
  readonly page: GeneratedPageId;
  readonly region: GeneratedRegion<GeneratedPageId>;
  readonly registry: Registry<Ids, Entries>;
  readonly source: string;
}

const cellOf = <Props, Field extends keyof Props>(
  column: VocabularyFieldColumn<Props, Field>,
  props: NoInfer<Props>,
): string => {
  const value = props[column.field];
  return column.format === undefined ? String(value) : column.format(value);
};

/**
 * Owns the typed entries of one vocabulary and renders them as the table of one generated page
 * region, or as a table of only each entry's key and meaning.
 */
export class Vocabulary<
  Ids extends Identifiers,
  Entries extends readonly VocabularyEntry[],
> implements IVocabulary {
  readonly #options: VocabularyOptions<Ids, Entries>;
  readonly #table = new Lazy(
    (): VocabularyTable => ({
      body: table(
        [
          this.#options.keyHeader,
          ...this.#options.columns.map(column => column.header),
          this.#options.meaningHeader,
        ],
        [...this.#options.registry.all].map(entry => [
          code(entry.id),
          ...this.#options.columns.map(column =>
            cellOf<VocabularyProps<Entries[number]>, keyof VocabularyProps<Entries[number]>>(
              column,
              entry,
            ),
          ),
          entry.docs.meaning,
        ]),
      ),
      expectedKeys: this.#options.registry.all.map(entry => entry.id),
    }),
  );

  private constructor(options: VocabularyOptions<Ids, Entries>) {
    this.#options = options;
  }

  public get page(): GeneratedPageId {
    return this.#options.page;
  }

  public get region(): GeneratedRegion<GeneratedPageId> {
    return this.#options.region;
  }

  public static define<
    const Ids extends Identifiers,
    const Entries extends readonly VocabularyEntry<IdentifierOf<Ids>>[],
    const Page extends GeneratedPageId,
  >({
    columns = [],
    entries,
    ids,
    keyHeader,
    meaningHeader = DefaultMeaningHeader,
    page,
    region,
    source = DefaultSource,
  }: VocabularyDefinition<Ids, Entries, Page>): Vocabulary<Ids, Entries> {
    return new Vocabulary<Ids, Entries>({
      columns,
      keyHeader,
      meaningHeader,
      page,
      region,
      registry: defineRegistry<Ids, Entries>(ids, entries),
      source,
    });
  }

  public meaningTable(): string {
    return table(
      [this.#options.keyHeader, this.#options.meaningHeader],
      [...this.#options.registry.all].map(entry => [code(entry.id), entry.docs.meaning]),
    );
  }

  public render(): VocabularyRendering {
    return { ...this.table(), source: this.#options.source };
  }

  public table(): VocabularyTable {
    return this.#table.value;
  }
}
