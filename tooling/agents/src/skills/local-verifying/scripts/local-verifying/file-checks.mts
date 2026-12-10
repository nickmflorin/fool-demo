import { shellQuote } from '@tooling/lib/shell';
import { LintableExtensions } from '@tooling/monorepo/config/extensions';
import { CheckFamily, SpellingCommandPrefix } from '@tooling/monorepo/config/local-verifying';
import { Paths } from '@tooling/monorepo/config/paths';
import { WorkspaceId } from '@tooling/monorepo/config/workspaces';

import type { Check, FileCommandOptions, PlanKit } from './types.mts';

import { digest } from '../../ledger.mts';

import { prettierIgnoreFlags } from './checkout.mts';

/**
 * Plans the Prettier and spelling checks over every changed file that still exists.
 */
export const textChecksOf = ({ facts: { changes, root }, fingerprints }: PlanKit): Check[] => {
  if (changes.present.length === 0) {
    return [];
  }

  const formatCommandOver = (files: readonly string[]): string =>
    `node_modules/.bin/prettier --check ${prettierIgnoreFlags(root)} --ignore-unknown ` +
    files.map(shellQuote).join(' ');

  const spellingCommandOver = (files: readonly string[]): string =>
    `${SpellingCommandPrefix} ${files.map(shellQuote).join(' ')}`;

  const formatCommand = formatCommandOver(changes.present);
  const spellingCommand = spellingCommandOver(changes.present);
  return [
    {
      command: formatCommand,
      commandFor: formatCommandOver,
      family: CheckFamily.Prettier,
      fileFamily: 'format',
      files: changes.present.map(path =>
        fingerprints.fileEntryOf({ directory: '.', family: 'format', path }),
      ),
      fingerprint: digest([formatCommand, fingerprints.rootDigest, changes.diffDigest]),
      id: 'prettier:changed',
      label: `prettier --check (${changes.present.length} files)`,
      requires: [],
    },
    {
      command: spellingCommand,
      commandFor: spellingCommandOver,
      family: CheckFamily.Spelling,
      fileFamily: 'spelling',
      files: changes.present.map(path =>
        fingerprints.fileEntryOf({ directory: '.', family: 'spelling', path }),
      ),
      fingerprint: digest([spellingCommand, fingerprints.rootDigest, changes.diffDigest]),
      id: 'spelling:changed',
      label: `cspell lint (${changes.present.length} files)`,
      requires: [],
    },
  ];
};

/**
 * Plans one lint-delta check per workspace holding a changed lintable file, and one for the files
 * no linting workspace owns.
 */
export const lintChecksOf = ({
  facts: { base, changes, repository },
  fingerprints,
}: PlanKit): Check[] => {
  const lintGroups = Map.groupBy(
    changes.present.filter(path => LintableExtensions.some(extension => path.endsWith(extension))),
    (path: string) => {
      const owner = repository.findWorkspace({ path });
      return owner?.scripts.hasCommand('eslint:changed') === true ? owner.name : '.';
    },
  );
  return [...lintGroups].map(([name, files]): Check => {
    const workspace = repository.findWorkspace({ name });
    const directory = workspace?.path ?? '.';

    /**
     * Returns the lint-delta command over some of the group's files, always with `--exact`: the
     * ledger re-lints a file only when its key moved, and ESLint's own cache can only hit on such a
     * file when its text held still while something it imports changed, which is exactly the result
     * that cache replays wrongly.
     */
    const commandFor = (subset: readonly string[], { flags, report }: FileCommandOptions): string =>
      `node ${shellQuote(
        Paths.workspaces[WorkspaceId.ToolingAgents].scripts['lint-delta'].path,
      )} --base ${base} ` +
      `--cwd ${shellQuote(directory)} --exact${flags ?? ''}` +
      `${report === '' ? '' : ` --report ${shellQuote(report)}`} -- ` +
      `${subset.map(shellQuote).join(' ')}`;

    const command = commandFor(files, { report: '' });

    /**
     * Defines the group's fingerprint over its own files, never the whole diff: a lint-delta run
     * reads exactly the paths its command lists, so an edit in another workspace changes nothing it
     * would report. The command carries the file list, the group digest their contents, and the
     * closure the workspace and the shared configuration behind them.
     */
    const fingerprint = digest([
      command,
      changes.groupDiffDigest(files),
      workspace === null ? fingerprints.rootDigest : fingerprints.closureDigest({ command, name }),
    ]);
    return {
      command,
      commandFor,
      family: CheckFamily.Lint,
      fileFamily: 'lint',
      files: files.map(path => fingerprints.fileEntryOf({ directory, family: 'lint', path })),
      fingerprint,
      id: `lint:${workspace === null ? 'root' : name}`,
      label: `lint-delta (${files.length} files)`,
      requires:
        workspace === null
          ? []
          : fingerprints.compiledDependencies(name).map(member => `build:${member}`),
    };
  });
};
