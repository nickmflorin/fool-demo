import type { FakeGit, FakeGitCall, FakeGitReply } from './fake-git.mts';

import { CommandError } from '../git/runner.mts';

export interface FakeChange {
  readonly mode: string;
  readonly path: string;
  readonly status: string;
}

export interface FakeCommit {
  readonly changes: readonly FakeChange[];
  readonly tree: string;
}

export interface FakeStash {
  readonly added: readonly string[];
  readonly sha: string;
  readonly staged: readonly string[];
  readonly subject: string;
  readonly unstaged: readonly string[];
  readonly untracked: null | readonly string[];
}

export interface OutgoingCheckout {
  readonly commits: Readonly<Partial<Record<string, FakeCommit>>>;
  readonly deletedOnDisk: readonly string[];
  readonly headTree: string;
  readonly indexTree: string;
  readonly made: Omit<FakeStash, 'subject'>;
  readonly mergeAuthored: null | readonly string[];
  readonly movedInIndex: readonly string[];
  readonly movedInWorktree: readonly string[];
  readonly root: string;
  readonly staged: readonly FakeChange[];
  readonly stashes: readonly FakeStash[];
  readonly status: readonly string[];
  readonly unstaged: readonly string[];
  readonly worktrees: string;
}

export interface OutgoingScript {
  readonly set: (change: Partial<OutgoingCheckout>) => void;
  readonly stashes: () => readonly FakeStash[];
}

const ZeroId = '0'.repeat(40);

export const nulListingOf = (paths: readonly string[]): string =>
  paths.map(path => `${path}\0`).join('');

export const rawListingOf = (changes: readonly FakeChange[]): string =>
  changes
    .map(({ mode, path, status }) => `:100644 ${mode} ${ZeroId} ${ZeroId} ${status}\0${path}\0`)
    .join('');

export const quietCheckout = (root: string): OutgoingCheckout => ({
  commits: {},
  deletedOnDisk: [],
  headTree: 'c'.repeat(40),
  indexTree: 'b'.repeat(40),
  made: { added: [], sha: 'a'.repeat(40), staged: [], unstaged: [], untracked: [] },
  mergeAuthored: null,
  movedInIndex: [],
  movedInWorktree: [],
  root,
  staged: [],
  stashes: [],
  status: [],
  unstaged: [],
  worktrees: `worktree ${root}\n`,
});

const failureOf = ({ args }: FakeGitCall, detail: string): CommandError =>
  new CommandError({ args, command: 'git', detail, status: 128, stdout: '' });

const stashIndexOf = (ref: string): number => Number(/\{(\d+)\}/.exec(ref)?.at(1));

export const scriptOutgoing = (fake: FakeGit, initial: OutgoingCheckout): OutgoingScript => {
  let state = initial;

  const stashOf = (revision: string): FakeStash | undefined =>
    [...state.stashes, { ...state.made, subject: '' }].find(
      stash => stash.sha === revision.replace(/\^\d$/, ''),
    );

  const revParse = (call: FakeGitCall): FakeGitReply => {
    const target = String(call.args.at(-1));
    if (call.args.includes('--show-toplevel')) {
      return `${state.root}\n`;
    }
    if (call.args.includes('--git-path')) {
      return call.args
        .filter(arg => arg !== 'rev-parse' && arg !== '--git-path')
        .map(name => `.git/${name}\n`)
        .join('');
    }
    if (target === 'MERGE_HEAD') {
      return state.mergeAuthored === null ? null : `${ZeroId}\n`;
    }
    if (target.startsWith('stash@{')) {
      const entry = state.stashes.at(stashIndexOf(target));
      return entry === undefined
        ? failureOf(call, `fatal: bad revision '${target}'`)
        : `${entry.sha}\n`;
    }
    if (call.args.includes('--verify')) {
      const sha = target.replace('^{commit}', '');
      return state.commits[sha] === undefined ? null : `${sha}\n`;
    }
    return call.args
      .filter(arg => arg.endsWith('^{tree}'))
      .map(arg => {
        const revision = arg.replace('^{tree}', '');
        return `${revision === 'HEAD' ? state.headTree : (state.commits[revision]?.tree ?? '')}\n`;
      })
      .join('');
  };

  const stash = (call: FakeGitCall): FakeGitReply => {
    const verb = String(call.args.at(call.args.indexOf('stash') + 1));
    const message = String(call.args.at(call.args.indexOf('--message') + 1));
    const last = String(call.args.at(-1));
    switch (verb) {
      case 'create':
        return `${state.made.sha}\n`;
      case 'drop':
        state = {
          ...state,
          stashes: state.stashes.filter((_entry, index) => index !== stashIndexOf(last)),
        };
        return '';
      case 'list':
        return state.stashes
          .map(({ sha, subject }, index) => `stash@{${String(index)}}\t${sha}\t${subject}\n`)
          .join('');
      case 'push':
        state = {
          ...state,
          stashes: [{ ...state.made, subject: `On main: ${message}` }, ...state.stashes],
        };
        return '';
      case 'store':
        state = {
          ...state,
          stashes: [{ ...state.made, sha: last, subject: message }, ...state.stashes],
        };
        return '';
      default:
        return failureOf(call, `fatal: no reply scripted for stash ${verb}`);
    }
  };

  const diffTree = (call: FakeGitCall): FakeGitReply => {
    const object = String(call.args.at(-1));
    const held = stashOf(object);
    if (held === undefined) {
      return failureOf(call, `fatal: bad object ${object}`);
    }
    if (call.args.includes('--diff-filter=A')) {
      return nulListingOf(held.added);
    }
    return nulListingOf(object === held.sha ? held.unstaged : held.staged);
  };

  const lsTree = (call: FakeGitCall): FakeGitReply => {
    const untracked = stashOf(String(call.args.at(-1)))?.untracked ?? null;
    return untracked === null ? null : nulListingOf(untracked);
  };

  const diff = ({ args }: FakeGitCall): FakeGitReply => {
    if (args.includes('--raw')) {
      return rawListingOf(state.staged);
    }
    if (args.includes('MERGE_HEAD')) {
      return nulListingOf(state.mergeAuthored ?? []);
    }
    if (args.includes('--diff-filter=D')) {
      return nulListingOf(state.deletedOnDisk);
    }
    return nulListingOf(
      args.includes('--ignore-submodules') ? state.movedInWorktree : state.unstaged,
    );
  };

  const checkout = ({ input }: FakeGitCall): FakeGitReply => {
    const paths = (input ?? '').split('\0');
    state = { ...state, unstaged: state.unstaged.filter(path => !paths.includes(path)) };
    return '';
  };

  const log = ({ args }: FakeGitCall): FakeGitReply => {
    const range = String(args.find(arg => arg !== 'log' && !arg.startsWith('-')));
    return rawListingOf(state.commits[String(range.split('..').at(-1))]?.changes ?? []);
  };

  fake
    .on('rev-parse', revParse)
    .on('stash', stash)
    .on('diff-tree', diffTree)
    .on('ls-tree', lsTree)
    .on('diff', diff)
    .on('checkout', checkout)
    .on('log', log)
    .on('status', () => state.status.map(line => `${line}\n`).join(''))
    .on('write-tree', () => `${state.indexTree}\n`)
    .on('worktree', () => state.worktrees)
    .on('diff-index', () => nulListingOf(state.movedInIndex))
    .on('read-tree', '')
    .on('restore', '');
  return {
    set: change => {
      state = { ...state, ...change };
    },
    stashes: () => state.stashes,
  };
};
