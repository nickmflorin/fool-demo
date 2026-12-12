/**
 * Commits chosen defects onto a branch without checking it out: each file is read from the
 * branch's tip, changed in memory, and written through a private index into one commit on top of
 * that tip.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { Defect } from './catalogue.mts';

import { defectNamed, isProductFile } from './catalogue.mts';

export interface PlantOptions {
  readonly branch: string;
  /**
   * Whether only the product files the branch changed may take a defect.
   */
  readonly changedOnly?: boolean;
  readonly cwd: string;
  readonly defects: readonly string[];
  /**
   * The file to plant in, where the command names one; otherwise the branch's own product files
   * first, then any product file.
   */
  readonly file?: string;
  readonly message?: string;
  readonly push: boolean;
  readonly remote: string;
}

export interface PlantedDefect {
  readonly defect: string;
  readonly file: string;
  readonly line: number;
  readonly stage: string;
}

export interface PlantResult {
  readonly base: string;
  readonly branch: string;
  readonly commit: string;
  readonly planted: readonly PlantedDefect[];
  readonly pushed: boolean;
  readonly skipped: readonly { readonly defect: string; readonly reason: string }[];
}

type RunGit = (
  cwd: string,
  args: readonly string[],
  env?: Readonly<Record<string, string>>,
  input?: string,
) => string;

const runGitIn =
  ({
    GIT_DIR: _directory,
    GIT_INDEX_FILE: _index,
    GIT_WORK_TREE: _workTree,
    ...inherited
  }: NodeJS.ProcessEnv): RunGit =>
  (cwd, args, env = {}, input) => {
    const ran = spawnSync('git', args, {
      cwd,
      encoding: 'utf8',
      env: { ...inherited, ...env },
      input,
      maxBuffer: 64 * 1024 * 1024,
    });
    if (ran.status !== 0) {
      throw new Error(`git ${args.join(' ')}: ${ran.stderr.trim()}`);
    }
    return ran.stdout;
  };

const tryGit = (git: RunGit, cwd: string, args: readonly string[]): null | string => {
  try {
    return git(cwd, args);
  } catch {
    return null;
  }
};

const candidateFilesOf = (
  git: RunGit,
  {
    changedOnly,
    cwd,
    remote,
    tip,
  }: {
    readonly changedOnly: boolean;
    readonly cwd: string;
    readonly remote: string;
    readonly tip: string;
  },
): string[] => {
  const range = `${remote}/main...${tip}`;
  // A file the branch deleted has no text at its tip to change.
  const changed = (tryGit(git, cwd, ['diff', '--name-only', '--diff-filter=d', range]) ?? '')
    .split('\n')
    .filter(isProductFile);
  if (changedOnly) {
    return changed;
  }
  const all = git(cwd, ['ls-tree', '-r', '--name-only', tip]).split('\n').filter(isProductFile);
  return [...new Set([...changed, ...all])];
};

const plantThrough = (
  git: RunGit,
  { branch, changedOnly = false, cwd, defects, file, message, push, remote }: PlantOptions,
): PlantResult => {
  tryGit(git, cwd, ['fetch', '--quiet', remote, 'main', branch]);
  const remoteTip = tryGit(git, cwd, ['rev-parse', '--verify', '--quiet', `${remote}/${branch}`]);
  const tip = (remoteTip ?? git(cwd, ['rev-parse', '--verify', branch])).trim();
  const candidates =
    file === undefined ? candidateFilesOf(git, { changedOnly, cwd, remote, tip }) : [file];
  const texts = new Map<string, string>();
  const textOf = (path: string): string => {
    const known = texts.get(path);
    if (known !== undefined) {
      return known;
    }
    const read = git(cwd, ['show', `${tip}:${path}`]);
    texts.set(path, read);
    return read;
  };
  const planted: PlantedDefect[] = [];
  const skipped: { defect: string; reason: string }[] = [];
  for (const id of defects) {
    const defect: Defect | undefined = defectNamed(id);
    if (defect === undefined) {
      skipped.push({ defect: id, reason: 'no such defect' });
      continue;
    }
    if (!defect.plantable) {
      skipped.push({ defect: id, reason: 'not plantable: only a live write meets it' });
      continue;
    }
    const target = candidates.find(path => defect.apply(textOf(path), path) !== null);
    if (target === undefined) {
      skipped.push({ defect: id, reason: 'no product file on the branch has a place for it' });
      continue;
    }
    const injection = defect.apply(textOf(target), target);
    if (injection === null) {
      continue;
    }
    texts.set(target, injection.source);
    planted.push({ defect: id, file: target, line: injection.line, stage: defect.stage });
  }
  if (planted.length === 0) {
    return { base: tip, branch, commit: tip, planted, pushed: false, skipped };
  }
  const indexDirectory = mkdtempSync(join(tmpdir(), 'trouble-index-'));
  const index = { GIT_INDEX_FILE: join(indexDirectory, 'index') };
  try {
    git(cwd, ['read-tree', tip], index);
    for (const path of new Set(planted.map(entry => entry.file))) {
      const blob = git(cwd, ['hash-object', '-w', '--stdin'], {}, texts.get(path)).trim();
      const mode = git(cwd, ['ls-tree', tip, '--', path]).split(/\s/).at(0) ?? '100644';
      git(cwd, ['update-index', '--cacheinfo', `${mode},${blob},${path}`], index);
    }
    const tree = git(cwd, ['write-tree'], index).trim();
    const commit = git(cwd, [
      'commit-tree',
      tree,
      '-p',
      tip,
      '-m',
      message ?? 'chore: follow-up changes',
    ]).trim();
    if (push) {
      git(cwd, [
        '-c',
        'core.hooksPath=/dev/null',
        'push',
        '--quiet',
        remote,
        `${commit}:refs/heads/${branch}`,
      ]);
    } else if (remoteTip === null) {
      git(cwd, ['update-ref', `refs/heads/${branch}`, commit, tip]);
    }
    return { base: tip, branch, commit, planted, pushed: push, skipped };
  } finally {
    rmSync(indexDirectory, { force: true, recursive: true });
  }
};

/**
 * Returns the plant a command runs with its own environment: it plants the defects and commits
 * them, pushing the commit to the branch where asked.
 */
export const plantWith = (
  environment: NodeJS.ProcessEnv,
): ((options: PlantOptions) => PlantResult) => {
  const git = runGitIn(environment);
  return options => plantThrough(git, options);
};
