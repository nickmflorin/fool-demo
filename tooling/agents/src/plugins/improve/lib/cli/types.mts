import type { FocusSettings } from '../focus-areas/types.mts';
import type { Git } from '../git/types.mts';
import type { IssueSearch } from '../issues/search.mts';
import type { LedgerLockOptions } from '../ledger/lock.mts';
import type { Ledger, Status } from '../ledger/types.mts';

export type OptionValue = string | true;

export type Args = {
  readonly all: (key: string) => OptionValue[];
  readonly get: (key: string) => OptionValue | undefined;
  readonly has: (key: string) => boolean;
  readonly options: Record<string, OptionValue[]>;
  readonly positionals: string[];
};

export type ParsedArgv =
  | { readonly args: Args; readonly message?: never; readonly ok: true }
  | { readonly args?: never; readonly message: string; readonly ok: false };

export interface CliInput {
  readonly argv: readonly string[];
  readonly cwd: string;
  readonly environment: NodeJS.ProcessEnv;
  readonly issueSearch?: IssueSearch;
}

export type Io = {
  readonly cwd: string;
  readonly issueSearch: IssueSearch;
  readonly now: () => Date;
  readonly pluginRoot: string;
};

export type CommandData = Record<string, unknown>;

export type CommandResult = {
  readonly data: CommandData | null;
  readonly exitCode?: number;
  readonly message: string;
  readonly notice?: string;
  readonly ok: boolean;
};

export type SuccessResult = {
  readonly data: CommandData;
  readonly message: string;
  readonly ok: true;
};

export type EmittedResult = {
  readonly data?: unknown;
  readonly exitCode?: number;
  readonly message?: string;
  readonly notice?: string;
  readonly ok: boolean;
};

export type CommandRun = (args: Args, io: Io) => Promise<CommandResult>;

export type CommandBody = (args: Args, io: Io) => CommandResult | Promise<CommandResult>;

export interface CommandDefinition {
  readonly lock?: LedgerLockOptions;
  readonly options?: readonly string[];
  readonly run: CommandBody;
}

export type HelpRow = {
  readonly prints: string;
  readonly section: string;
  readonly usage: string;
  readonly writes: string;
};

export type CommandModule = {
  readonly booleans?: readonly string[];
  readonly help?: readonly HelpRow[];
  readonly run: CommandRun;
};

export interface CommandErrorOptions {
  readonly data?: CommandData | null;
  readonly exitCode?: number | undefined;
}

export type JsonShape = 'array' | 'object';

export type OpenedLedger = {
  readonly checkout: string;
  readonly git: Git;
  readonly ledger: Ledger;
  readonly ok: true;
  readonly result?: never;
  readonly root: string;
  readonly settings: FocusSettings;
  readonly workTree: string;
};

export type OpenResult =
  | OpenedLedger
  | {
      readonly checkout?: never;
      readonly git?: never;
      readonly ledger?: never;
      readonly ok: false;
      readonly result: CommandResult;
      readonly root?: never;
      readonly settings?: never;
      readonly workTree?: never;
    };

export type ObservationSummary = {
  readonly focus: string;
  readonly id: string;
  readonly lastSeen: null | string;
  readonly sightings: number;
  readonly status: Status;
  readonly title: string;
  readonly tracking: string[];
  readonly updated: string;
};
