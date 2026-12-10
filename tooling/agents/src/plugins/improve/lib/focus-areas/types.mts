import type { Finding, FocusArea } from '../schema/types.mts';

export type FocusDefinition = Pick<
  FocusArea,
  'examples' | 'id' | 'name' | 'not' | 'status' | 'triggers' | 'watch'
>;

export type SettingsSource = 'committed' | 'local-settings';

export type CommittedFileSource = 'committed-file';

export type FocusSource = 'ledger' | CommittedFileSource | SettingsSource;

export type SettingsFocusArea = {
  readonly definition: FocusDefinition;
  readonly entry?: never;
  readonly file: string;
  readonly id: string;
  readonly rel: string;
  readonly source: CommittedFileSource | SettingsSource;
};

/**
 * Defines the focus areas one settings source declares, with the findings raised while reading it.
 *
 * Only the local settings file holds the suppressed list, which {@link FocusSettings} adds.
 */
export type FocusEntries = {
  readonly areas: readonly SettingsFocusArea[];
  readonly findings: readonly Finding[];
};

export type FocusSettings = FocusEntries & {
  readonly suppressed: readonly string[];
};

export type SettingsFile = {
  readonly file: string;
  readonly rel: string;
  readonly source: SettingsSource;
};

export type FocusDefinitionFile = {
  readonly file: string;
  readonly rel: string;
  readonly source: SettingsFocusArea['source'];
};

export type SettingsEntry = Pick<FocusDefinition, 'name' | 'not' | 'watch'> & {
  readonly examples: readonly string[] | undefined;
};
