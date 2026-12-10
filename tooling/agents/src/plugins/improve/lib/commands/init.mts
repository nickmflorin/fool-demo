import fs from 'node:fs';
import path from 'node:path';

import { defineCommand, noExtraPositionals, refuse, succeed } from '../cli/command.mts';
import { writeFileAtomic } from '../formats/yaml.mts';
import { createGit } from '../git/git.mts';
import { serializeDocument } from '../ledger/ledger.mts';
import {
  configPath,
  focusAreasDir,
  IgnoreLine,
  LedgerRelative,
  legacyLedgerExists,
  LegacyLedgerRelative,
  locateLedger,
  sessionsDir,
} from '../ledger/paths.mts';
import { defaultConfig } from '../ledger/templates.mts';

export const help = [
  {
    prints: 'The root path, and the ignore line to add on refusal',
    section: 'Ledger',
    usage: 'init',
    writes:
      'Creates the ledger root, `config.yaml` from the template, empty `focus-areas/` and ' +
      '`sessions/`. Instead moves a ledger found in `.claude/local/improve` to the root when the ' +
      'root does not exist. Refuses when the path is not ignored by git, when not in a git ' +
      'repository, or when the root already exists',
  },
];

export const run = defineCommand({
  run: (args, io) => {
    noExtraPositionals(args, 0);
    const located = locateLedger(io.cwd);
    if (!located.ok) {
      refuse('not inside a git repository');
    }
    const git = createGit(located.checkout);
    if (!git.isIgnored(LedgerRelative)) {
      refuse(
        `${located.root} is not ignored by git; add this line to ${located.checkout}/.gitignore: ` +
          `${IgnoreLine}`,
        { data: { ignoreLine: IgnoreLine, root: located.root } },
      );
    }
    if (fs.existsSync(located.root)) {
      refuse(`a ledger already exists at ${located.root}`, { data: { root: located.root } });
    }
    if (legacyLedgerExists(located.checkout)) {
      const legacyRoot = path.join(located.checkout, LegacyLedgerRelative);
      fs.mkdirSync(path.dirname(located.root), { recursive: true });
      fs.renameSync(legacyRoot, located.root);
      return succeed(`moved the ledger from ${legacyRoot} to ${located.root}`, {
        from: legacyRoot,
        root: located.root,
      });
    }
    fs.mkdirSync(focusAreasDir(located.root), { recursive: true });
    fs.mkdirSync(sessionsDir(located.root), { recursive: true });
    writeFileAtomic(configPath(located.root), serializeDocument('config', defaultConfig(io.now())));
    return succeed(`created the ledger at ${located.root}`, { root: located.root });
  },
});
