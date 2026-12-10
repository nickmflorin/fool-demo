import type {
  EntryOf,
  IdentifierOf,
  Identifiers,
  RegistersEvery,
  RegistryEntry,
} from '@larder/node-lib/registry';

import type { GeneratedPageId, GeneratedPages } from '../../config/pages.mts';

/**
 * Defines the documentation a vocabulary entry carries into its generated page table.
 */
export interface VocabularyDocs {
  readonly meaning: string;
}

/**
 * Defines a registry entry whose value a vocabulary documents with a meaning.
 */
export interface VocabularyEntry<Id extends string = string> extends RegistryEntry<Id> {
  readonly docs: VocabularyDocs;
}

/**
 * Extracts the fields of a vocabulary entry that a table column can show, which exclude its id and
 * its documentation.
 */
export type VocabularyProps<Entry extends VocabularyEntry> = Omit<Entry, 'docs' | 'id'>;

/**
 * Maps each field of a props shape to the table column that shows it, with an optional formatter
 * typed to that field's value.
 *
 * A union of columns written without the field type parameter would leave the formatter's parameter
 * as `never`, since a call on a union of functions needs an argument every one of them accepts.
 */
export type VocabularyFieldColumn<Props, Field extends keyof Props> = {
  readonly [Key in Field]: {
    readonly field: Key;
    readonly format?: (value: Props[Key]) => string;
    readonly header: string;
  };
}[Field];

/**
 * Resolves the column a vocabulary may declare for any displayed field of its entries.
 */
export type VocabularyColumn<Entry extends VocabularyEntry> = VocabularyFieldColumn<
  VocabularyProps<Entry>,
  keyof VocabularyProps<Entry>
>;

type GeneratedPageEntry<Page extends GeneratedPageId> = EntryOf<
  (typeof GeneratedPages)['all'],
  Page
>;

/**
 * Resolves the names of the generated regions a page declares.
 */
export type GeneratedRegion<Page extends GeneratedPageId> = Page extends GeneratedPageId
  ? GeneratedPageEntry<Page>['regions'][keyof GeneratedPageEntry<Page>['regions']]
  : never;

/**
 * Defines the options that declare a vocabulary: its entries, the columns its table shows and the
 * page region it renders into.
 */
export interface VocabularyDefinition<
  Ids extends Identifiers,
  Entries extends readonly VocabularyEntry<IdentifierOf<Ids>>[],
  Page extends GeneratedPageId,
> {
  readonly columns?: readonly VocabularyColumn<Entries[number]>[];
  readonly entries: Entries & RegistersEvery<Ids, Entries>;
  readonly ids: Ids;
  readonly keyHeader: string;
  readonly meaningHeader?: string;
  readonly page: Page;
  readonly region: GeneratedRegion<Page>;
  readonly source?: string;
}

/**
 * Defines the markdown table a vocabulary generates, with the entry ids it must list.
 */
export interface VocabularyTable {
  readonly body: string;
  readonly expectedKeys: readonly string[];
}

/**
 * Defines a vocabulary's table together with the phrase naming what the table is generated from.
 */
export interface VocabularyRendering extends VocabularyTable {
  readonly source: string;
}

/**
 * Defines what a consumer reads of a vocabulary whatever entry type it was declared over.
 */
export interface IVocabulary {
  meaningTable(): string;
  readonly page: GeneratedPageId;
  readonly region: GeneratedRegion<GeneratedPageId>;
  render(): VocabularyRendering;
  table(): VocabularyTable;
}
