import { spawnSync } from 'node:child_process';

/**
 * Describes one commit as the REST and GraphQL views of a pull request name it.
 */
export interface RemoteCommit {
  readonly authorEmail: string;
  readonly authorName: string;
  readonly date: string;
  readonly message: string;
  readonly parents: readonly string[];
  readonly sha: string;
}

export interface RemoteFile {
  readonly additions: number;
  readonly deletions: number;
  readonly path: string;
  readonly status: 'added' | 'modified' | 'removed' | 'renamed';
}

export interface Signature {
  readonly email: string;
  readonly name: string;
}

const Separator = '\u001f';

const RecordEnd = '\u001e';

/**
 * The bare git repository that stands in for GitHub's copy of the repository: every branch, tag
 * and commit the fake reports is read from it, and a merge on the fake writes to it.
 */
export class BareRemote {
  readonly #path: string;

  private constructor(path: string) {
    this.#path = path;
  }

  public static at(path: string): BareRemote {
    return new BareRemote(path);
  }

  public get path(): string {
    return this.#path;
  }

  public branches(): readonly { readonly name: string; readonly sha: string }[] {
    return this.refs('heads/').map(({ ref, sha }) => ({ name: ref.slice('refs/heads/'.length), sha }));
  }

  public branchSha(branch: string): null | string {
    return this.resolve(`refs/heads/${branch}`);
  }

  public changedFiles(base: string, head: string): readonly RemoteFile[] {
    const mergeBase = this.mergeBase(base, head) ?? base;
    const numstat = this.#git(['diff', '--numstat', '-M', mergeBase, head]) ?? '';
    const names = this.#git(['diff', '--name-status', '-M', mergeBase, head]) ?? '';
    const statuses = new Map<string, RemoteFile['status']>();
    for (const line of names.split('\n').filter(Boolean)) {
      const [code = '', ...paths] = line.split('\t');
      const path = paths.at(-1) ?? '';
      statuses.set(
        path,
        code.startsWith('A') ? 'added' : code.startsWith('D') ? 'removed' : code.startsWith('R') ? 'renamed' : 'modified',
      );
    }
    return numstat
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const [added = '0', deleted = '0', ...rest] = line.split('\t');
        const raw = rest.join('\t');
        const path = raw.includes(' => ') ? raw.replace(/\{?[^{]* => ([^}]*)\}?/, '$1') : raw;
        return {
          additions: Number(added) || 0,
          deletions: Number(deleted) || 0,
          path,
          status: statuses.get(path) ?? 'modified',
        };
      });
  }

  public commit(sha: string): null | RemoteCommit {
    const output = this.#git(['show', '-s', `--format=%H${Separator}%P${Separator}%an${Separator}%ae${Separator}%aI${Separator}%B`, sha]);
    if (output === null) {
      return null;
    }
    const [full = '', parents = '', authorName = '', authorEmail = '', date = '', ...message] = output.split(Separator);
    return { authorEmail, authorName, date, message: message.join(Separator).trimEnd(), parents: parents.split(' ').filter(Boolean), sha: full };
  }

  /**
   * Returns the commits reachable from `head` and not from `base`, oldest first, as GitHub lists a
   * pull request's commits and a comparison's.
   */
  public commitsBetween(base: null | string, head: string, limit?: number): readonly RemoteCommit[] {
    const output = this.#git([
      'log',
      ...(limit === undefined ? ['--reverse'] : [`--max-count=${limit}`]),
      `--format=%H${Separator}%P${Separator}%an${Separator}%ae${Separator}%aI${Separator}%B${RecordEnd}`,
      base === null ? head : `${base}..${head}`,
    ]);
    if (output === null) {
      return [];
    }
    return output
      .split(RecordEnd)
      .map(record => record.replace(/^\n/, ''))
      .filter(record => record.trim() !== '')
      .map(record => {
        const [sha = '', parents = '', authorName = '', authorEmail = '', date = '', ...message] = record.split(Separator);
        return { authorEmail, authorName, date, message: message.join(Separator).trimEnd(), parents: parents.split(' ').filter(Boolean), sha };
      });
  }

  public count(range: string): number {
    return Number(this.#git(['rev-list', '--count', range]) ?? '0');
  }

  public deleteRef(ref: string): boolean {
    return this.#git(['update-ref', '-d', `refs/${ref}`]) !== null;
  }

  public diff(base: string, head: string): string {
    const mergeBase = this.mergeBase(base, head) ?? base;
    return this.#git(['diff', mergeBase, head]) ?? '';
  }

  public exists(): boolean {
    return this.#git(['rev-parse', '--git-dir']) !== null;
  }

  public fileAt(ref: string, path: string): null | string {
    return this.#git(['show', `${ref}:${path}`], { trim: false });
  }

  public isAncestor(ancestor: string, descendant: string): boolean {
    return spawnSync('git', ['--git-dir', this.#path, 'merge-base', '--is-ancestor', ancestor, descendant], { env: cleanEnv() }).status === 0;
  }

  public merge({
    author,
    base,
    head,
    message,
    method,
  }: {
    readonly author: Signature;
    readonly base: string;
    readonly head: string;
    readonly message: string;
    readonly method: 'merge' | 'rebase' | 'squash';
  }): { readonly sha: string } | { readonly error: string } {
    const baseSha = this.branchSha(base);
    const headSha = this.resolve(head);
    if (baseSha === null || headSha === null) {
      return { error: 'the base or the head no longer exists' };
    }
    const tree = this.#mergeTree(baseSha, headSha);
    if (tree === null) {
      return { error: 'Pull Request is not mergeable' };
    }
    const parents = method === 'merge' ? ['-p', baseSha, '-p', headSha] : ['-p', baseSha];
    const env = {
      GIT_AUTHOR_EMAIL: author.email,
      GIT_AUTHOR_NAME: author.name,
      GIT_COMMITTER_EMAIL: 'noreply@github.com',
      GIT_COMMITTER_NAME: 'GitHub',
    };
    const sha = this.#git(['commit-tree', tree, ...parents, '-m', message], { env });
    if (sha === null) {
      return { error: 'the merge commit could not be written' };
    }
    if (this.#git(['update-ref', `refs/heads/${base}`, sha, baseSha]) === null) {
      return { error: 'the base moved during the merge' };
    }
    return { sha };
  }

  public mergeBase(left: string, right: string): null | string {
    return this.#git(['merge-base', left, right]);
  }

  /**
   * Whether the head merges into the base without a conflict, as GitHub's `mergeable` says.
   */
  public mergeable(base: string, head: string): boolean | null {
    const baseSha = this.resolve(base);
    const headSha = this.resolve(head);
    if (baseSha === null || headSha === null) {
      return null;
    }
    return this.#mergeTree(baseSha, headSha) !== null;
  }

  public refs(prefix: string): readonly { readonly ref: string; readonly sha: string }[] {
    const output = this.#git(['for-each-ref', '--format=%(refname) %(objectname)', `refs/${prefix}`]);
    return (output ?? '')
      .split('\n')
      .filter(Boolean)
      .map(line => {
        const [ref = '', sha = ''] = line.split(' ');
        return { ref, sha };
      });
  }

  /**
   * Resolves a ref or a sha to the commit it names, or null where it names none.
   */
  public resolve(ref: string): null | string {
    return this.#git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
  }

  public updateRef(ref: string, sha: string): boolean {
    return this.#git(['update-ref', `refs/${ref}`, sha]) !== null;
  }

  #git(
    args: readonly string[],
    { env, trim = true }: { readonly env?: Readonly<Record<string, string>>; readonly trim?: boolean } = {},
  ): null | string {
    const ran = spawnSync('git', ['--git-dir', this.#path, ...args], {
      encoding: 'utf8',
      env: { ...cleanEnv(), ...env },
      maxBuffer: 64 * 1024 * 1024,
    });
    if (ran.status !== 0) {
      return null;
    }
    return trim ? ran.stdout.trim() : ran.stdout;
  }

  #mergeTree(baseSha: string, headSha: string): null | string {
    const ran = spawnSync('git', ['--git-dir', this.#path, 'merge-tree', '--write-tree', baseSha, headSha], {
      encoding: 'utf8',
      env: cleanEnv(),
    });
    return ran.status === 0 ? (ran.stdout.split('\n').at(0)?.trim() ?? null) : null;
  }
}

const cleanEnv = (): NodeJS.ProcessEnv => {
  const env = { ...process.env };
  delete env.GIT_DIR;
  delete env.GIT_INDEX_FILE;
  delete env.GIT_WORK_TREE;
  delete env.GIT_CONFIG_COUNT;
  return env;
};
